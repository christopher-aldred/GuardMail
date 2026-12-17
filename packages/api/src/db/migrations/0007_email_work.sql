-- Each pending/scanning mail row is its own job. process_after is the lease
-- expiry while claimed, or the next retry time after a handled failure.
ALTER TABLE "emails"
  ADD COLUMN IF NOT EXISTS "process_after" timestamp with time zone NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS "processing_attempts" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "emails_work_idx" ON "emails" ("status", "process_after");
