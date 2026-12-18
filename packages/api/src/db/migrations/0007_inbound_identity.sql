ALTER TABLE "emails"
  ADD COLUMN IF NOT EXISTS "external_message_id" text,
  ADD COLUMN IF NOT EXISTS "provider_id" text;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "emails_provider_recipient_idx"
  ON "emails" ("user_id", "provider_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "emails_parent_lookup_idx"
  ON "emails" ("user_id", "external_message_id");
