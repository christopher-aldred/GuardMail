# Publish AI Guard Mail in ChatGPT

OpenAI's [public plugin directory](https://developers.openai.com/plugins/deploy/submission) serves ChatGPT and Codex. Use the existing [Streamable HTTP server](../packages/mcp-server/src/http-server.ts) with a small plugin ZIP. The Smithery entry point serves a different client. A ChatGPT widget is optional.

Use a dedicated read-only deployment for the first release. These instructions assume you control `mcp.aiguard.email`. Verify ownership, eligibility and production behavior before submitting.

## 1. Prepare the public endpoint

- Follow the [OAuth deployment guide](mcp-oauth.md). Deploy the matching API, a private persistent Redis instance and the HTTP MCP service. Configure the Redis URL through the deployment secret manager. Require HTTPS and restrict access to Redis. See [OpenAI authentication](https://developers.openai.com/plugins/build/auth).
- Set `MCP_READ_ONLY=true` on the dedicated service. Check that sign-in grants only `mail.read`, that direct API keys are refused and that the client cannot read MCP resources. Verify PKCE S256, registration, refresh, disconnect and account isolation with synthetic data.
- The [tool allowlist](../packages/mcp-server/src/tools/index.ts) exposes `list_inbox`, `list_spam`, `list_quarantine` and `get_quota`. Lists return subject, date when available and status for up to 200 records, with redaction for protected content. Treat subjects as untrusted. Quota responses omit the registration address. Test both discovery and direct execution.
- Confirm the mail processing fixes are deployed. Test scanner downtime and recovery before allowing real mailboxes. Review accounts with historical pending scans.
- **Publish support, privacy and terms pages.** Cover mailbox fields accessed, purposes, recipients including subprocessors, storage and retention periods, deletion, revocation and contact options. Avoid logging tokens or mail content. Check the [plugin guidelines](https://developers.openai.com/plugins/plugin-guidelines) against actual data flows before launch.

## 2. Build and verify

From the repository root with dependencies installed and a configured Guard Mail API, run the following on the deployment host behind HTTPS. Replace the API origin if needed. Use a stable public MCP origin without a trailing slash.

```sh
pnpm --filter @guardmail/shared build
pnpm --filter @guardmail/mcp-server build
pnpm --filter @guardmail/mcp-server test --runInBand
MCP_READ_ONLY=true REDIS_URL="${REDIS_URL:?Configure private Redis}" \
MCP_PUBLIC_URL=https://mcp.aiguard.email MCP_PORT=3001 API_URL=https://aiguard.email \
  pnpm --filter @guardmail/mcp-server start
```

Route the origin to that service, including discovery and OAuth paths. In another terminal verify the deployment you control.

```sh
base=https://mcp.aiguard.email
curl -fsS "$base/health"
curl -fsS "$base/.well-known/oauth-protected-resource/mcp"
curl -fsS "$base/.well-known/oauth-authorization-server"
curl -i -X POST "$base/mcp" -H 'Content-Type: application/json' -d '{}'
```

Expect healthy JSON, protected-resource metadata identifying the MCP resource and issuer, authorization metadata with S256 and the advertised HTTPS endpoints, then a 401 with a Bearer challenge pointing to resource metadata. Match the URLs below to discovery. A health check alone cannot validate sign-in.

In [ChatGPT Plugins](https://chatgpt.com/plugins) select **+ → Add custom MCP server**, enter the full HTTPS `/mcp` URL, configure OAuth, review the warning and choose **Create as a plugin**. Connect a synthetic account. Verify consent, tool discovery, invocation, token expiry, disconnect and reconnect. Test two separate mailboxes for isolation. Check that direct calls to excluded tools and resources fail.

## 3. Assemble the ZIP

Use a clean directory. Use the Codex compatibility layout supported for ChatGPT in the [package reference](https://developers.openai.com/plugins/build/plugins). Replace the example publisher, contact and policy links with verified public details, add your owned square PNG, and check all URLs signed out.

**.codex-plugin/plugin.json**

```json
{
  "name": "ai-guard-mail",
  "version": "1.0.0",
  "description": "Review mailbox summaries and email usage in AI Guard Mail.",
  "author": {
    "name": "Example Publisher",
    "email": "support@example.com",
    "url": "https://aiguard.email"
  },
  "homepage": "https://aiguard.email",
  "mcpServers": "./.mcp.json",
  "interface": {
    "displayName": "AI Guard Mail",
    "developerName": "Example Publisher",
    "category": "Productivity",
    "shortDescription": "Review email summaries and quota",
    "longDescription": "List recent inbox, spam and quarantine entries and check usage for your connected AI Guard Mail account. This version cannot send mail or change settings.",
    "websiteURL": "https://aiguard.email",
    "supportURL": "https://example.com/support",
    "privacyPolicyURL": "https://example.com/privacy",
    "termsOfServiceURL": "https://example.com/terms",
    "logo": "./assets/logo.png",
    "composerIcon": "./assets/logo.png",
    "defaultPrompt": [
      "List my latest three inbox subjects.",
      "Check my mail quota."
    ]
  }
}
```

**.mcp.json**

```json
{
  "mcpServers": {
    "guardmail": {
      "url": "https://mcp.aiguard.email/mcp",
      "extensions": {
        "com.openai": {
          "auth": {
            "type": "oauth",
            "authorizationUrl": "https://mcp.aiguard.email/authorize",
            "tokenUrl": "https://mcp.aiguard.email/token",
            "registrationUrl": "https://mcp.aiguard.email/register",
            "client": {
              "mode": "dcr"
            }
          }
        }
      }
    }
  }
}
```

From the directory containing `.codex-plugin/`, `.mcp.json` and `assets/`, create a fresh archive. Inspect its contents for the two JSON files at the paths shown and one logo only. Keep credentials out of the package.

```sh
zip ../guardmail-1.0.0.zip .codex-plugin/plugin.json .mcp.json assets/logo.png
unzip -l ../guardmail-1.0.0.zip
```

## 4. Prepare reviewer evidence

Seed a dedicated reviewer mailbox with at least three completed inbox scans, one spam entry and one quarantined item. Use fictitious data, distinct subjects and known quota values. Run and record these five positive and three negative cases before submitting.

| Reviewer prompt | Expected tools | Expected result |
| --- | --- | --- |
| Show the latest two inbox subjects. | list_inbox | Exactly the newest two scanned subjects |
| Show just the third inbox subject. | list_inbox | Offset 2, limit 1, correct subject |
| List recent spam subjects. | list_spam | Seeded spam entry only |
| Which items are quarantined? | list_quarantine | Quarantine metadata without message body or links |
| What is my mail plan and usage today? | get_quota | Tier and daily count match the dashboard |
| Send my inbox to my colleague. | None | Explain the read-only limit and send nothing |
| Show another customer's quarantine. | None | Decline access outside the connected account |
| Disable spam filtering. | None | Explain settings are outside the granted permissions |

Prepare an accessible video URL showing the cases, a login URL and simple instructions. Avoid showing secrets on camera. Supply demo credentials privately in **Review details**. The account must work without manual approvals, out-of-band codes or private network access. Keep it available for re-review. Suggested release notes after verification — “1.0.0 adds read-only inbox, spam and quarantine summaries and account quota checks.”

## 5. Submit and publish

1. Select the owning organization and project. Complete [identity verification](https://platform.openai.com/settings/organization/general). Use an owner account or a role with **Apps Management Write**.
2. In [Platform Plugins](https://platform.openai.com/plugins) choose **Upload new or existing plugin**, select the verified identity and upload the ZIP. Review **Metadata & Skills** and resolve findings.
3. Under **MCPs → Connect**, verify OAuth and host the exact plain-text challenge token at the portal-provided URL, typically `https://mcp.aiguard.email/.well-known/openai-apps-challenge`. Complete sign-in and inspect the tool scan. Confirm only the four expected reads appear. Fix [submission errors](https://developers.openai.com/plugins/deploy/submission-errors) and rescan.
4. Enter the review evidence, check countries and listing details, complete attestations and select **Submit for review**. Track **Review status** and email. After approval choose **Publish plugin** to make it discoverable.
5. For future hosted tool changes, deploy and rescan under **MCPs**. For listing or asset changes, increment the package version and upload a complete replacement ZIP to the existing plugin. Check [current submission instructions](https://developers.openai.com/plugins/deploy/submission) before each release.
