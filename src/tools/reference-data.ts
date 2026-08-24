import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';
import { InformationDomainSchema, ReferenceNodeBaseSchema } from '@dotbep/core';

// ReferenceNodeSchema (bep.json's actual shape) is ReferenceNodeBaseSchema with
// a .refine() attached (parentId !== id) — a ZodEffects, not a plain ZodObject,
// so .omit()/.partial() can't be chained on it directly. ReferenceNodeBaseSchema
// is the pre-refine shape; the refine check itself still runs inside
// ReferenceData.add()/.update() in core, same as every other write-time check.
const createReferenceNodeInput = ReferenceNodeBaseSchema.omit({ id: true });
const updateReferenceNodeInput = ReferenceNodeBaseSchema.partial().required({ id: true });

export function registerReferenceDataTools(server: McpServer) {
  server.tool(
    'manage_information_domains',
    'Create, update or delete informationDomains — named categories (e.g. "topics", "cde") that group referenceData nodes, and that a standard can also associate with to indicate which topic it documents. Use get_reference_data to read a domain\'s nodes reconstructed into a nested tree. Fetch https://dotbep.com/docs/reference-data.md before creating domains for full documentation on structuring domains and nodes.',
    {
      create: z.array(InformationDomainSchema).min(1).optional(),
      update: z.array(InformationDomainSchema.partial().required({ id: true })).min(1).optional(),
      remove: z.array(InformationDomainSchema.shape.id).min(1).optional(),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.informationDomains.remove(remove) : null;
      const updated = update ? bep.informationDomains.update(update) : null;
      const created = create ? bep.informationDomains.add(create) : null;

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

  // ─── Tool: manage_reference_data ─────────────────────────────────────────────

  server.tool(
    'manage_reference_data',
    'Create, update or delete referenceData nodes — flat, domain-organized structured data. Nodes form a tree via parentId (omit for a root node); key only needs to be unique among siblings sharing the same informationDomainId + parentId, not globally. data may contain {{<JSONata expression>}} references (e.g. "{{teams[id=\'COO\'].name}}"), evaluated against the raw BEP object and resolved live by get_reference_data. A reference that does not resolve is NOT rejected at write time (it only shows as a visible marker when later resolved) — see the doc below. Fetch https://dotbep.com/docs/reference-data.md before creating nodes for full documentation, including the key/label distinction and grouping data of the same shape together.',
    {
      create: z.array(createReferenceNodeInput).min(1).optional(),
      update: z.array(updateReferenceNodeInput).min(1).optional(),
      remove: z.array(ReferenceNodeBaseSchema.shape.id).min(1).optional(),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ create, update, remove }) => {
      const { bep } = getSession();

      const removed = remove ? bep.referenceData.remove(remove) : null;
      const updated = update ? bep.referenceData.update(update) : null;
      const created = create ? bep.referenceData.add(create) : null;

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

  // ─── Tool: get_reference_data ─────────────────────────────────────────────────

  server.registerTool(
    'get_reference_data',
    {
      description: 'Resolves an informationDomains domain\'s flat referenceData nodes into a nested tree, keyed by each node\'s key. Every node is shaped uniformly as { label, description?, data?, children? }. {{...}} references inside data are resolved against the live BEP.',
      inputSchema: {
        informationDomainId: InformationDomainSchema.shape.id.describe('informationDomains.id to resolve.'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ informationDomainId }) => {
      const { bep } = getSession();
      try {
        const data = await bep.informationDomains.resolve(informationDomainId);
        return toon({ ok: true, data });
      } catch (err) {
        return toon({ ok: false, error: err instanceof Error ? err.message : String(err) });
      }
    }
  );
}
