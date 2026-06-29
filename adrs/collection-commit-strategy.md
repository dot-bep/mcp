# ADR — Collection commit strategy: implicit for memories, explicit for reports

## Context

The core library exposes `commit({ target: 'reports' | 'memories' })` to consolidate curated artifact collections independently of the plan. The MCP must decide how to surface these operations to its consumers.

Reports and memories differ in their authorship model:

- **Reports** are authored by a human. The flow is intentional: create a report, iterate on its content, then decide when to publish. There is a clear moment of deliberate intent — the user chooses when the report is ready.
- **Memories** are authored by the LLM in autonomous loops, distilling workflow instance data into institutional knowledge. There is no human decision point in the authoring cycle — the LLM creates or updates memories as part of its reasoning, not in response to an explicit user request to consolidate.

## Decision

**Reports** — consolidation is explicit. The `commit` tool exposes `target: 'reports'` so the user (or the LLM acting on the user's instruction) can decide when a set of reports is ready to be published.

**Memories** — consolidation is implicit. `manage_memories` consolidates and syncs to the backend automatically after any successful mutation. The `commit` tool does not expose `target: 'memories'`.

## Reasoning

Requiring the user to explicitly commit memories adds a step to a loop they are not participating in. The LLM creates a memory, then the user would have to say "now commit the memories" — but they did not author the memory and have no natural decision point to attach that instruction to.

Reports are different: the user requests a report, reviews it, and decides it is done. That decision maps naturally to an explicit commit.

`target: 'memories'` remains available in the core API. Any consumer that has a different authorship model (e.g. a script, another MCP server, a direct SDK integration) can use it if their flow calls for explicit consolidation.

## Consequences

- `manage_memories` always consolidates after a successful mutation — there is no pending state for memories from the MCP's perspective.
- The `commit` tool exposes only `target: 'plan' | 'reports'`.
- The core ADR `explicit-operations.md` still holds: the MCP layer makes a consumer-level decision about which explicit operations to surface, without changing the core model.
