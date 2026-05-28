import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';

export function registerMemoryTools(server: McpServer) {
  // ─── Tool: read_memory ─────────────────────────────────────────────────────────

  server.tool(
    'read_memory',
    'Returns the contents of memory.md.',
    {},
    { readOnlyHint: true },
    async () => {
      const { bep } = getSession();
      return toon({ content: await bep.memory.get() });
    }
  );

  // ─── Tool: update_memory ──────────────────────────────────────────────────────

  server.tool(
    'update_memory',
    'Call proactively when detecting something relevant for future sessions: dismissed flags, non-obvious design decisions, user reasoning, clarifications, etc. It is the collective memory of the BEP.',
    {
      content: z.string().describe('Full content of memory.md. The LLM is responsible for integrating new content with the existing one.'),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ content }) => {
      const { bep } = getSession();
      bep.memory.set(content);
      await saveBep();
      return toon({ updated: true, bytes: content.length });
    }
  );

  // ─── Tool: summarize_memory ───────────────────────────────────────────────────

  server.tool(
    'summarize_memory',
    'Explicit request only. Returns memory.md content for condensation.',
    {},
    { readOnlyHint: true },
    async () => {
      const { bep } = getSession();
      const content = await bep.memory.get();
      return toon({
        content,
        bytes: content.length,
        hint: 'Review the content, remove obsolete or redundant entries (in the context of the BEP) and call update_memory with the condensed version.',
      });
    }
  );

}
