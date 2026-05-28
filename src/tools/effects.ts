import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { FlowEffectSchema } from '@dotbep/core';

export function registerEffectsTools(server: McpServer) {
  server.registerTool(
    'manage_effects',
    {
      description: 'Create, update or delete flow effects. Effects are side-effect handlers (e.g. notifications, integrations) triggered by edges in automation nodes.',
      inputSchema: {
        create: z.array(FlowEffectSchema).min(1).optional(),
        update: z.array(FlowEffectSchema.partial().required({ id: true })).min(1).optional(),
        remove: z.array(FlowEffectSchema.shape.id).min(1).optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.effects.remove(remove) : null;
      const updated = update ? bep.effects.update(update) : null;
      const created = create ? bep.effects.add(create) : null;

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
