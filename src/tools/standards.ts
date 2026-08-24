import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { StandardSchema } from '@dotbep/core';

// content is the markdown TEXT — the core generates the actual contentPath
const createStandardInput = StandardSchema.omit({ id: true, contentPath: true }).extend({
  content: z.string().min(1).describe('Full content in Markdown.'),
});

export function registerStandardsTools(server: McpServer) {
  server.tool(
    'manage_standards',
    'Create, update or delete standards. Use set_standard_content to update markdown content. Fetch https://dotbep.com/docs/standards-and-guides.md before creating standards for full documentation, including how to reference other BEP data from a standard\'s content.',
    {
      create: z.array(createStandardInput).min(1).optional(),
      update: z.array(StandardSchema.partial().required({ id: true }).omit({ contentPath: true })).min(1).optional(),
      remove: z.array(StandardSchema.shape.id).min(1).optional(),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.standards.remove(remove) : null;
      const updated = update ? bep.standards.update(update) : null;
      const created = create ? bep.standards.add(create) : null;

      const anySucceeded =
        (removed?.succeeded.length ?? 0) +
        (updated?.succeeded.length ?? 0) +
        (created?.succeeded.length ?? 0) > 0;

      if (anySucceeded) await saveBep();

      return toon({
        ...(created && {
          created: {
            succeeded: created.succeeded.map(s => ({ id: s.id, name: s.name, contentPath: s.contentPath })),
            failed: created.failed,
          },
        }),
        ...(updated && { updated: { succeeded: updated.succeeded, failed: updated.failed } }),
        ...(removed && { removed: { succeeded: removed.succeeded, failed: removed.failed } }),
      });
    }
  );

  // ─── Tool: get_standard_content ──────────────────────────────────────────────

  server.tool(
    'get_standard_content',
    'Reads the markdown content of standards. See https://dotbep.com/docs/standards-and-guides.md for how referencing other BEP data from a standard works.',
    {
      ids: z.array(StandardSchema.shape.id).min(1),
      resolved: z.boolean().optional()
        .describe('If true, resolve every {{<JSONata expression>}} inline reference in the content (e.g. "{{teams[id=\'COO\'].name}}") against the current BEP data instead of returning it raw. Defaults to false.'),
    },
    { readOnlyHint: true },
    async ({ ids, resolved }) => {
      const { bep } = getSession();
      const standards: object[] = [];
      const failed: { id: string; error: string }[] = [];

      for (const id of ids) {
        try {
          const std = bep.standards.list().find(s => s.id === id);
          if (!std) {
            failed.push({ id, error: `No standard found with ID "${id}".` });
            continue;
          }
          const content = resolved ? await bep.standards.getResolvedContent(id) : await bep.standards.getContent(id);
          standards.push({ id, name: std.name, content });
        } catch (e) {
          failed.push({ id, error: (e as Error).message });
        }
      }

      return toon({ standards, failed });
    }
  );

  // ─── Tool: update_standard_content ─────────────────────────────────────────

  server.tool(
    'update_standard_content',
    'Applies targeted text patches to a standard\'s markdown content. Use instead of set_standard_content when editing specific sections. Fetch https://dotbep.com/docs/standards-and-guides.md for full documentation, including how to reference other BEP data from a standard\'s content.',
    {
      id: StandardSchema.shape.id,
      patches: z.array(z.object({
        previous: z.string().min(1).describe('Exact text to find in the current content.'),
        updated: z.string().describe('Text to replace it with.'),
        replaceAll: z.boolean().optional().describe('Replace all occurrences. Defaults to false (replaces only the first match).'),
      })).min(1),
    },
    { readOnlyHint: false, destructiveHint: false },
    async ({ id, patches }) => {
      const { bep } = getSession();

      let content: string;
      try {
        content = await bep.standards.getContent(id);
      } catch (e) {
        return toon({ error: (e as Error).message, availableStandards: bep.standards.list().map(s => ({ id: s.id, name: s.name })) });
      }

      let applied = 0;
      const failed: { previous: string; reason: string }[] = [];

      for (const { previous, updated, replaceAll } of patches) {
        if (!content.includes(previous)) {
          failed.push({ previous, reason: 'No match found.' });
          continue;
        }
        content = replaceAll
          ? content.split(previous).join(updated)
          : content.replace(previous, updated);
        applied++;
      }

      if (applied > 0) {
        try {
          bep.standards.setContent(id, content);
        } catch (e) {
          return toon({ error: (e as Error).message, applied: 0, failed });
        }
        await saveBep();
      }

      return toon({ applied, failed });
    }
  );

  // ─── Tool: set_standard_content ──────────────────────────────────────────────

  server.tool(
    'set_standard_content',
    'Updates the markdown content of a standard. Fetch https://dotbep.com/docs/standards-and-guides.md for full documentation, including how to reference other BEP data from a standard\'s content.',
    {
      id: StandardSchema.shape.id,
      content: z.string().min(1).describe('Full content in Markdown.'),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ id, content }) => {
      const { bep } = getSession();
      try {
        bep.standards.setContent(id, content);
      } catch (e) {
        return toon({ error: (e as Error).message, availableStandards: bep.standards.list().map(s => ({ id: s.id, name: s.name })) });
      }
      await saveBep();
      const std = bep.standards.list().find(s => s.id === id)!;
      return toon({ id, contentPath: std.contentPath, bytesWritten: content.length });
    }
  );
}
