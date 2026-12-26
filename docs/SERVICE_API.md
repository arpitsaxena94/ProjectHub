# ProjectHub Service API

ProjectHub can accept server-to-server project and task updates without sharing a browser login session.

## Create a token

1. Sign in to the hosted ProjectHub workspace.
2. Open **Integrations → ProjectHub Service API**.
3. Name the token (for example, `Star Hunter`) and generate it.
4. Copy the token once. It is stored as a SHA-256 hash and cannot be retrieved later.
5. Add it to the external app's server environment as `PROJECTHUB_API_KEY`. Never expose it in browser JavaScript or commit it to Git.

Tokens are scoped to the ProjectHub account that created them. Revoking a token immediately blocks future API calls.

## Endpoint

`POST /api/service/v1/sync`

Headers:

```http
Authorization: Bearer phs_REDACTED
Content-Type: application/json
```

Example body:

```json
{
  "source": "star-hunter",
  "project": {
    "external_key": "arpitsaxena94/star-hunter",
    "name": "Star Hunter",
    "description": "Mobile-first space survival arcade game",
    "category": "Development",
    "status": "active",
    "health": "on_track",
    "priority": "high",
    "progress": 75,
    "github_repo_full_name": "arpitsaxena94/star-hunter",
    "github_url": "https://github.com/arpitsaxena94/star-hunter",
    "github_default_branch": "feature/star-hunter-v1",
    "live_url": "https://star-hunter-ik0p.onrender.com",
    "testing_status": "passed",
    "production_status": "live",
    "test_passed": 2,
    "test_failed": 0,
    "build_count": 2
  },
  "tasks": [
    {
      "external_key": "posthog-event-ingestion",
      "title": "Verify Star Hunter PostHog event ingestion",
      "status": "in_progress",
      "priority": "high"
    }
  ]
}
```

The API upserts the project and tasks. Repeating the same `source`, project `external_key`, and task `external_key` updates existing records instead of creating duplicates. The API never accepts a caller-supplied ProjectHub owner ID; ownership always comes from the service token.

## Response

```json
{
  "ok": true,
  "project_id": "…",
  "tasks_created": 1,
  "tasks_updated": 0,
  "tasks_received": 1
}
```
