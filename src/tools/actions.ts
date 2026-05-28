import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { ActionSchema } from '@dotbep/core';

const ActionSchemaMCP = ActionSchema.extend({
  name: ActionSchema.shape.name.describe('Must read as a role responsibility without ambiguity — verb in infinitive, concise, as it would appear in a job description. Before settling on a name, ask: if someone listed this as one of their responsibilities, would it be unambiguous what they do — even outside the BEP context? E.g. "Coordinate interdisciplinary clash detection", not "Prepare deliverable" or "Review and approve".'),
})

export function registerActionsTools(server: McpServer) {
  server.registerTool(
    'manage_actions',
    {
      description: 'Create, update or delete workflow actions',
      inputSchema: {
        create: z.array(ActionSchemaMCP.omit({ id: true })).min(1).optional(),
        update: z.array(ActionSchemaMCP.partial().required({ id: true })).min(1).optional(),
        remove: z.array(ActionSchemaMCP.shape.id).min(1).optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.actions.remove(remove) : null;
      const updated = update ? bep.actions.update(update) : null;
      const created = create ? bep.actions.add(create) : null;

      const anySucceeded =
        (removed?.succeeded.length ?? 0) +
        (updated?.succeeded.length ?? 0) +
        (created?.succeeded.length ?? 0) > 0;

      if (anySucceeded) await saveBep();

      return toon({
        ...(created && { created: { succeeded: created.succeeded, failed: created.failed } }),
        ...(updated && { updated: { succeeded: updated.succeeded, failed: updated.failed } }),
        ...(removed && { removed: { succeeded: removed.succeeded, failed: removed.failed } }),
      });
    }
  );
}
