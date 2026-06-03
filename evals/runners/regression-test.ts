import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { createHash } from 'crypto';
import { classifySignals, getTemplateHash } from '@/lib/ai/signal-classifier';
import { ParsedTicketContent, SignalDetectionResult } from '@/lib/types';
import { getPromptVersion } from '@/lib/ai/prompt-registry';

dotenv.config();

const SURFACE_THRESHOLD = 0.70;
const DATASET_PATH = path.join(process.cwd(), 'evals', 'datasets', 'golden-signals.json');
const SNAPSHOT_DIR = path.join(process.cwd(), 'evals', 'snapshots');
const REGRESSION_DIR = path.join(process.cwd(), 'evals', 'regressions');

interface GoldenDatasetEntry {
  id: string;
  category: 'obvious_positive' | 'obvious_negative' | 'borderline';
  expected_should_surface: boolean;
  input: ParsedTicketContent;
}

interface Metrics {
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
}

interface RunResult {
  versionId: string;
  metrics: Metrics;
  results: Record<string, SignalDetectionResult>;
}

function calculateMetrics(results: Record<string, SignalDetectionResult>, dataset: GoldenDatasetEntry[]): Metrics {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  dataset.forEach(entry => {
    const res = results[entry.id];
    if (!res) return;
    const actual = res.signalScore >= SURFACE_THRESHOLD;
    const expected = entry.expected_should_surface;
    if (actual && expected) tp++;
    else if (actual && !expected) fp++;
    else if (!actual && !expected) tn++;
    else if (!actual && expected) fn++;
  });

  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const accuracy = (tp + tn) / dataset.length;

  return { accuracy, precision, recall, f1, tp, fp, tn, fn };
}

function getFileHash(filePath: string): string {
  const content = fs.readFileSync(filePath, 'utf-8');
  return createHash('sha256').update(content).digest('hex').slice(0, 16);
}

async function getResultsForVersion(versionId: string, dataset: GoldenDatasetEntry[]): Promise<RunResult> {
  const snapshotPath = path.join(SNAPSHOT_DIR, `${versionId}.json`);
  const currentDatasetHash = getFileHash(DATASET_PATH);
  
  if (fs.existsSync(snapshotPath)) {
    console.log(`📖 Loading snapshot for ${versionId}...`);
    const snapshot = JSON.parse(fs.readFileSync(snapshotPath, 'utf-8'));

    // Integrity Checks
    if (snapshot.datasetHash !== currentDatasetHash) {
      console.error(`❌ ERROR: Snapshot ${versionId} was generated with a different version of the Golden Dataset.`);
      console.error(`   Snapshot hash: ${snapshot.datasetHash}`);
      console.error(`   Current hash:  ${currentDatasetHash}`);
      process.exit(1);
    }

    const currentTemplateHash = getTemplateHash(versionId);
    if (snapshot.promptHash !== currentTemplateHash) {
      console.error(`❌ ERROR: Snapshot ${versionId} was generated with a different prompt template version.`);
      console.error(`   Snapshot hash: ${snapshot.promptHash}`);
      console.error(`   Current hash:  ${currentTemplateHash}`);
      process.exit(1);
    }

    return {
      versionId,
      metrics: calculateMetrics(snapshot.results, dataset),
      results: snapshot.results
    };
  }

  if (process.env.EVAL_MODE !== 'LIVE') {
    throw new Error(`No snapshot found for ${versionId} and EVAL_MODE is not LIVE.`);
  }

  console.log(`🚀 Running LIVE evaluation for ${versionId}...`);
  const liveResults: Record<string, SignalDetectionResult> = {};
  for (const entry of dataset) {
    process.stdout.write(`⏳ ${versionId}: ${entry.id}... `);
    const { result } = await classifySignals(entry.input, versionId);
    liveResults[entry.id] = result;
    process.stdout.write('✅\n');
  }

  return {
    versionId,
    metrics: calculateMetrics(liveResults, dataset),
    results: liveResults
  };
}

