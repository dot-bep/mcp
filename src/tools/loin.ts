import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { LOINSchema, LOINMilestoneSchema } from '@dotbep/core';

export function registerLoinTools(server: McpServer) {
  server.tool(
    'manage_loin',
    'Create, update or delete LOIN entries. For milestones within a LOIN use manage_loin_milestones.',
    {
      create: z.array(LOINSchema.omit({ id: true })).min(1).optional(),
      update: z.array(LOINSchema.partial().required({ id: true }).omit({ milestones: true })).min(1).optional(),
      remove: z.array(LOINSchema.shape.id).min(1).optional(),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.loin.remove(remove) : null;
      const updated = update ? bep.loin.update(update) : null;
      const created = create ? bep.loin.add(create) : null;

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

  // ─── Tool: add_loin_milestones ────────────────────────────────────────────────

  server.tool(
    'add_loin_milestones',
    'Adds milestones to a LOIN entry. Fails if the milestone already exists — use update_loin_milestones instead.',
    {
      items: z.array(z.object({
        loinId: LOINSchema.shape.id,
        milestones: z.array(LOINMilestoneSchema).min(1),
      })).min(1),
    },
    { readOnlyHint: false, destructiveHint: false },
    async ({ items }) => {
      const { bep } = getSession();
      const result = bep.loin.addMilestones(items);
      if (result.succeeded.length > 0) await saveBep();
      return toon({ updated: result.succeeded, failed: result.failed, summary: { total: items.length, updated: result.succeeded.length, failed: result.failed.length } });
    }
  );

  // ─── Tool: update_loin_milestones ─────────────────────────────────────────────

  server.tool(
    'update_loin_milestones',
    'Updates milestones in a LOIN entry. Fails if the milestone does not exist — use add_loin_milestones instead.',
    {
      items: z.array(z.object({
        loinId: LOINSchema.shape.id,
        milestones: z.array(LOINMilestoneSchema.partial().required({ milestoneId: true })).min(1),
      })).min(1),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ items }) => {
      const { bep } = getSession();
      const result = bep.loin.updateMilestones(items);
      if (result.succeeded.length > 0) await saveBep();
      return toon({ updated: result.succeeded, failed: result.failed, summary: { total: items.length, updated: result.succeeded.length, failed: result.failed.length } });
    }
  );

  // ─── Tool: remove_loin_milestones ─────────────────────────────────────────────

  server.tool(
    'remove_loin_milestones',
    'Removes milestones from a LOIN entry.',
    {
      items: z.array(z.object({
        loinId: LOINSchema.shape.id,
        milestoneIds: z.array(LOINMilestoneSchema.shape.milestoneId).min(1),
      })).min(1),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ items }) => {
      const { bep } = getSession();
      const result = bep.loin.removeMilestones(items);
      if (result.succeeded.length > 0) await saveBep();
      return toon({ updated: result.succeeded, failed: result.failed, summary: { total: items.length, updated: result.succeeded.length, failed: result.failed.length } });
    }
  );
}
