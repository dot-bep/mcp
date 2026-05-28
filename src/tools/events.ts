import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { FlowEventSchema } from '@dotbep/core';

export function registerEventsTools(server: McpServer) {
  server.registerTool(
    'manage_events',
    {
      description: 'Create, update or delete flow events. Events are referenced by edges (triggerEventId) to define what triggers a transition out of a process or automation node.',
      inputSchema: {
        create: z.array(FlowEventSchema).min(1).optional(),
        update: z.array(FlowEventSchema.partial().required({ id: true })).min(1).optional(),
        remove: z.array(FlowEventSchema.shape.id).min(1).optional().describe('Events referenced by workflow edges cannot be removed.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.events.remove(remove) : null;
      const updated = update ? bep.events.update(update) : null;
      const created = create ? bep.events.add(create) : null;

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
