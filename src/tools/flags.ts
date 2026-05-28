import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { FlagBaseSchema } from '@dotbep/core';

export function registerFlagsTools(server: McpServer) {
  server.tool(
    'manage_flags',
    'Create or delete flags. When removing a flag consciously, document the decision in memory.md. Use add without analyze_bep for targeted observations.',
    {
      create: z.array(FlagBaseSchema.omit({ id: true, generatedAt: true })).min(1).optional(),
      remove: z.array(FlagBaseSchema.shape.id).min(1).optional(),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ create, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.flags.remove(remove) : null;
      const created = create ? bep.flags.add(create.map(item => ({
        ...item,
        generatedAt: new Date().toISOString(),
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

  // ─── Tool: analyze_bep ────────────────────────────────────────────────────────

  server.tool(
    'analyze_bep',
    'Explicit request only. Returns full BEP + standards + existingFlags for integrity analysis. NOT for reading data. Flow: analyze structural+semantic coherence → reconcile existingFlags → manage_flags. memory/skill are context, not subjects of analysis.',
    {},
    { readOnlyHint: true },
    async () => {
      const { bep } = getSession();

      const resolvedStandards = await Promise.all(
        bep.standards.list().map(async s => ({
          id: s.id,
          name: s.name,
          content: await bep.readFile(s.contentPath),
        }))
      );

      return toon({
        bep: bep.data,
        resolvedStandards,
        existingFlags: bep.flags.list(),
      });
    }
  );
}
