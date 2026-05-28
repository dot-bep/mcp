import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { ExtensionSchema } from '@dotbep/core';

export function registerExtensionsTools(server: McpServer) {
  server.tool(
    'manage_extensions',
    'Create, update or delete file extensions',
    {
      create: z.array(ExtensionSchema).min(1).optional(),
      update: z.array(ExtensionSchema.partial().required({ id: true })).min(1).optional(),
      remove: z.array(ExtensionSchema.shape.id).min(1).optional(),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.extensions.remove(remove) : null;
      const updated = update ? bep.extensions.update(update) : null;
      const created = create ? bep.extensions.add(create) : null;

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
