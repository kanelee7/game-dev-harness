import { prisma } from '@/lib/db/client';
import fs from 'fs';
import path from 'path';

async function generateCalibrationReport() {
  console.log('📊 Generating Calibration Report...');

  // 1. Fetch all confirmation actions related to review and canonize
  const actions = await prisma.confirmationAction.findMany({
    orderBy: { createdAt: 'desc' },
  });

  const reviews = actions.filter(a => a.action === 'review');
  const canonizations = actions.filter(a => a.action === 'confirm'); // Note: 'confirm' in HITL context means RAW -> DRAFT, but we want to track the whole pipeline
  const rejections = actions.filter(a => a.action === 'reject');

  // 2. Analyze modifications in reviews
  const reviewsWithModifications = await prisma.stateTransition.groupBy({
    by: ['decisionEventId'],
    where: {
      reason: 'human_modification'
    },
    _count: {
      id: true
    }
  });

  const totalReviews = reviews.length;
  const modifiedCount = reviewsWithModifications.length;
  const unmodifiedCount = totalReviews - modifiedCount;

  // 3. Calculate Rates
  const totalDecisions = reviews.length + rejections.length;
  const approvalRate = totalReviews > 0 ? (unmodifiedCount / totalReviews) * 100 : 0;
  const modificationRate = totalReviews > 0 ? (modifiedCount / totalReviews) * 100 : 0;
  const rejectionRate = totalDecisions > 0 ? (rejections.length / totalDecisions) * 100 : 0;

  // 4. Signal-specific Analysis
  const signalMetrics = await prisma.decisionEvent.groupBy({
    by: ['triggerType', 'lifecycleState'],
    _count: {
      id: true
    }
  });

  // 5. Generate Markdown
  let markdown = `# Human-In-The-Loop Calibration Report\n\n`;
  markdown += `**Report Generated:** ${new Date().toISOString()}\n\n`;

  markdown += `## Operational Trust Metrics\n\n`;
  markdown += `| Metric | Value | Description |\n`;
  markdown += `| :--- | :---: | :--- |\n`;
  markdown += `| **Total Reviews** | ${totalReviews} | Total number of human-vetted extractions. |\n`;
  markdown += `| **Approval Rate (Perfect)** | ${approvalRate.toFixed(1)}% | AI extractions accepted without any changes. |\n`;
  markdown += `| **Modification Rate** | ${modificationRate.toFixed(1)}% | AI extractions requiring human correction. |\n`;
  markdown += `| **Rejection Rate** | ${rejectionRate.toFixed(1)}% | AI proposals rejected as false positives. |\n\n`;

  markdown += `## Failure Learning Analysis\n\n`;
  markdown += `The system has identified **${rejections.length}** false positive modes. These records are preserved in the \`REJECTED\` state for prompt tuning.\n\n`;

  markdown += `### Modifications by Field\n`;
  const fieldModifications = await prisma.stateTransition.groupBy({
    by: ['field'],
    where: { reason: 'human_modification' },
    _count: { id: true }
  });

  markdown += `| Field | Corrections | Priority |\n`;
  markdown += `| :--- | :---: | :--- |\n`;
  fieldModifications.forEach(f => {
    const priority = f._count.id > (totalReviews * 0.2) ? '🔴 High' : '🟡 Medium';
    markdown += `| ${f.field} | ${f._count.id} | ${priority} |\n`;
  });

  const reportPath = path.join(process.cwd(), 'docs', 'operations', 'calibration-report.md');
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, markdown);

  console.log(`✅ Calibration report written to ${reportPath}`);
}

generateCalibrationReport().catch(console.error);
