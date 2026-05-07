-- Add eventAtSource to DecisionEvent
-- Documents where the event_at timestamp estimate originated
-- (e.g., "comment timestamp on GDE-001", "ticket resolvedAt", "human estimate", "unknown")
ALTER TABLE "DecisionEvent" ADD COLUMN "eventAtSource" TEXT;
