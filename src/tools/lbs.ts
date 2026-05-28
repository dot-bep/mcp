import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { LBSNodeBaseSchema } from '@dotbep/core';
import { getSession, saveBep, toon } from '../session.ts';

const createLbsNodeInput = LBSNodeBaseSchema.omit({ lbsNodeIds: true }).extend({
  parentId: LBSNodeBaseSchema.shape.id.optional(),
});

const updateLbsNodeInput = LBSNodeBaseSchema.omit({ lbsNodeIds: true }).partial().required({ id: true }).extend({
  parentId: LBSNodeBaseSchema.shape.id.nullable().optional().describe('null = convert to root node'),
});

export function registerLbsTools(server: McpServer) {
  server.tool(
    'manage_lbs_nodes',
    'Create, update or delete LBS nodes. Root nodes must be type "zone". Without parentId the node is root.',
    {
      create: z.array(createLbsNodeInput).min(1).optional(),
      update: z.array(updateLbsNodeInput).min(1).optional(),
      remove: z.array(LBSNodeBaseSchema.shape.id).min(1).optional(),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.lbsNodes.remove(remove) : null;
      const updated = update ? bep.lbsNodes.updateNodes(update) : null;
      const created = create ? bep.lbsNodes.addNodes(create) : null;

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
