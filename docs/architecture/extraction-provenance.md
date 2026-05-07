# Extraction Provenance

## Problem

When deep extraction produces a `rationale`, a `trigger_type` classification, `affected_systems`, or `alternatives_considered`, the question "why did the system interpret it that way?" must be answerable.

Without extraction provenance, the canonical layer contains AI-generated interpretations with no audit trail. A human cannot verify that the system extracted meaning from the right passage. A future reviewer cannot check whether a rationale that now seems wrong was based on a misread comment or a deleted thread. Trust degrades over time because the basis for each interpretation is invisible.

## Approach: Extraction Spans

At deep extraction time, the extraction prompt produces not just the extracted values, but **span references** — pointers to the specific artifact content that contributed to each field.

A span reference contains:
- `artifact_id`: which artifact — always present
- `comment_id`: which specific comment within the thread — the primary stable reference
- `quote`: the verbatim quoted text — required for any span that has a comment reference
- `start`: character offset of the relevant passage start — optional, best-effort
- `end`: character offset end — optional, best-effort

**Reference hierarchy:** `comment_id + quote` is the stable reference. Character offsets (`start`/`end`) are optional secondary metadata. They are best-effort and become stale if the artifact evolves. The "show source quote" UI affordance renders the `quote` field directly — it does not reconstruct a highlight from offsets. Do not rely on offsets for any trust-critical functionality in MVP.

The LLM is explicitly instructed to produce `comment_id` and `quote` as the primary outputs. Offsets are requested as optional supplementary data. If a span cannot be identified (the interpretation is inferred from the overall context rather than a specific passage), this is represented as a span with `comment_id: null` and `quote: null` — not as a missing span.

Unidentifiable spans are themselves informative: they indicate that the extracted interpretation is holistic rather than directly quoted, which is a lower-confidence extraction.

## MVP Storage

Spans are stored in `decision_events.extraction_metadata` as JSONB:

```json
{
  "rationale_spans": [
    {
      "artifact_id": "3f2a1...",
      "comment_id": "comment-842",
      "start": 142,
      "end": 289,
      "quote": "TTK outliers in the 95th percentile were driving churn in competitive modes, so we reduced base damage to bring the distribution in line."
    }
  ],
  "trigger_type_spans": [
    {
      "artifact_id": "3f2a1...",
      "comment_id": "comment-791",
      "start": 44,
      "end": 98,
      "quote": "Telemetry shows retention drop in the 30-day cohort correlating with this weapon's introduction."
    }
  ],
  "alternatives_spans": [
    {
      "artifact_id": "3f2a1...",
      "comment_id": "comment-856",
      "start": 0,
      "end": 122,
      "quote": "We considered a range penalty but decided it would affect too many playstyles beyond the outlier segment."
    }
  ],
  "affected_systems_spans": []
}
```

Stored as JSONB in MVP — not normalized into a separate table. This is an explicit deferral: the structure is designed for future promotion to a proper `extraction_evidence` table with indexed lookups.

## Why Spans Must Be Captured at Extraction Time

Spans cannot be recovered retroactively if omitted at extraction time.

The artifact's raw text exists. But the model's interpretation of which passage contributed to which field was a contextual judgment made during extraction. Running extraction again will not necessarily produce the same span assignments — the model may identify different passages, or the artifact may have evolved.

If spans are not captured when extraction runs, the interpretation is permanently unauditable. The decision was made to accept the cost of capturing spans at extraction time rather than accepting the permanent loss of audit capability.

## MVP UI Surface

The dedicated provenance UI surfaces extraction spans as a "show source quote" affordance, available on hover or expand for each extracted field:

- Hover over `rationale` field → show quoted passage from source artifact
- Hover over `trigger_type` → show the passage that indicated the trigger
- Hover over each alternative_considered → show where in the thread this was mentioned

This provides a lightweight citation layer without requiring a dedicated evidence-linking UI. The information is already in the JSONB — the UI is only presenting it.

## v2 Upgrade Path

When extraction provenance needs to support:
- Queries like "which artifacts contain mentions of this rationale?"
- Cross-decision evidence reuse (the same artifact passage evidences multiple decision events)
- Confidence scoring based on span quality

...the JSONB structure is promoted to a normalized `extraction_evidence` table:

```sql
extraction_evidence
  id                  uuid
  decision_event_id   uuid FK
  field_name          text    -- 'rationale', 'trigger_type', 'alternatives', etc.
  artifact_id         uuid FK
  comment_id          text
  start_offset        integer
  end_offset          integer
  quote               text
  confidence          float
  created_at          timestamptz
```

No schema migration to `decision_events` is required — the JSONB is simply denormalized into this table. Existing canonical records can be backfilled from their `extraction_metadata` JSONB.

## Limitations

**Span accuracy depends on model quality.** If the extraction model hallucinates a span — assigns a passage to a field it didn't actually contribute to — the span will appear to support an interpretation it doesn't support. This is a model quality problem, not an architecture problem, but it's worth documenting: the presence of a span does not guarantee the span is a correct attribution.

**Holistic interpretations.** Sometimes a rationale is inferable from the overall tenor of a thread rather than any single passage. In this case, a span with `comment_id: null` is recorded. The UI should display this case clearly: "interpreted from overall discussion context, no specific passage identified."

**Artifact evolution.** If the source artifact changes after extraction (new comments added), the character offsets in stored spans may become stale. The artifact version chain mitigates this: spans reference a specific artifact version, so the quoted passage remains accessible even if the current version of the artifact has grown. Deep links to the source artifact should include the version identifier.
