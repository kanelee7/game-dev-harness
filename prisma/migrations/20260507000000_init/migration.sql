-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "vector";

-- CreateEnum
CREATE TYPE "LifecycleState" AS ENUM ('RAW', 'DRAFT', 'REVIEWED', 'CANONICAL', 'ARCHIVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "EpistemicState" AS ENUM ('ACTIVE', 'CONTESTED', 'SUPERSEDED', 'RETRACTED');

-- CreateEnum
CREATE TYPE "TriggerType" AS ENUM ('INCIDENT_DRIVEN', 'TELEMETRY_DRIVEN', 'DESIGN_AUTHORED', 'COMMUNITY_DRIVEN', 'EXTERNAL_DRIVEN', 'PLANNED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "RationaleConfidence" AS ENUM ('HIGH', 'MEDIUM', 'LOW', 'UNKNOWN');

-- CreateTable
CREATE TABLE "Artifact" (
    "id" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "artifactVersion" INTEGER NOT NULL DEFAULT 1,
    "previousArtifactId" TEXT,
    "rawPayload" JSONB NOT NULL,
    "parsedContent" JSONB NOT NULL,
    "artifactType" TEXT NOT NULL DEFAULT 'ticket',
    "connectorVersion" TEXT NOT NULL DEFAULT '1.0.0',
    "sourceCreatedAt" TIMESTAMP(3),
    "sourceModifiedAt" TIMESTAMP(3),
    "ingestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Artifact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SignalAssessment" (
    "id" TEXT NOT NULL,
    "artifactId" TEXT NOT NULL,
    "signalScore" DOUBLE PRECISION NOT NULL,
    "detectedSignals" JSONB NOT NULL,
    "signalExplanation" TEXT,
    "modelVersion" TEXT NOT NULL,
    "promptHash" TEXT NOT NULL,
    "assessedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SignalAssessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DecisionEvent" (
    "id" TEXT NOT NULL,
    "lifecycleState" "LifecycleState" NOT NULL DEFAULT 'RAW',
    "epistemicState" "EpistemicState",
    "eventAt" TIMESTAMP(3),
    "eventAtConfidence" TEXT,
    "firstEvidenceAt" TIMESTAMP(3),
    "primaryArtifactId" TEXT,
    "confidenceScore" DOUBLE PRECISION,
    "proposedSummary" TEXT,
    "triggerHint" TEXT,
    "triggerType" "TriggerType",
    "rationale" TEXT,
    "rationaleConfidence" "RationaleConfidence",
    "affectedSystems" JSONB,
    "alternativesConsidered" JSONB,
    "extractionMetadata" JSONB,
    "extractionModelVersion" TEXT,
    "manuallyProposed" BOOLEAN NOT NULL DEFAULT false,
    "confirmedBy" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "canonizedBy" TEXT,
    "canonizedAt" TIMESTAMP(3),
    "supersededById" TEXT,
    "supersededAt" TIMESTAMP(3),
    "embeddingUpdatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DecisionEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DecisionSource" (
    "decisionEventId" TEXT NOT NULL,
    "artifactId" TEXT NOT NULL,
    "contributionType" TEXT NOT NULL DEFAULT 'primary',
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 1.0,

    CONSTRAINT "DecisionSource_pkey" PRIMARY KEY ("decisionEventId","artifactId")
);

-- CreateTable
CREATE TABLE "LineageEdge" (
    "id" TEXT NOT NULL,
    "sourceEventId" TEXT NOT NULL,
    "targetEventId" TEXT NOT NULL,
    "edgeType" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "confirmedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LineageEdge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConfirmationAction" (
    "id" TEXT NOT NULL,
    "artifactId" TEXT,
    "decisionEventId" TEXT,
    "action" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConfirmationAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StateTransition" (
    "id" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "decisionEventId" TEXT,
    "field" TEXT NOT NULL,
    "previousValue" TEXT,
    "newValue" TEXT NOT NULL,
    "actor" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StateTransition_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StateTransition_entityId_field_createdAt_idx" ON "StateTransition"("entityId", "field", "createdAt");

-- AddForeignKey
ALTER TABLE "Artifact" ADD CONSTRAINT "Artifact_previousArtifactId_fkey" FOREIGN KEY ("previousArtifactId") REFERENCES "Artifact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignalAssessment" ADD CONSTRAINT "SignalAssessment_artifactId_fkey" FOREIGN KEY ("artifactId") REFERENCES "Artifact"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DecisionEvent" ADD CONSTRAINT "DecisionEvent_primaryArtifactId_fkey" FOREIGN KEY ("primaryArtifactId") REFERENCES "Artifact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DecisionEvent" ADD CONSTRAINT "DecisionEvent_supersededById_fkey" FOREIGN KEY ("supersededById") REFERENCES "DecisionEvent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DecisionSource" ADD CONSTRAINT "DecisionSource_decisionEventId_fkey" FOREIGN KEY ("decisionEventId") REFERENCES "DecisionEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DecisionSource" ADD CONSTRAINT "DecisionSource_artifactId_fkey" FOREIGN KEY ("artifactId") REFERENCES "Artifact"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LineageEdge" ADD CONSTRAINT "LineageEdge_sourceEventId_fkey" FOREIGN KEY ("sourceEventId") REFERENCES "DecisionEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LineageEdge" ADD CONSTRAINT "LineageEdge_targetEventId_fkey" FOREIGN KEY ("targetEventId") REFERENCES "DecisionEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConfirmationAction" ADD CONSTRAINT "ConfirmationAction_decisionEventId_fkey" FOREIGN KEY ("decisionEventId") REFERENCES "DecisionEvent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StateTransition" ADD CONSTRAINT "StateTransition_decisionEventId_fkey" FOREIGN KEY ("decisionEventId") REFERENCES "DecisionEvent"("id") ON DELETE SET NULL ON UPDATE CASCADE;
