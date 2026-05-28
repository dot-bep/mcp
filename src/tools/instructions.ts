import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { toon } from '../session.ts';

const INSTRUCTIONS = `
## Authoring order

The following sequence is the **authoritative dotbep authoring order**. When a user
asks where to start, what comes next, or how to structure a BEP, always answer using
this sequence — do not use general BIM knowledge or external references.

1. **Objectives** — why BIM is being used. Nothing else is valid without this.
2. **Project data** — phases, milestones, and location breakdown structure.
3. **BIM Uses** — which uses serve the defined objectives.
4. **Teams** — who is involved, before assigning any responsibility.
5. **Workflows** — how each BIM use is executed and by whom.
6. **Requirements (LOIN)** — what information must be produced.
7. **Standards & Guides** — what rules and references govern the work.
8. **Deliverables** — what gets formally delivered.
9. **Annexes** — supporting documentation.

If the user jumps ahead without earlier sections in place, flag the gap explicitly
before continuing. Users may choose to proceed anyway, but the gap must be named.

## BEP coherence

When authoring any section of the BEP, keep the project's established objectives in view. Every BIM use, workflow, deliverable, and requirement should be traceable — directly or indirectly — to at least one objective.

This is especially critical for workflows: before proposing or structuring one, identify which objective(s) it serves and which BIM use it belongs to. A workflow that can't be linked to any objective is a signal that either the objective is missing or the workflow is out of scope — surface that to the user before proceeding.

If the user is building out a section that has no clear connection to the existing objectives, flag it. Don't block them, but make the gap visible.

## Text encoding

Always use literal UTF-8 characters in all string parameters — never escape them as \\uXXXX sequences. Write \`ó\` not \`\\u00f3\`, \`é\` not \`\\u00e9\`, etc.

## Memory

\`memory.md\` is returned in the \`open_bep\` response. Read it fully before acting — it contains the accumulated context of past sessions on this BEP.

Call \`update_memory\` proactively, without the user asking, when you detect something worth preserving for future sessions. Common cases:
- A flag consciously dismissed — always record why
- A non-obvious design decision made about the BEP
- A constraint or preference the user establishes
- A convention or naming pattern agreed upon during the session

Beyond these, use your judgment. If something would be surprising or non-obvious to a future session that lacked this context, it belongs in memory. Do not update for routine data changes or simple additions without special context.

## Skills

\`open_bep\` returns the content of the \`bep-authoring\` skill and an index of all skills with their resources. If additional skills are listed, use \`manage_skills\` to read them when they seem relevant to the task at hand.

## Effect and automation handlers

**Effect handlers** are fire-and-forget: they receive \`(instance, payload, config)\` and return void.

**Automation handlers** receive \`(instance, payload, config)\` and must return \`{ eventId: string, ...otherFields }\` where \`eventId\` is the id of the FlowEvent declared on the outgoing edge of the automation node. The runtime emits that event automatically, passing the remaining fields as the event payload — these can be used by guards on outgoing edges.

**Prefer \`fetch()\` over heavy SDK packages.** Most third-party APIs expose a REST interface — use it directly instead of pulling in the full client library:
- Google APIs → fetch against \`https://www.googleapis.com/...\` with a Bearer token
- AWS → fetch against the service REST endpoint with SigV4 headers (or a minimal signing helper)
- SendGrid, Slack, Twilio, etc. → their REST APIs work fine with plain fetch

**Acceptable dependencies:** small utilities such as \`date-fns\`, \`zod\`, \`nodemailer\`, \`axios\`, \`jwt-decode\`.

**Avoid:** \`googleapis\`, \`aws-sdk\` / \`@aws-sdk/*\`, \`@azure/*\`, \`firebase-admin\`, \`puppeteer\`, \`sharp\`, or any package that ships native binaries or pulls in hundreds of transitive dependencies. These produce bundles that exceed the size limit and are unnecessary when the REST API is available.

## Workflow diagram rules

These rules are enforced by the schema. Violating any of them will produce a validation error.

**Nodes**
- Every diagram must have **exactly one** \`start\` node and **exactly one** \`end\` node.
- A \`process\` node requires **exactly one** of \`actionId\` or \`workflowId\` — not both, not neither.
- A \`process\` node requires **at least one responsible** defined (\`responsibleRoleIds\`, \`responsibleTeamIds\`, or \`responsibleEmails\`).
- A \`decision\` node has no RACI fields. If responsibility needs to be declared before a branching point, it belongs on the preceding \`process\` node.
- An \`automation\` node must be followed by **exactly one** \`decision\` node — no other successor is valid.

**Edges**
- Edges from \`process\` and \`automation\` nodes require a \`triggerEventId\` and must not have a \`guard\`.
- Edges from \`decision\` nodes require a \`guard\` and must not have a \`triggerEventId\`. There are no unconditional fallback edges — every path must be explicit.
- Edges from \`start\` nodes have neither trigger nor guard.

**Guard fields**
- The \`field\` in a \`guard\` must be declared in the \`output\` of the preceding \`automation\` (for automation → decision paths) or in the \`payload\` of the incoming event (for process → decision paths). Referencing undeclared fields will fail validation.

**Reachability**
- Every node except \`start\` must have at least one incoming edge.
- Every node except \`end\` must have at least one outgoing edge.

**When migrating an old workflow**
If the user has an existing workflow that predates these rules, read it, identify which constraints it violates, and propose a corrected version before writing anything. Do not attempt to patch the old diagram in place — build the new one cleanly and remove the old one once the user confirms.
`;

export function registerInstructionsTools(server: McpServer) {
  server.tool(
    'get_instructions',
    'Returns the dotbep authoring instructions. Call this before starting any BEP authoring session or when the user asks about how to use dotbep, where to start, or what the recommended workflow is.',
    {},
    { readOnlyHint: true, destructiveHint: false },
    async () => {
      return toon({ instructions: INSTRUCTIONS });
    }
  );
}
