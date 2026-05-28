import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { MilestoneSchema } from '@dotbep/core';

export function registerMilestonesTools(server: McpServer) {
  server.tool(
    'manage_milestones',
    'Create, update or delete milestones',
    {
      create: z.array(MilestoneSchema.omit({ id: true })).min(1).optional(),
      update: z.array(MilestoneSchema.partial().required({ id: true })).min(1).optional(),
      remove: z.array(MilestoneSchema.shape.id).min(1).optional(),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.milestones.remove(remove) : null;
      const updated = update ? bep.milestones.update(update) : null;
      const created = create ? bep.milestones.add(create) : null;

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
