import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { MemorySchema } from '@dotbep/core'
import { getSession, saveBep, syncToBackend, toon } from '../session.ts'

export function registerMemoriesTools(server: McpServer) {
  // ─── Tool: manage_memories ────────────────────────────────────────────────

  server.tool(
    'manage_memories',
    [
      'Create, update, or delete project memories for the currently open BEP.',
      'Memories are LLM-generated notes distilled from workflow instance data.',
      'Two types: realization (institutional learning that should shape future behavior) and pattern (recurring behavior or correlation).',
      'IDs are caller-provided kebab-case slugs — choose a slug that describes what the memory captures.',
      'The slug is stable: do not change it when updating the display name.',
      'Call get_memory_content first when rewriting an existing memory body.',
    ].join(' '),
    {
      create: z.array(
        MemorySchema.omit({ createdAt: true, updatedAt: true }).extend({
          content: z.string().describe('Markdown body of the memory. Three paragraphs max, one sentence each. No wikilinks in the body — put related memory slugs in the links field.'),
        })
      ).min(1).optional(),
      update: z.array(
        MemorySchema.partial().required({ id: true }).extend({
          content: z.string().describe('Full updated Markdown body. Replaces the existing body entirely.').optional(),
        })
      ).min(1).optional(),
      remove: z.array(MemorySchema.shape.id).min(1).optional(),
    },
    { readOnlyHint: false, destructiveHint: false },
    async ({ create, remove, update }) => {
      const { bep } = getSession()

      const now = new Date().toISOString()
      const created = create ? bep.memories.add(create.map(c => ({ ...c, createdAt: now, updatedAt: now }))) : null
      const updated = update ? bep.memories.update(update) : null
      const removed = remove ? bep.memories.remove(remove) : null

      const anySucceeded =
        (created?.succeeded.length ?? 0) +
        (updated?.succeeded.length ?? 0) +
        (removed?.succeeded.length ?? 0) > 0

      if (anySucceeded) {
        await bep.history.commit({ target: 'memories' })
        await saveBep()
        await syncToBackend()
      }

      return toon({
        ...(created && {
          created: {
            succeeded: created.succeeded.map(m => ({ id: m.id, name: m.name, type: m.type })),
            failed: created.failed,
          },
        }),
        ...(updated && {
          updated: {
            succeeded: updated.succeeded.map(m => ({ id: m.id, name: m.name })),
            failed: updated.failed,
          },
        }),
        ...(removed && { removed: { succeeded: removed.succeeded, failed: removed.failed } }),
      })
    }
  )

  // ─── Tool: get_memory_content ─────────────────────────────────────────────

  server.tool(
    'get_memory_content',
    'Returns the Markdown body of a memory. Call before updating to read the current state.',
    {
      id: MemorySchema.shape.id,
    },
    { readOnlyHint: true },
    async ({ id }) => {
      const { bep } = getSession()
      const memory = bep.memories.list().find(m => m.id === id)
      if (!memory)
        return toon({ error: `Memory not found: ${id}`, available: bep.memories.list().map(m => ({ id: m.id, name: m.name })) })
      try {
        const content = await bep.memories.getContent(id)
        return toon({ id, name: memory.name, type: memory.type, links: memory.links, content })
      } catch (e) {
        return toon({ error: (e as Error).message })
      }
    }
  )
}
