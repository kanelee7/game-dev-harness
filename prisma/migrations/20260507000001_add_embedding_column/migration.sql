ALTER TABLE "DecisionEvent" ADD COLUMN "embedding" vector(1536);
CREATE INDEX ON "DecisionEvent" USING ivfflat (embedding vector_cosine_ops) WITH (lists = 10);
