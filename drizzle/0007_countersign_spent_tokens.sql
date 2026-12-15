-- IF NOT EXISTS: the table may already exist when an agent-tool-confirm service shares this database.
CREATE TABLE IF NOT EXISTS "countersign_spent_tokens" (
	"jti" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"spent_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "countersign_spent_tokens_expires_at_idx" ON "countersign_spent_tokens" USING btree ("expires_at");