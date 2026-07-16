import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { WorkflowSchema, FlowDiagramSchema } from '@dotbep/core';

export function registerWorkflowsTools(server: McpServer) {
  server.tool(
    'manage_workflows',
    'Create, update or delete workflows. For create, provide the full workflow including diagram. Fetch https://dotbep.com/docs/workflow-design-patterns.md before creating or updating a diagram for prescriptive modeling patterns and common pitfalls.',
    {
      create: z.array(WorkflowSchema.omit({ id: true }).extend({ diagram: FlowDiagramSchema })).min(1).optional().describe("Before creating, call read(['actions', 'effects', 'automations', 'events']) Dagre layout: direction → nodes → edges; backbone before branches; same-level branches left to right. Use logical node orders. Wrong: decision → end → prepare → publish → review → start. Good: start → prepare → review → decision → publish → end."),
      update: z.array(WorkflowSchema.partial().required({ id: true }).extend({ diagram: FlowDiagramSchema.optional() })).min(1).optional().describe("To replace an existing workflow diagram, include 'diagram'."),
      remove: z.array(WorkflowSchema.shape.id).min(1).optional(),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.workflows.remove(remove) : null;
      const updated = update ? bep.workflows.update(update) : null;

      let created: ReturnType<typeof bep.workflows.add> | null = null;
      if (create) {
        created = bep.workflows.add(create);
      }

      const anySucceeded =
        (removed?.succeeded.length ?? 0) +
        (updated?.succeeded.length ?? 0) +
        (created?.succeeded.length ?? 0) > 0;

      if (anySucceeded) await saveBep();

      return toon({
        ...(created && {
          created: {
            succeeded: created.succeeded.map(w => ({
              id: w.id,
              name: w.name,
              nodeCount: Object.keys(w.diagram?.nodes ?? {}).length,
              edgeCount: Object.keys(w.diagram?.edges ?? {}).length,
            })),
            failed: created.failed,
          },
        }),
        ...(updated && { updated: { succeeded: updated.succeeded, failed: updated.failed } }),
        ...(removed && { removed: { succeeded: removed.succeeded, failed: removed.failed } }),
      });
    }
  );

  // ─── Tool: get_raci_matrix ───────────────────────────────────────────────────

  server.tool(
    'get_raci_matrix',
    'Returns the BEP RACI matrix grouped by workflow. Only includes nodes with at least one RACI field assigned.',
    {},
    { readOnlyHint: true },
    async () => {
      const { bep } = getSession();
      const { roles, rows } = bep.workflows.getRaciMatrix();
      const filteredRows = rows.filter(r =>
        r.responsible.length > 0 || r.accountable.length > 0 || r.consulted.length > 0 || r.informed.length > 0
      );
      return toon({ roles, rows: filteredRows });
    }
  );
}
