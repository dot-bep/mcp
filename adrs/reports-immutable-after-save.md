# ADR: Reports are immutable after consolidation — no update tool exposed

## Context

Reports in dotbep are Markdown snapshots authored by an AI agent and stored inside the `.bep` archive (`reports/index.json` + `reports/{id}.md`). They are curated artifacts — not versioned with the plan, but tracked against a baseline via `baseline/reports/index.json`.

The core library (`@dotbep/core`) exposes a full CRUD API including `reports.update()`. The MCP server decides independently which core operations to expose as tools.

Reports follow a publish lifecycle: the agent drafts locally (via `write_report_content`), iterates freely, and publishes via `commit({ target: 'reports' })`. After consolidation, the report is part of the committed baseline and visible to all collaborators on the platform.

## Decision

**Consolidated reports are immutable via the MCP. The `manage_reports` tool exposes only `create` and `remove`; no `update` operation is provided.**

To correct or supersede a consolidated report, the workflow is: create a new report with a revised title (e.g. "Weekly W22 — revised") and optionally remove the old one.

**Report deletion from the platform UI is blocked while a local BEP session is active.** The platform detects an active session via the WebSocket connection on port 9246. While connected, the delete button is disabled with a tooltip explaining that the BEP must be closed locally first.

## Rationale

- **Reports are snapshots in time.** Mutating a consolidated report would silently change a document collaborators may have already read or referenced. A new report preserves the audit trail.
- **Local/backend divergence on delete.** If a report is deleted from the backend while the local `.bep` still contains it, the next reload notification would cause the platform to show the report incorrectly.
- **`update()` exists in core for completeness**, but the MCP is not obligated to expose every core primitive. The decision of which operations are safe to expose to an LLM agent is a separate concern from the core API surface.

## Consequences

- The MCP `manage_reports` tool has no `update` parameter.
- Users who need to correct a consolidated report must create a new one (and optionally remove the old one, provided no local session is active).
- The platform UI must check for an active viewer session before enabling the report delete action.
- `reports.update()` in `@dotbep/core` remains available for future consumers that operate outside the MCP lifecycle constraints.
