# ADR: No destructive tools in the MCP server

## Context

The MCP server exposes dotbep operations to AI agents (LLMs). Agents operate autonomously and can invoke any registered tool based on their interpretation of user intent — including tools that permanently destroy data.

BEPs and templates represent significant user work (structured authoring, version history, collaborator setup). A mistaken or hallucinated deletion call cannot be undone.

## Problem

Should the MCP server expose tools that permanently delete BEPs or templates from the platform?

## Decision

**Destructive platform operations (delete BEP, delete template) are not exposed as MCP tools.**

- `delete_bep` was removed from `src/tools/bep.ts`.
- The `remove` parameter was removed from `manage_templates` in `src/tools/templates.ts`.

Deletion remains available through the platform UI, where a human must navigate to the action and confirm it explicitly.

## Rationale

- **Blast radius asymmetry**: the cost of an accidental deletion (lost work, no recovery path) far exceeds the cost of requiring the user to open the platform UI.
- **LLM failure modes**: agents can hallucinate intent, misinterpret ambiguous instructions ("clean up old BEPs"), or act on stale context. Removing the capability eliminates the risk entirely.
- **Principle of least capability**: the MCP server should expose only what is needed for authoring workflows. Deletion is a lifecycle operation that belongs in the UI, where confirmation is inherent to the flow.

## Consequences

- Users who want to delete a BEP or template must do so from the platform UI.
- The MCP server cannot be used to automate bulk deletions — this is intentional.
- If a `create_bep` or `manage_templates` call creates an unwanted record, the user must clean it up manually.
