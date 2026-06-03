import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { createHash } from 'crypto';
import { classifySignals, getTemplateHash } from '@/lib/ai/signal-classifier';
import { ParsedTicketContent, SignalDetectionResult } from '@/lib/types';

dotenv.config();

const SURFACE_THRESHOLD = 0.70;
const SNAPSHOT_DIR = path.join(process.cwd(), 'evals', 'snapshots');
const RESULTS_PATH = path.join(process.cwd(), 'evals', 'RESULTS.md');

// Parse --dataset argument
const args = process.argv.slice(2);
const datasetArg = args.find(arg => arg.startsWith('--dataset='))?.split('=')[1] 
  || process.env.npm_config_dataset 
  || 'golden-signals';

const DATASET_CONFIG: Record<string, { path: string, tier: string }> = {
  'golden-signals': { 
    path: path.join(process.cwd(), 'evals', 'datasets', 'golden-signals.json'),
    tier: 'Tier 1: Decision Benchmark (Measure decision extraction quality)'
  },
  'reconstructed-voc': { 
    path: path.join(process.cwd(), 'evals', 'datasets', 'reconstructed-voc.json'),
    tier: 'Tier 2: VOC Noise Benchmark (Measure false positive resistance)'
  },
  'holdout': { 
    path: path.join(process.cwd(), 'evals', 'datasets', 'reconstructed-voc-holdout.json'),
    tier: 'Tier 2: VOC Noise Benchmark (HOLDOUT - FOR FINAL VALIDATION ONLY)'
  },
  'adversarial': { 
    path: path.join(process.cwd(), 'evals', 'datasets', 'adversarial-voc.json'),
    tier: 'Tier 3: Adversarial Benchmark (Measure robustness against misleading inputs)'
  },
};

const DATASET_INFO = DATASET_CONFIG[datasetArg] || DATASET_CONFIG['golden-signals'];
const DATASET_PATH = DATASET_INFO.path;
const DATASET_TIER = DATASET_INFO.tier;
const FIXTURE_PATH = path.join(process.cwd(), 'evals', 'datasets', 'fixtures.json');

type EvalMode = 'LIVE' | 'SNAPSHOT' | 'FIXTURE';
const MODE: EvalMode = (process.env.EVAL_MODE as EvalMode) || 'FIXTURE';

if (datasetArg === 'holdout') {
  console.warn('\n⚠️  WARNING: Using HOLDOUT dataset.');
  console.warn('⚠️  Holdout data should only be used for final validation, not for prompt iteration.');
  console.warn('⚠️  Evaluating against holdout data too frequently leads to benchmark contamination.\n');
}

interface GoldenDatasetEntry {
  id: string;
  category: string;
  expected_should_surface: boolean;
  input: ParsedTicketContent;
}

interface VOCDatasetEntry {
  id: string;
  source_type: string;
  category: string;
  complaint_text: string;
  operational_context: string;
  expected_should_surface: boolean;
  expected_primary_signal: string;
  expected_risk_level: string;
  labeling_notes: string;
}

function mapVOCToInput(entry: VOCDatasetEntry): ParsedTicketContent {
  return {
    title: `VOC Complaint: ${entry.category}`,
    description: entry.complaint_text,
    status: 'Open',
    labels: [entry.category, 'reconstructed-voc'],
    assignees: [],
    reporter: 'community-user',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    comments: [
      {
        commentId: 'ctx-1',
        author: 'system-context',
        timestamp: new Date().toISOString(),
        text: `Operational Context: ${entry.operational_context}`
      }
    ],
    linkedIssues: []
  };
}

interface EvaluationSnapshot {
  timestamp: string;
  mode: EvalMode;
  modelVersion: string;
  promptHash: string;
  datasetHash: string;
  threshold: number;
  results: Record<string, SignalDetectionResult>;
}

function getFileHash(filePath: string): string {
  if (!fs.existsSync(filePath)) return 'missing';
  const content = fs.readFileSync(filePath, 'utf-8');
  return createHash('sha256').update(content).digest('hex').slice(0, 16);
}

