# Hosted MCP authentication

Deploy the updated API and hosted MCP service together. During the rollout, disable the old MCP instances before accepting sign-ins. The new service refuses API responses that lack delegated scope. Existing OAuth clients need to reconnect and may need to re-register. Old bearer tokens were actual mailbox keys. Regenerate those keys in the dashboard after moving any independent API integrations to new credentials.

## Configure the service

| Environment variable | Value |
| --- | --- |
| `MCP_PUBLIC_URL` | Stable public HTTPS origin, such as `https://mcp.aiguard.email`. Use the origin alone. Local default is `http://localhost:3001`. |
| `API_URL` | GuardMail API origin. Use HTTPS or a trusted private network. Local default is `http://localhost:3000`. |
| `REDIS_URL` | Redis shared by all replicas for this deployment. Local default is `redis://localhost:6379`. |
| `MCP_READ_ONLY=true` | Required for the proposed public ChatGPT profile. Grants only `mail.read` with mailbox summaries and quota. The default full mailbox profile requests `mail`. |
| `MCP_ALLOW_API_KEY=true` | Optional migration aid on private full-mail deployments. Accepts a separate `X-API-Key` header only when no bearer header is present. Disabled by default and ignored in read-only mode. |

Route the origin to the HTTP service including registration, authorization, token, revocation, discovery and `/mcp`. Preserve browser Origin headers. Verify HTTPS termination, request limits and that reverse proxies omit credentials, request bodies, authorization codes and headers from logs. Smithery stdio still uses the configured API key.

Redis contains sensitive client registrations and restricted backend session JWTs. Use a private, access-controlled persistent Redis deployment with encryption in transit and at rest. Enable durable writes, for example AOF with `appendfsync always`, and monitor persistence and memory limits. Avoid stale snapshot restores that could undo revocations. If recovery from an old snapshot is unavoidable, discard the OAuth namespace before accepting traffic and require clients to reconnect. Registrations persist until removed. Grant records expire with the API session. Redis loss requires new sign-in and potentially new client registration.

## Verify a test account

1. Check `/.well-known/oauth-protected-resource/mcp` for the exact HTTPS resource ending in `/mcp`. Check `/.well-known/oauth-authorization-server` for the issuer, expected profile scope and S256 support.
2. Register two clients. Sign in on the GuardMail consent page, ensuring the recipient origin and permissions are correct. Use HTTPS callbacks or loopback HTTP for local development. Include the same redirect URI in the authorization code exchange.
3. Authorization codes expire after five minutes. Access tokens last up to 15 minutes. A refresh rotates both tokens and cannot extend access beyond the underlying API session, normally seven days. After that, sign in again.
4. Restart the MCP service and verify the two clients still work. POST one client's current access or refresh token to `/revoke` with its client ID and any required client secret. Confirm both tokens for that grant stop working while the other client and unrelated mailbox keys still work. A local client disconnect without a revocation request cannot notify the server.
5. Verify the public profile rejects static keys, mutation tools and resource reads. Test a password change and disabled account against the backend API. Each API request checks the user's status and applies the same redaction rules as agent access via API key.
