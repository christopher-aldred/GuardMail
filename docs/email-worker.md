# Deploying the email worker

The API stores each email and its attachments in one PostgreSQL transaction. Committed inbound rows in `scanning` and outbound rows in `pending` are the work queue. Workers poll once per second when idle. They can run on multiple API replicas. Redis is no longer used for mail processing.

## Upgrade

1. Stop old mail producers and workers together. Running the old Redis consumer alongside the PostgreSQL worker could deliver the same message twice. Back up the database and check for mail left in flight.
2. Run `pnpm --filter @guardmail/api db:migrate` with the deployment database configured. Start the updated API with `EMAIL_WORKER_ENABLED=0` and `EMAIL_INLINE_PROCESS` unset to keep processing paused while the startup schema checks run. Check the logs for schema errors.
3. Review old pending and scanning rows. Legacy producers wrote attachments separately, so check for incomplete messages before allowing delivery. Compare ambiguous outbound messages with provider records. The worker quarantines legacy pending rows with existing scan results because the old sender did not use provider idempotency keys.
4. Restart with `EMAIL_WORKER_ENABLED=1` (the new default) on at least one replica. Legacy `EMAIL_INLINE_PROCESS=1` also starts the worker, even if `EMAIL_WORKER_ENABLED=0`. Check that the scanners and outbound credentials are configured. No Redis queue import or replay is needed.

## Monitoring and recovery

```sql
SELECT status, processing_attempts, count(*) AS messages, min(process_after) AS next_due
FROM emails
WHERE status IN ('pending', 'scanning')
GROUP BY status, processing_attempts
ORDER BY next_due;
```

A worker claims a row for ten minutes. If it stops before acknowledging the work, another worker can claim the row after the lease expires. The attempt number prevents a late worker from overwriting a newer result. Scan results and the final status commit together. Handled temporary failures retry after 15, 30, 60, 120 and 240 seconds. Six failed attempts lead to quarantine.

Each outbound retry uses the same [Resend idempotency key](https://resend.com/docs/dashboard/emails/idempotency-keys) for that email ID. The worker holds outbound mail older than 23 hours in quarantine to stay inside the provider's 24-hour key lifetime. Check provider history before manually resending any ambiguous message. A new send request creates a different ID and key. Retry deduplication depends on Resend honoring the key.

## Regression tests

Run these commands from the repository root using an empty, disposable PostgreSQL database. The suite runs the API startup schema checks and mocks scanner and provider requests.

```sh
export GUARDMAIL_TEST_DATABASE_URL=postgresql://localhost/guardmail_queue_test
DATABASE_URL="$GUARDMAIL_TEST_DATABASE_URL" pnpm --filter @guardmail/api db:migrate
pnpm --filter @guardmail/api test --runInBand tests/email-queue.test.ts
```
