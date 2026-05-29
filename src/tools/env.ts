import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon, bepEnvPath } from '../session.ts';
import { EnvVarSchema } from '@dotbep/core';
import fs from 'node:fs/promises';

export function registerEnvTools(server: McpServer) {
  server.registerTool(
    'get_env_path',
    {
      description: 'Returns the local path of the bep.env file for this BEP. If the file does not exist yet, creates it as a template with all env var keys so the user can fill in the values.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      const { bep, platformId } = getSession();
      const envPath = bepEnvPath(platformId);

      const vars = bep.env.list();

      // Read existing values if the file already exists
      const existingValues = new Map<string, string>();
      let fileExisted = false;
      try {
        const content = await fs.readFile(envPath, 'utf-8');
        fileExisted = true;
        for (const line of content.split('\n')) {
          if (!line.startsWith('#') && line.includes('=')) {
            const eq = line.indexOf('=');
            const key = line.slice(0, eq).trim();
            const val = line.slice(eq + 1).trim();
            if (key) existingValues.set(key, val);
          }
        }
      } catch { /* file does not exist yet */ }

      // Rebuild from bep.env, preserving existing values
      const lines = vars.flatMap(v => [
        `# ${v.description}`,
        `${v.key}=${existingValues.get(v.key) ?? ''}`,
        '',
      ]);
      await fs.writeFile(envPath, lines.join('\n'), 'utf-8');

      return toon({ path: envPath, status: fileExisted ? 'updated' : 'created', vars: vars.map(v => v.key) });
    }
  );

  server.registerTool(
    'manage_env',
    {
      description: 'Create, update or delete environment variables. Env vars are referenced in effect handlers as config.KEY and can be marked as secret to mask their value in the UI.',
      inputSchema: {
        create: z.array(EnvVarSchema).min(1).optional(),
        update: z.array(EnvVarSchema.partial().required({ key: true })).min(1).optional(),
        remove: z.array(EnvVarSchema.shape.key).min(1).optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.env.remove(remove) : null;
      const updated = update ? bep.env.update(update) : null;
      const created = create ? bep.env.add(create) : null;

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
