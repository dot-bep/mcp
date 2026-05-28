import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { FlowAutomationSchema } from '@dotbep/core';

export function registerAutomationsTools(server: McpServer) {
  server.registerTool(
    'manage_automations',
    {
      description: 'Create, update or delete flow automations. Automations are automated steps in a workflow (type "automation" nodes) that execute a handler, consume payload fields, and return output fields used by outgoing edge guards.',
      inputSchema: {
        create: z.array(FlowAutomationSchema).min(1).optional(),
        update: z.array(FlowAutomationSchema.partial().required({ id: true })).min(1).optional(),
        remove: z.array(FlowAutomationSchema.shape.id).min(1).optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.automations.remove(remove) : null;
      const updated = update ? bep.automations.update(update) : null;
      const created = create ? bep.automations.add(create) : null;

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
