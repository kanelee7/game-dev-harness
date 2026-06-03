# Dataset Provenance: Signal Detection Benchmark

## Overview
This document details the origins, methodology, and anonymization processes for the datasets used to evaluate the Game Dev Harness signal detection pipeline. These datasets are designed to provide empirical evidence of the system's ability to distinguish between routine operational noise and consequential decision artifacts.

## Data Sources

### 1. Synthetic Dataset (`golden-signals.json`)
- **Source**: Expert-authored scenarios based on real-world game development patterns (AAA and Live-Ops).
- **Purpose**: Establishes the "ground truth" for positive and negative decision signals.
- **Content**: Explicit decisions (balance changes, rollbacks, infrastructure pivots) vs. routine tasks (art asset updates, documentation, minor bug fixes).

### 2. Reconstructed VOC Dataset (`reconstructed-voc.json`)
- **Source**: Derived from historical community monitoring data (Watchbot `sentiment.db`).
- **Purpose**: Measures the system's resistance to "noise" from highly emotional or non-technical community feedback.
- **Content**: Anonymized complaints regarding bugs, account access, rewards, and PvP balance.

### 3. Holdout Dataset (`reconstructed-voc-holdout.json`)
- **Source**: A subset of reconstructed VOC data kept strictly separate from the training/iteration loop.
- **Purpose**: Final validation of model generalization.
- **Creation Date**: 2026-05-31.
- **Usage Policy**: This dataset is PROTECTED. It must only be used for final quality gates. Accidental evaluation against this set during prompt tuning is flagged with a warning in the evaluation runner.

### 4. Adversarial Dataset (`adversarial-voc.json`)
- **Source**: Targeted "edge case" scenarios designed to trick the signal classifier.
- **Purpose**: Measures the robustness of the system against misleading language (sarcasm, reversals, mimicry).
- **Content**: Users using developer-like terminology ('decided', 'rationale') to describe personal actions or emotional reactions.

## Reconstruction & Anonymization Methodology
To ensure privacy and security, all community-sourced data (VOC) underwent a strict reconstruction process:

1.  **Pattern Extraction**: Recurring themes (e.g., "Login failure on Android") were identified from raw database summaries.
2.  **Entity Scrubbing**: ALL usernames, channel IDs, server IDs, mentions, and server-specific terminology were removed.
3.  **Syntactic Reconstruction**: New complaint texts were authored to reflect the original *intent* and *linguistic pattern* without copying any message verbatim.
4.  **Operational Contextualization**: Realistic system metadata (e.g., "reported by 12 users within 10 minutes") was added to simulate the context available to the model in production.

## Labeling Process
- **Initial Labeling**: Performed by the dataset author (Senior AI Engineer) based on the "Decision Artifact Invariants" defined in the project architecture.
- **Cross-Verification**: Labels were reviewed for consistency against the `SURFACE_THRESHOLD` (0.70) used in the production pipeline.
- **Holdout Separation**: The holdout set was randomly sampled from the total pool of reconstructed VOC cases and locked before the first live evaluation run.

## Benchmark Limitations
- **Verification Bias**: The "Expected" labels assume a human-centric definition of a "decision." The system may detect technically valid signals that a human might dismiss as trivial.
- **Static Nature**: These datasets reflect a snapshot of community patterns. As community slang and behavior evolve, new adversarial cases must be added.
- **Anonymization Impact**: By removing specific identifiers, some nuance related to "who said it" (which is a signal) is lost in the reconstruction.