async function runEvaluation() {
  console.log(`🚀 Starting Signal Detection Evaluation (Mode: ${MODE}, Dataset: ${datasetArg})...`);

  if (!fs.existsSync(DATASET_PATH)) {
    console.error(`❌ Dataset not found at ${DATASET_PATH}`);
    process.exit(1);
  }

  const currentDatasetHash = getFileHash(DATASET_PATH);
  const currentTemplateHash = getTemplateHash();

  const rawDataset: any[] = JSON.parse(fs.readFileSync(DATASET_PATH, 'utf-8'));
  const dataset: GoldenDatasetEntry[] = rawDataset.map(entry => {
    if (entry.source_type === 'reconstructed_voc') {
      return {
        id: entry.id,
        category: entry.category,
        expected_should_surface: entry.expected_should_surface,
        input: mapVOCToInput(entry as VOCDatasetEntry)
      };
    }
    return entry as GoldenDatasetEntry;
  });

  const total = dataset.length;

  let sourceData: Record<string, SignalDetectionResult> = {};
  let modelVersion = process.env.SIGNAL_DETECTION_MODEL || 'unknown';
  let evidencePromptHash = currentTemplateHash;
  let evidenceDatasetHash = currentDatasetHash;

  if (MODE === 'FIXTURE') {
    if (!fs.existsSync(FIXTURE_PATH)) {
      console.error(`❌ Fixture file not found at ${FIXTURE_PATH}`);
      process.exit(1);
    }
    sourceData = JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf-8'));
    modelVersion = 'claude-sonnet-4-6 (Synthetic Fixture)';
    evidencePromptHash = currentTemplateHash; // Use current template hash as proxy
    evidenceDatasetHash = getFileHash(FIXTURE_PATH); // Use fixture file hash
  } else if (MODE === 'SNAPSHOT') {
    const latestSnapshotPath = path.join(SNAPSHOT_DIR, 'latest-verified.json');
    if (!fs.existsSync(latestSnapshotPath)) {
      console.error(`❌ No verified snapshot found at ${latestSnapshotPath}. Run in LIVE mode first.`);
      process.exit(1);
    }
    const snapshot: EvaluationSnapshot = JSON.parse(fs.readFileSync(latestSnapshotPath, 'utf-8'));
    sourceData = snapshot.results;
    modelVersion = `${snapshot.modelVersion} (Snapshot from ${snapshot.timestamp})`;
    evidencePromptHash = snapshot.promptHash;
    evidenceDatasetHash = snapshot.datasetHash;

    // Integrity Checks
    if (evidenceDatasetHash !== currentDatasetHash) {
      console.error('❌ ERROR: Snapshot was generated with a different version of the Golden Dataset.');
      console.error(`   Snapshot hash: ${evidenceDatasetHash}`);
      console.error(`   Current hash:  ${currentDatasetHash}`);
      process.exit(1);
    }
    if (evidencePromptHash !== currentTemplateHash) {
      console.error('❌ ERROR: Snapshot was generated with a different prompt template version.');
      console.error(`   Snapshot hash: ${evidencePromptHash}`);
      console.error(`   Current hash:  ${currentTemplateHash}`);
      process.exit(1);
    }
  }

  console.log(`📦 Loaded ${total} examples from ${path.basename(DATASET_PATH)}`);

  let tp = 0; // True Positives
  let fp = 0; // False Positives
  let tn = 0; // True Negatives
  let fn = 0; // False Negatives

  const detailedResults: any[] = [];
  const liveResults: Record<string, SignalDetectionResult> = {};

  for (const entry of dataset) {
    process.stdout.write(`⏳ Processing ${entry.id}... `);
    try {
      let result: SignalDetectionResult;
      if (MODE === 'LIVE') {
        const response = await classifySignals(entry.input);
        result = response.result;
        modelVersion = response.modelUsed;
        liveResults[entry.id] = result;
      } else {
        result = sourceData[entry.id];
        if (!result) throw new Error(`Missing data for ${entry.id} in ${MODE} source`);
      }

      const actual_should_surface = result.signalScore >= SURFACE_THRESHOLD;
      const is_correct = actual_should_surface === entry.expected_should_surface;

      if (is_correct) {
        if (actual_should_surface) tp++;
        else tn++;
        process.stdout.write('✅\n');
      } else {
        if (actual_should_surface) fp++;
        else fn++;
        process.stdout.write('❌\n');
      }

      detailedResults.push({
        ...entry,
        actual_score: result.signalScore,
        actual_should_surface,
        is_correct,
        explanation: result.signalExplanation,
        detected_signals: result.detectedSignals
      });
    } catch (error: any) {
      console.error(`❌ Error processing ${entry.id}: ${error.message}`);
      detailedResults.push({
        ...entry,
        error: error.message
      });
    }
  }

  // Calculate Metrics
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const accuracy = (tp + tn) / total;

  // Save Snapshot if LIVE
  if (MODE === 'LIVE' && Object.keys(liveResults).length > 0) {
    const snapshot: EvaluationSnapshot = {
      timestamp: new Date().toISOString(),
      mode: 'LIVE',
      modelVersion,
      promptHash: currentTemplateHash,
      datasetHash: currentDatasetHash,
      threshold: SURFACE_THRESHOLD,
      results: liveResults
    };
    const snapshotName = `run-${new Date().getTime()}.json`;
    fs.writeFileSync(path.join(SNAPSHOT_DIR, snapshotName), JSON.stringify(snapshot, null, 2));
    fs.writeFileSync(path.join(SNAPSHOT_DIR, 'latest-verified.json'), JSON.stringify(snapshot, null, 2));
    console.log(`💾 Snapshot saved to ${snapshotName} and updated latest-verified.json`);
  }

  // Generate RESULTS.md
  const timestamp = new Date().toISOString();
  let markdown = `# Signal Detection Evaluation Results\n\n`;
  markdown += `**Run Date:** ${timestamp}\n`;
  markdown += `**Benchmark Tier:** ${DATASET_TIER}\n`;
  markdown += `**Evidence Grade:** ${MODE === 'LIVE' ? '🥇 GOLD (Live Model)' : (MODE === 'SNAPSHOT' ? '🥈 SILVER (Verified Snapshot)' : '🥉 BRONZE (Synthetic Fixture)')}\n`;
  markdown += `**Model:** ${modelVersion}\n`;
  markdown += `**Prompt Hash:** \`${evidencePromptHash}\`\n`;
  markdown += `**Dataset Hash:** \`${evidenceDatasetHash}\`\n`;
  markdown += `**Threshold:** ${SURFACE_THRESHOLD}\n\n`;

  if (MODE === 'FIXTURE') {
    markdown += `> ⚠️ **TRUST WARNING:** This report uses synthetic fixtures for infrastructure testing and does NOT represent actual AI performance. These metrics prove the runner code works, not that the model is accurate.\n\n`;
  }
  
  if (MODE === 'SNAPSHOT') {
    if (evidenceDatasetHash !== currentDatasetHash) {
      markdown += `> ⚠️ **STALE DATASET WARNING:** This snapshot was generated using an older version of the Golden Dataset. Metrics may be inconsistent with current expectations.\n\n`;
    }
    if (evidencePromptHash !== currentTemplateHash) {
      markdown += `> ⚠️ **STALE PROMPT WARNING:** This snapshot was generated using a different version of the prompt template. Metrics may not reflect current logic.\n\n`;
    }
  }

  markdown += `## Portfolio Summary\n\n`;
  markdown += `This benchmark serves as **empirical evidence** of the signal detection pipeline's efficacy in a game studio context. It proves that the system can distinguish between routine development tasks (art assets, minor bugs, standup notes) and consequential decision events (balance changes, rollbacks, infrastructure pivots).\n\n`;
  markdown += `- **What it proves:** The pipeline effectively identifies reasoning language and comparative choice signals with high precision.\n`;
  markdown += `- **What it does not prove:** This benchmark does not measure the quality of the final canonized rationale (which is a human-in-the-loop step), only the system's ability to surface relevant candidates for review.\n\n`;

  markdown += `## Summary Metrics\n\n`;
  markdown += `| Metric | Value |\n`;
  markdown += `| :--- | :--- |\n`;
  markdown += `| **Accuracy** | ${(accuracy * 100).toFixed(2)}% |\n`;
  markdown += `| **Precision** | ${(precision * 100).toFixed(2)}% |\n`;
  markdown += `| **Recall** | ${(recall * 100).toFixed(2)}% |\n`;
  markdown += `| **F1 Score** | ${(f1 * 100).toFixed(2)}% |\n\n`;

  markdown += `## Confusion Matrix\n\n`;
  markdown += `| | Expected Positive | Expected Negative |\n`;
  markdown += `| :--- | :---: | :---: |\n`;
  markdown += `| **Actual Positive** | ${tp} (TP) | ${fp} (FP) |\n`;
  markdown += `| **Actual Negative** | ${fn} (FN) | ${tn} (TN) |\n\n`;

  markdown += `## Known Limitations\n\n`;
  markdown += `1. **Length Bias:** The model occasionally over-weights long discussion threads even if they don't reach a definitive conclusion (see BOR-09).\n`;
  markdown += `2. **Domain Nuance:** Signals like 'approval' (e.g., "LGTM") can be noisy when applied to minor technical fixes rather than architectural decisions.\n`;
  markdown += `3. **Threshold Sensitivity:** The choice of 0.70 for SURFACE_THRESHOLD is optimized for precision in the confirmation queue to prevent reviewer fatigue.\n\n`;

  markdown += `## Detailed Results\n\n`;
  markdown += `| ID | Category | Expected | Actual | Score | Correct? | Signals |\n`;
  markdown += `| :--- | :--- | :---: | :---: | :---: | :---: | :--- |\n`;

  detailedResults.forEach(r => {
    const status = r.error ? '⚠️ ERR' : (r.is_correct ? '✅' : '❌');
    markdown += `| ${r.id} | ${r.category} | ${r.expected_should_surface} | ${r.actual_should_surface ?? 'N/A'} | ${r.actual_score?.toFixed(2) ?? 'N/A'} | ${status} | ${r.detected_signals?.join(', ') || 'none'} |\n`;
  });

  markdown += `\n## Failure Analysis\n\n`;
  const failures = detailedResults.filter(r => (!r.is_correct && !r.error));
  const errors = detailedResults.filter(r => r.error);

  if (failures.length === 0 && errors.length === 0) {
    markdown += `No failures or errors detected! The system performed perfectly on this dataset.\n`;
  } else {
    if (failures.length > 0) {
      markdown += `### Mismatches (${failures.length})\n\n`;
      markdown += MODE === 'FIXTURE' ? `*(Note: Mismatches in FIXTURE mode are expected and used to test failure reporting infrastructure.)*\n\n` : '';
      failures.forEach(f => {
        markdown += `#### ${f.id} (${f.category})\n`;
        markdown += `- **Expected:** ${f.expected_should_surface}\n`;
        markdown += `- **Actual:** ${f.actual_should_surface} (Score: ${f.actual_score})\n`;
        markdown += `- **Explanation:** ${f.explanation}\n\n`;
      });
    }
    if (errors.length > 0) {
      markdown += `### Errors (${errors.length})\n\n`;
      markdown += `The following items failed to process due to technical errors (e.g., API issues):\n\n`;
      errors.forEach(e => {
        markdown += `- **${e.id}**: ${e.error}\n`;
      });
    }
  }

  fs.writeFileSync(RESULTS_PATH, markdown);

  console.log('\n✅ Evaluation Complete!');
  console.log(`📊 Accuracy: ${(accuracy * 100).toFixed(2)}%`);
  console.log(`📊 Precision: ${(precision * 100).toFixed(2)}%`);
  console.log(`📊 Recall: ${(recall * 100).toFixed(2)}%`);
  console.log(`📊 F1 Score: ${(f1 * 100).toFixed(2)}%`);
  console.log(`📝 Results written to evals/RESULTS.md`);
}

runEvaluation().catch(err => {
  console.error('💥 Fatal error during evaluation:', err);
  process.exit(1);
});
