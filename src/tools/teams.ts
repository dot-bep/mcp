import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { TeamBaseSchema } from '@dotbep/core';

export function registerTeamsTools(server: McpServer) {
  server.tool(
    'manage_teams',
    'Create, update or delete teams',
    {
      create: z.array(TeamBaseSchema.omit({ representativeEmail: true, memberEmails: true })).min(1).optional(),
      update: z.array(
        TeamBaseSchema.partial().required({ id: true }).extend({
          representativeEmail: TeamBaseSchema.shape.representativeEmail.or(z.literal('')),
        })
      ).min(1).optional(),
      remove: z.array(TeamBaseSchema.shape.id).min(1).optional(),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.teams.remove(remove) : null;
      const updated = update ? bep.teams.update(
        update.map(item => ({ ...item, representativeEmail: item.representativeEmail === '' ? undefined : item.representativeEmail }))
      ) : null;
      const created = create ? bep.teams.add(create) : null;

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
