import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { AssetTypeSchema } from '@dotbep/core';

export function registerAssetTypesTools(server: McpServer) {
  server.tool(
    'manage_asset_types',
    'Create, update or delete asset types (e.g. "RVT", "IFC"). Used in deliverables nomenclature and referenced by softwares.',
    {
      create: z.array(AssetTypeSchema).min(1).optional(),
      update: z.array(AssetTypeSchema.partial().required({ id: true })).min(1).optional(),
      remove: z.array(AssetTypeSchema.shape.id).min(1).optional(),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.assetTypes.remove(remove) : null;
      const updated = update ? bep.assetTypes.update(update) : null;
      const created = create ? bep.assetTypes.add(create) : null;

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
