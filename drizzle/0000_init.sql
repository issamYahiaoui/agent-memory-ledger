-- pgvector backs the embedding column used by the retrieval context.
CREATE EXTENSION IF NOT EXISTS vector;--> statement-breakpoint
CREATE TYPE "public"."memory_status" AS ENUM('active', 'superseded', 'forgotten');--> statement-breakpoint
CREATE TABLE "ledger_events" (
	"position" bigserial PRIMARY KEY NOT NULL,
	"event_id" uuid NOT NULL,
	"tenant_id" text NOT NULL,
	"memory_id" uuid NOT NULL,
	"sequence" integer NOT NULL,
	"type" text NOT NULL,
	"data" jsonb NOT NULL,
	"occurred_at" timestamp (3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "memories" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"subject_id" text NOT NULL,
	"content" text NOT NULL,
	"importance" double precision NOT NULL,
	"status" "memory_status" NOT NULL,
	"superseded_by" uuid,
	"contradicts" uuid[] NOT NULL,
	"version" integer NOT NULL,
	"created_at" timestamp (3) with time zone NOT NULL,
	"updated_at" timestamp (3) with time zone NOT NULL,
	"embedding" vector
);
--> statement-breakpoint
ALTER TABLE "ledger_events" ADD CONSTRAINT "ledger_events_memory_id_memories_id_fk" FOREIGN KEY ("memory_id") REFERENCES "public"."memories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ledger_events_event_id_key" ON "ledger_events" USING btree ("event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ledger_events_memory_sequence_key" ON "ledger_events" USING btree ("memory_id","sequence");--> statement-breakpoint
CREATE INDEX "ledger_events_tenant_position_idx" ON "ledger_events" USING btree ("tenant_id","position");--> statement-breakpoint
CREATE INDEX "memories_tenant_subject_status_idx" ON "memories" USING btree ("tenant_id","subject_id","status");--> statement-breakpoint
-- The ledger is append-only: rows can be inserted, never changed or removed.
CREATE FUNCTION ledger_reject_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% is append-only (% rejected)', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER ledger_events_append_only
  BEFORE UPDATE OR DELETE ON "ledger_events"
  FOR EACH ROW EXECUTE FUNCTION ledger_reject_mutation();
