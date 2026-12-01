CREATE TABLE "policy_decisions" (
	"position" bigserial PRIMARY KEY NOT NULL,
	"decision_id" uuid NOT NULL,
	"tenant_id" text NOT NULL,
	"subject_id" text NOT NULL,
	"kind" text NOT NULL,
	"reason" text NOT NULL,
	"target_memory_id" uuid,
	"affected_memory_ids" uuid[] NOT NULL,
	"inputs" jsonb NOT NULL,
	"occurred_at" timestamp (3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "policy_decisions_decision_id_key" ON "policy_decisions" USING btree ("decision_id");--> statement-breakpoint
CREATE INDEX "policy_decisions_tenant_subject_position_idx" ON "policy_decisions" USING btree ("tenant_id","subject_id","position");--> statement-breakpoint
CREATE TRIGGER policy_decisions_append_only
  BEFORE UPDATE OR DELETE ON "policy_decisions"
  FOR EACH ROW EXECUTE FUNCTION ledger_reject_mutation();
