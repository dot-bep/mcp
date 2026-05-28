import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { RemoteDataSchema } from '@dotbep/core';

export function registerRemoteDataTools(server: McpServer) {
  server.registerTool(
    'manage_remote_data',
    {
      description: 'Create, update or delete remote data sources. Remote data sources declare external URLs fetched at runtime — the BEP only stores the reference, not the data itself.',
      inputSchema: {
        create: z.array(RemoteDataSchema.omit({ id: true })).min(1).optional(),
        update: z.array(RemoteDataSchema.partial().required({ id: true })).min(1).optional(),
        remove: z.array(RemoteDataSchema.shape.id).min(1).optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.remoteData.remove(remove) : null;
      const updated = update ? bep.remoteData.update(update) : null;
      const created = create ? bep.remoteData.add(create) : null;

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
