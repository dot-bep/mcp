import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { AdapterSchema } from '@dotbep/core';

export function registerAdaptersTools(server: McpServer) {
  server.registerTool(
    'manage_adapters',
    {
      description: 'Create, update or delete adapters. Adapters are transformation functions declared in the BEP runtime that convert resolver output into another format.',
      inputSchema: {
        create: z.array(AdapterSchema).min(1).optional(),
        update: z.array(AdapterSchema.partial().required({ id: true })).min(1).optional(),
        remove: z.array(AdapterSchema.shape.id).min(1).optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.adapters.remove(remove) : null;
      const updated = update ? bep.adapters.update(update) : null;
      const created = create ? bep.adapters.add(create) : null;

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
