import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { NoteSchema } from '@dotbep/core';

export function registerNotesTools(server: McpServer) {
  server.tool(
    'manage_notes',
    'Create or delete editor notes. Author must be a registered BEP member.',
    {
      create: z.array(NoteSchema.omit({ id: true, createdAt: true })).min(1).optional(),
      remove: z.array(NoteSchema.shape.id).min(1).optional(),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ create, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.notes.remove(remove) : null;
      const created = create ? bep.notes.add(create.map(item => ({
        ...item,
        createdAt: new Date().toISOString(),
      }))) : null;

      const anySucceeded =
        (removed?.succeeded.length ?? 0) +
        (created?.succeeded.length ?? 0) > 0;

      if (anySucceeded) await saveBep();

      return toon({
        ...(created && { created: { succeeded: created.succeeded, failed: created.failed } }),
        ...(removed && { removed: { succeeded: removed.succeeded, failed: removed.failed } }),
      });
    }
  );
}
