# GuardMail reliability and privacy audit

**Baseline** [79118c7](https://github.com/christopher-aldred/GuardMail/commit/79118c7). All file references start at `packages/` and use that revision. This review traced inbound and outbound mail, scanning, attachments, MCP authorization and billing. It included runtime inspection of the installed ClamAV client. The other findings come from source review. No production mailboxes, billing accounts or live scanners were tested. The tests below are recommended regression checks.

**Release recommendation** Hold public distribution until the two scanning blockers are resolved. Before connecting real mailboxes, also verify recipient routing, attachment access and OAuth revocation. Review previously accepted messages with pending or skipped scan details for reprocessing. A stored pass flag alone cannot establish that scanning succeeded.

## Remediation tracking

This report describes the baseline commit. Use the [worker upgrade notes](email-worker.md) for deployment. The mail patch addresses findings 1–6 and 9–11 with explicit scan states, attachment checks, transactional ingestion, durable processing and reduced logging. The OAuth and billing changes are separate reviews. Recheck the deployed versions before enabling new integrations. Production verification remains outstanding.

Historical signed provider links cannot be recalled by this patch. Review prior deliveries and pending records. Attachments lacking captured bytes or a matching clean scan stay unavailable. Expire or rotate previously delegated keys after client migration.

## Release blockers

### 1. The attachment scanner calls a missing function

`api/src/services/clamav.ts:31–35,108–133` invokes `clamd.scanBuffer`. The declarations in `api/src/types/clamdjs.d.ts` allow it, but the installed `clamdjs@1.0.2` exposes that method only on the scanner instance. Each attempt throws and the fallback records a pass. Health checks also supply a scanner where the library requires a host and port.

Inspect the installed API from `packages/api` without connecting to a daemon.

```sh
node -e 'const c=require("clamdjs"); console.log(typeof c.scanBuffer, typeof c.createScanner("localhost",3310).scanBuffer)'
# undefined function
```

Use `this.scanner.scanBuffer(buf, TIMEOUT_MS)` and `clamd.ping(CLAMAV_HOST, CLAMAV_PORT, TIMEOUT_MS)`. Correct the type declarations. Normalize trailing NUL bytes and parse both file and buffer responses consistently. The processor also requires a truthy virus name to block an attachment (`api/src/services/email-processor.ts:166–179`), so a failed scan without a parsed name can still reach delivery. Make delivery depend on an explicit clean verdict. Test clean, named detection, unknown response, oversize and unavailable cases with a local stub and the real client library.

### 2. Scanner outages are recorded as successful scans

`api/src/services/llm-guard.ts:77–85,130–131` and `api/src/services/clamav.ts:51–56,128–133` return successful results when a service is unavailable or bytes are missing. The processor persists those results and can route to the inbox or deliver externally (`api/src/services/email-processor.ts:205–217,249–275`). MCP checks a terminal status, result count and failed security flags (`shared/src/index.ts:548–553,629–649`). An unavailable scanner can therefore leave unreviewed content visible to agents.

Persist distinct pending, failed, clean and intentionally disabled states. Require all applicable checks to complete before delivery or MCP access. Retry temporary failures and expose unresolved cases for review. Replace the success expectation in `api/tests/llm-guard.test.ts:47–52`. Simulate an outage followed by recovery and assert that no message content appears in MCP lists, resources or detail responses before a successful rescan.

## High priority

### 3. SMTP routes by visible headers

`smtp-server/src/index.ts:54–71,85–93` ignores the SMTP session and derives delivery recipients from the visible To field. A blind-copy recipient can miss a message, and a visible recipient outside the envelope can receive a copy if their mailbox exists locally.

Use the accepted SMTP envelope recipients for delivery and keep display headers separate. Test a blind copy, a message without a To header, and a message where the envelope differs from the visible recipients. Assert exactly one copy per accepted mailbox and no disclosure of blind-copy addresses.

### 4. Standard Message-ID values conflict with the database schema

`smtp-server/src/index.ts:91` passes the parsed Message-ID to `api/src/inbound/routes.ts:102`, which assigns it to `inReplyTo`. The repository inserts it unchanged (`api/src/db/repositories.ts:386`) into a UUID column (`api/src/db/schema.ts:132`). PostgreSQL rejects typical values such as `<notice@example.org>`, preventing delivery.

Store external message IDs in a separate text field. Populate the internal reply UUID only after resolving an actual parent. Test the route against migrated PostgreSQL with a conventional Message-ID, a missing ID and a reply.

### 5. Worker failure can strand accepted messages

`api/src/services/email-queue.ts:22–28` removes work with BLPOP before processing. `api/src/services/email-processor.ts:300–310` only logs processing failures. Any existing scan row causes processing to stop at lines 110–116, even when routing or delivery never finished. A crash after the first scan insert can leave mail pending indefinitely.

Use durable claims with acknowledgement and retry, track completion separately from scan rows, and reconcile outstanding database records. Use a stable provider idempotency key for sends. Test worker restarts after dequeue, after one scan insert and after provider acceptance. Each message should reach one terminal state with at most one external delivery.

### 6. Attachment metadata includes provider download links

`api/src/webhooks/resend.ts:303–309,385–393` stores signed links as `storagePath`. The detail response removes only `content` and attaches the remaining fields even to redacted responses (`api/src/emails/routes.ts:33–37,196–218`). The separate URL endpoint checks ownership but does not check scan state (`api/src/attachments/routes.ts:101–128`). Private links and unreviewed attachment metadata can reach clients despite message redaction.

Allowlist public attachment fields, suppress protected metadata from MCP, and enforce scan eligibility when issuing and redeeming links. Test that provider URLs never appear in email detail JSON and that pending or failed scans cannot produce an agent download. Include manually released messages.

### 7. Disconnecting OAuth leaves the mailbox credential valid

`mcp-server/src/auth-provider.ts:150–192` returns the user's existing API key as the access token, reports a rolling century-long expiry and implements revocation as a no-op. Users cannot revoke one integration through OAuth independently of other API-key consumers.

Issue short-lived tokens bound to a client, resource and granted permissions. Persist revocable grants and expire unused authorization codes. Test independent clients, revocation, expiry and reconnect. Revoking one grant should leave the second client and unrelated API keys working.

### 8. Deleting a paid account can leave recurring billing active

Checkout starts a Stripe subscription (`api/src/settings/routes.ts:173–209`). Account deletion removes the local user (`api/src/auth/routes.ts:134–147`, `api/src/db/repositories.ts:288–290`) without coordinating cancellation. The user also loses access to the authenticated billing portal.

Define and display the cancellation policy. Confirm subscription cancellation or durably schedule reconciliation before discarding the billing association. Test free accounts, paid accounts, a Stripe timeout, repeated deletion and delayed webhooks in test mode.

## Additional reliability and privacy issues

### 9. Webhook ingestion can lose the body or create duplicates

`api/src/webhooks/resend.ts:274–291,369–411` continues after a failed body fetch, stores an empty message and acknowledges receipt. Repeated events independently create mail and queue work. Persist a unique provider ID per recipient, distinguish fetch failure from genuinely empty mail and retry incomplete ingestion. Simulate a transient fetch failure followed by duplicate events and verify one complete message and one processing job.

### 10. Support forwarding reports inconsistent delivery outcomes

`api/src/services/admin-forward.ts:133` returns a boolean result. Both `api/src/inbound/routes.ts:73–86` and `api/src/webhooks/resend.ts:347–360` record forwarding even when that result is false. Meanwhile `smtp-server/src/index.ts:94–98` reports failure whenever no mailbox row was created, including successful forwarding-only deliveries. Check the returned result and distinguish temporary failure from unknown recipients. Test success, failure and mixed recipients across both transports.

### 11. Routine logs contain private email metadata

`api/src/webhooks/resend.ts:333,404` logs senders, recipients and subjects. `api/src/services/email-processor.ts:52` logs part of a signed URL on download failure. Use opaque event IDs, counts and status codes instead. Capture logs in successful and failed ingestion tests and assert that fixture addresses, subjects and URL tokens are absent.
