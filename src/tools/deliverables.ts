import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { DeliverableBaseSchema } from '@dotbep/core';

export function registerDeliverablesTools(server: McpServer) {
  server.tool(
    'manage_deliverables',
    'Create, update or delete deliverables',
    {
      create: z.array(DeliverableBaseSchema.omit({ id: true })).min(1).optional(),
      update: z.array(DeliverableBaseSchema.partial().required({ id: true })).min(1).optional(),
      remove: z.array(DeliverableBaseSchema.shape.id).min(1).optional(),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.deliverables.remove(remove) : null;
      const updated = update ? bep.deliverables.update(update) : null;
      const created = create ? bep.deliverables.add(create) : null;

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
