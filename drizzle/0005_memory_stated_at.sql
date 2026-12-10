ALTER TABLE "memories" ADD COLUMN "stated_at" timestamp (3) with time zone;--> statement-breakpoint
-- Existing memories were said when their current content was written: the last event that set it.
UPDATE "memories" AS m SET "stated_at" = coalesce(
  (SELECT max(e."occurred_at") FROM "ledger_events" AS e
    WHERE e."memory_id" = m."id" AND e."type" IN ('MemoryAdded', 'MemoryUpdated', 'MemoryMerged')),
  m."created_at"
);--> statement-breakpoint
ALTER TABLE "memories" ALTER COLUMN "stated_at" SET NOT NULL;
