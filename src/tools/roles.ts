import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { RoleSchema } from '@dotbep/core';

export function registerRolesTools(server: McpServer) {
  server.tool(
    'manage_roles',
    'Create, update or delete roles',
    {
      create: z.array(RoleSchema.omit({ id: true })).min(1).optional(),
      update: z.array(RoleSchema.partial().required({ id: true })).min(1).optional(),
      remove: z.array(RoleSchema.shape.id).min(1).optional(),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.roles.remove(remove) : null;
      const updated = update ? bep.roles.update(update) : null;
      const created = create ? bep.roles.add(create) : null;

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
