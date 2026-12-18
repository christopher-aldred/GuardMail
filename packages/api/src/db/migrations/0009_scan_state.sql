ALTER TABLE "scan_results" ADD COLUMN IF NOT EXISTS "state" text;
--> statement-breakpoint
-- Legacy scan rows recorded some outages and skipped checks as successful.
-- Preserve evidence and prevent release of unreviewed content.
UPDATE "scan_results" SET "state" = CASE
  WHEN "scanner" = 'llm-guard' AND "details" ILIKE '%disabled%' THEN 'disabled'
  WHEN "scanner" IN ('llm-guard', 'clamav')
    AND "details" ~* '(unavailable|pending|skipped)' THEN 'pending'
  WHEN "passed" THEN 'clean'
  ELSE 'failed'
END WHERE "state" IS NULL;
--> statement-breakpoint
UPDATE "scan_results" SET "passed" = false WHERE "passed" AND "state" IN ('pending','disabled');
