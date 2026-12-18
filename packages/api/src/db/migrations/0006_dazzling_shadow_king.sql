-- Referral program (refer a friend, get Hobby free) + backfill for
-- schema drift (users.disabled, attachments.content/storage_path)
-- previously only added by `ensureSchema`. Idempotent: every statement
-- guards against pre-existence, so it is safe to run whether or not
-- `ensureSchema` has already added the columns.

ALTER TABLE "attachments" ALTER COLUMN "storage_path" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "attachments" ALTER COLUMN "storage_path" SET DEFAULT '';--> statement-breakpoint
ALTER TABLE "attachments" ADD COLUMN IF NOT EXISTS "content" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "disabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "referral_code" varchar(32);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "referred_by" uuid;--> statement-breakpoint
-- Self-referencing FK (ON DELETE SET NULL). Created in raw SQL here
-- rather than the Drizzle schema to avoid a self-referential
-- type-initializer cycle in schema.ts.
DO $$ BEGIN
  ALTER TABLE "users"
    ADD CONSTRAINT "users_referred_by_users_id_fk"
    FOREIGN KEY ("referred_by") REFERENCES "public"."users"("id")
    ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "signup_ip" varchar(64);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "referral_hobby_until" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "users_referral_code_idx" ON "users" ("referral_code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "users_referred_by_idx" ON "users" ("referred_by");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "users_signup_ip_idx" ON "users" ("signup_ip");