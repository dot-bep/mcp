import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { ResolverSchema } from '@dotbep/core';

export function registerResolversTools(server: McpServer) {
  server.registerTool(
    'manage_resolvers',
    {
      description: 'Create, update or delete resolvers. Resolvers are server-side handlers declared in the BEP bundle that authenticate against external services and fetch raw remote data.',
      inputSchema: {
        create: z.array(ResolverSchema).min(1).optional(),
        update: z.array(ResolverSchema.partial().required({ id: true })).min(1).optional(),
        remove: z.array(ResolverSchema.shape.id).min(1).optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.resolvers.remove(remove) : null;
      const updated = update ? bep.resolvers.update(update) : null;
      const created = create ? bep.resolvers.add(create) : null;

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
