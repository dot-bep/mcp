import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { GuideSchema } from '@dotbep/core';

export function registerGuidesTools(server: McpServer) {
  server.tool(
    'manage_guides',
    'Create, update or delete guides. Annexes must exist before referencing them.',
    {
      create: z.array(GuideSchema.omit({ id: true })).min(1).optional(),
      update: z.array(GuideSchema.partial().required({ id: true })).min(1).optional(),
      remove: z.array(GuideSchema.shape.id).min(1).optional(),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.guides.remove(remove) : null;
      const updated = update ? bep.guides.update(update) : null;
      const created = create ? bep.guides.add(create) : null;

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
