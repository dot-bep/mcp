import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { ProjectSchema } from '@dotbep/core';

export function registerProjectTools(server: McpServer) {
  // ─── Tool: update_project ────────────────────────────────────────────────────

  server.tool(
    'update_project',
    'Updates project metadata.',
    ProjectSchema.partial().shape,
    { readOnlyHint: false, destructiveHint: true },
    async (patch) => {
      const { bep } = getSession();
      const before = { ...bep.project.get() };
      try {
        bep.project.update(patch);
      } catch (e) {
        return toon({ error: (e as Error).message });
      }
      await saveBep();
      return toon({ before, after: { ...bep.project.get() } });
    }
  );

  // ─── Tool: set_project_icon ───────────────────────────────────────────────────

  server.tool(
    'set_project_icon',
    'Sets or updates the project SVG icon.',
    {
      svg: z.string().min(1),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ svg }) => {
      const { bep } = getSession();
      const trimmed = svg.trim();
      if (!trimmed.startsWith('<svg') && !trimmed.startsWith('<?xml')) {
        return toon({ error: 'Content does not appear to be a valid SVG. Must start with <svg or <?xml.' });
      }
      bep.icon.set(svg);
      await saveBep();
      return toon({ message: 'Project icon updated.' });
    }
  );
}
