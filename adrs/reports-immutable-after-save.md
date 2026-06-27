# ADR: Reports are immutable after save — no update tool exposed

## Context

Reports in dotbep are Markdown snapshots authored by an AI agent and stored inside the `.bep` archive (`reports/index.json` + `reports/{id}.md`). They are not versioned — they live outside `bep.json` and are not tracked by the diff/changelog system.

The core library (`@dotbep/core`) exposes a full CRUD API including `reports.update()`. The MCP server decides independently which core operations to expose as tools.

Reports follow a publish lifecycle: the agent drafts locally (via `write_report_content`), iterates freely, and explicitly publishes via `save_report`. After publishing, the report is visible to all collaborators on the platform.

## Problem

Should the MCP expose an `update` operation for reports that have already been saved to the backend?

Additionally, platform users can delete reports while a local BEP session is open in the MCP. If deletion is allowed during an active session, the next `notifyBrowser()` call would push a local `.bep` that still contains the deleted report — the platform would interpret it as a new (unrecognized) report.

## Decision

**Published reports are immutable via the MCP. The `manage_reports` tool exposes only `create` and `remove`; no `update` operation is provided.**

To correct or supersede a published report, the workflow is: create a new report with a revised title (e.g. "Weekly W22 — revised") and optionally remove the old one.

**Report deletion from the platform UI is blocked while a local BEP session is active.** The platform detects an active session via the WebSocket connection on port 9246. While connected, the delete button is disabled with a tooltip explaining that the BEP must be closed locally first.

## Rationale

- **Reports are snapshots in time.** Mutating a published report would silently change a document collaborators may have already read or referenced. A new report preserves the audit trail.
- **Local/backend divergence on delete.** If a report is deleted from the backend while the local `.bep` still contains it, the next reload notification would cause the platform to show the report as if it were a new unpublished draft — confusing and inconsistent.
- **`update()` exists in core for completeness**, but the MCP is not obligated to expose every core primitive. The decision of which operations are safe to expose to an LLM agent is a separate concern from the core API surface.

## Consequences

- The MCP `manage_reports` tool has no `update` parameter.
- Users who need to correct a published report must create a new one (and optionally remove the old one, provided no local session is active).
- The platform UI must check for an active viewer session before enabling the report delete action.
- `reports.update()` in `@dotbep/core` remains available for future consumers (e.g. a platform-side admin tool) that operate outside the MCP lifecycle constraints.
