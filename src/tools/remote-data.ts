import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon, ensureEngine } from '../session.ts';
import { RemoteDataSchema } from '@dotbep/core';

export function registerRemoteDataTools(server: McpServer) {
  server.registerTool(
    'get_remote_data',
    {
      description: 'Fetches live data from an external source by executing the resolver assigned to a remote data entry.',
      inputSchema: {
        id: z.string().min(1).describe('RemoteData.id to fetch.'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => {
      const { bep } = getSession();
      try {
        await ensureEngine();
        const data = await bep.engine.getRemoteData(id);
        return toon({ ok: true, data });
      } catch (err) {
        return toon({ ok: false, error: err instanceof Error ? err.message : String(err) });
      }
    }
  );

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
