import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { EnvVarSchema } from '@dotbep/core';

export function registerEnvTools(server: McpServer) {
  server.registerTool(
    'manage_env',
    {
      description: 'Create, update or delete environment variables. Env vars are referenced in effect handlers as config.KEY and can be marked as secret to mask their value in the UI.',
      inputSchema: {
        create: z.array(EnvVarSchema).min(1).optional(),
        update: z.array(EnvVarSchema.partial().required({ key: true })).min(1).optional(),
        remove: z.array(EnvVarSchema.shape.key).min(1).optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.env.remove(remove) : null;
      const updated = update ? bep.env.update(update) : null;
      const created = create ? bep.env.add(create) : null;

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
