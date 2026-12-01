-- pgvector backs the embedding column used by the retrieval context.
CREATE EXTENSION IF NOT EXISTS vector;

-- CreateEnum
CREATE TYPE "MemoryStatus" AS ENUM ('active', 'superseded', 'forgotten');

-- CreateTable
CREATE TABLE "memories" (
    "id" UUID NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "subject_id" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "importance" DOUBLE PRECISION NOT NULL,
    "status" "MemoryStatus" NOT NULL,
    "superseded_by" UUID,
    "contradicts" UUID[],
    "version" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "embedding" vector,

    CONSTRAINT "memories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_events" (
    "position" BIGSERIAL NOT NULL,
    "event_id" UUID NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "memory_id" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ledger_events_pkey" PRIMARY KEY ("position")
);

-- CreateIndex
CREATE INDEX "memories_tenant_id_subject_id_status_idx" ON "memories"("tenant_id", "subject_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_events_event_id_key" ON "ledger_events"("event_id");

-- CreateIndex
CREATE INDEX "ledger_events_tenant_id_position_idx" ON "ledger_events"("tenant_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_events_memory_id_sequence_key" ON "ledger_events"("memory_id", "sequence");

-- AddForeignKey
ALTER TABLE "ledger_events" ADD CONSTRAINT "ledger_events_memory_id_fkey" FOREIGN KEY ("memory_id") REFERENCES "memories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The ledger is append-only: rows can be inserted, never changed or removed.
CREATE FUNCTION ledger_events_reject_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'ledger_events is append-only (% rejected)', TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER ledger_events_append_only
  BEFORE UPDATE OR DELETE ON "ledger_events"
  FOR EACH ROW EXECUTE FUNCTION ledger_events_reject_mutation();