async function runRegression() {
  const args = process.argv.slice(2);
  const baselineId = args.find(a => a.startsWith('--baseline='))?.split('=')[1] || 'v1.0';
  const candidateId = args.find(a => a.startsWith('--candidate='))?.split('=')[1] || 'v1.1-experimental';

  console.log(`🔍 Comparing Baseline (${baselineId}) vs Candidate (${candidateId})`);

  const dataset: GoldenDatasetEntry[] = JSON.parse(fs.readFileSync(DATASET_PATH, 'utf-8'));
  
  const baseline = await getResultsForVersion(baselineId, dataset);
  const candidate = await getResultsForVersion(candidateId, dataset);

  // deltas
  const dF1 = candidate.metrics.f1 - baseline.metrics.f1;
  const dPrec = candidate.metrics.precision - baseline.metrics.precision;
  const dRec = candidate.metrics.recall - baseline.metrics.recall;

  // transitions
  const regressed: string[] = [];
  const resolved: string[] = [];
  dataset.forEach(entry => {
    const bCorrect = (baseline.results[entry.id].signalScore >= SURFACE_THRESHOLD) === entry.expected_should_surface;
    const cCorrect = (candidate.results[entry.id].signalScore >= SURFACE_THRESHOLD) === entry.expected_should_surface;
    if (bCorrect && !cCorrect) regressed.push(entry.id);
    if (!bCorrect && cCorrect) resolved.push(entry.id);
  });

  // Safety Rules
  const safetyViolations: string[] = [];
  if (dF1 < -0.05) safetyViolations.push(`F1 dropped by ${(Math.abs(dF1) * 100).toFixed(1)}% (Limit: 5%)`);
  if (candidate.metrics.precision < 0.85) safetyViolations.push(`Candidate precision (${(candidate.metrics.precision * 100).toFixed(1)}%) is below floor (85%)`);
  
  // Critical signal check: POS-02 (Emergency Rollback) is critical.
  if (baseline.results['POS-02'].signalScore >= SURFACE_THRESHOLD && candidate.results['POS-02'].signalScore < SURFACE_THRESHOLD) {
    safetyViolations.push('CRITICAL REGRESSION: Emergency Rollback signal (POS-02) no longer detected.');
  }

  const reportPath = path.join(REGRESSION_DIR, `report-${baselineId}-vs-${candidateId}.md`);
  let markdown = `# Regression Report: ${baselineId} vs ${candidateId}\n\n`;
  markdown += `**Date:** ${new Date().toISOString()}\n`;
  markdown += `**Status:** ${safetyViolations.length === 0 ? '✅ PASS' : '❌ FAIL'}\n\n`;

  markdown += `## Metric Comparison\n\n`;
  markdown += `| Metric | Baseline (${baselineId}) | Candidate (${candidateId}) | Delta |\n`;
  markdown += `| :--- | :---: | :---: | :---: |\n`;
  markdown += `| Accuracy | ${(baseline.metrics.accuracy * 100).toFixed(1)}% | ${(candidate.metrics.accuracy * 100).toFixed(1)}% | ${((candidate.metrics.accuracy - baseline.metrics.accuracy) * 100).toPrecision(2)}% |\n`;
  markdown += `| Precision | ${(baseline.metrics.precision * 100).toFixed(1)}% | ${(candidate.metrics.precision * 100).toFixed(1)}% | ${(dPrec * 100).toPrecision(2)}% |\n`;
  markdown += `| Recall | ${(baseline.metrics.recall * 100).toFixed(1)}% | ${(candidate.metrics.recall * 100).toFixed(1)}% | ${(dRec * 100).toPrecision(2)}% |\n`;
  markdown += `| **F1 Score** | **${(baseline.metrics.f1 * 100).toFixed(1)}%** | **${(candidate.metrics.f1 * 100).toFixed(1)}%** | **${(dF1 * 100).toPrecision(2)}%** |\n\n`;

  markdown += `## Safety Analysis\n\n`;
  if (safetyViolations.length === 0) {
    markdown += `✅ No safety violations detected.\n\n`;
  } else {
    markdown += `### ⚠️ Safety Violations\n\n`;
    safetyViolations.forEach(v => markdown += `- ${v}\n`);
    markdown += `\n`;
  }

  markdown += `### Transition Matrix\n\n`;
  markdown += `- **Resolved (${resolved.length}):** ${resolved.join(', ') || 'none'}\n`;
  markdown += `- **Regressed (${regressed.length}):** ${regressed.join(', ') || 'none'}\n\n`;

  markdown += `## Promotion Decision\n\n`;
  markdown += `**Proposed Action:** ${safetyViolations.length === 0 ? 'PROMOTE' : 'REJECT'}\n\n`;
  markdown += `**Rationale:**\n`;
  if (safetyViolations.length > 0) {
    markdown += `The candidate version fails safety checks and cannot be promoted. Resolve regressions before re-testing.\n`;
  } else if (dF1 > 0) {
    markdown += `Significant improvement in F1 score with no critical regressions. Recommended for promotion.\n`;
  } else {
    markdown += `Quality is stable. Enter promotion rationale here.\n`;
  }

  fs.writeFileSync(reportPath, markdown);
  console.log(`\n✅ Regression Complete!`);
  console.log(`📊 Delta F1: ${(dF1 * 100).toFixed(1)}%`);
  console.log(`📝 Report written to evals/regressions/report-${baselineId}-vs-${candidateId}.md`);

  if (safetyViolations.length > 0) {
    process.exit(1);
  }
}

runRegression().catch(err => {
  console.error('💥 Fatal error during regression:', err);
  process.exit(1);
});
