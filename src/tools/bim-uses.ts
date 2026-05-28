import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { BIMUseSchema } from '@dotbep/core';

export function registerBimUsesTools(server: McpServer) {
  server.tool(
    'manage_bim_uses',
    'Create, update or delete BIM uses',
    {
      create: z.array(BIMUseSchema.omit({ id: true })).min(1).optional(),
      update: z.array(BIMUseSchema.partial().required({ id: true })).min(1).optional(),
      remove: z.array(BIMUseSchema.shape.id).min(1).optional(),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.bimUses.remove(remove) : null;
      const updated = update ? bep.bimUses.update(update) : null;
      const created = create ? bep.bimUses.add(create) : null;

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
