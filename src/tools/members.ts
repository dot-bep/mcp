import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { platformAuthor } from '../platform.ts';
import { MemberSchema, TeamSchema } from '@dotbep/core';

export function registerMembersTools(server: McpServer) {
  server.tool(
    'manage_members',
    'Create, update or delete members',
    {
      create: z.array(MemberSchema.extend({
        teamId: TeamSchema.shape.id,
        isRepresentative: z.boolean().optional(),
        bepEditor: z.boolean().optional(),
      })).min(1).optional(),
      update: z.array(MemberSchema.partial().required({ email: true }).extend({
        teamId: TeamSchema.shape.id.optional(),
        isRepresentative: z.boolean().optional(),
        bepEditor: z.boolean().optional(),
      })).min(1).optional(),
      remove: z.array(MemberSchema.shape.email).min(1).optional(),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const ownerSkipped = remove?.includes(platformAuthor) ?? false;
      const filteredRemove = remove?.filter(email => email !== platformAuthor);

      const removed = filteredRemove?.length ? bep.members.removeFromBep(filteredRemove) : null;
      const updated = update ? bep.members.updateInTeam(update) : null;
      const created = create ? bep.members.addToTeam(create) : null;

      const anySucceeded =
        (removed?.succeeded.length ?? 0) +
        (updated?.succeeded.length ?? 0) +
        (created?.succeeded.length ?? 0) > 0;

      if (anySucceeded) await saveBep();

      return toon({
        ...(created && { created: { succeeded: created.succeeded, failed: created.failed } }),
        ...(updated && { updated: { succeeded: updated.succeeded, failed: updated.failed } }),
        ...(removed && { removed: { succeeded: removed.succeeded, failed: removed.failed } }),
        ...(ownerSkipped && { note: `${platformAuthor} was not removed — they are the original author of this BEP.` }),
      });
    }
  );
}
