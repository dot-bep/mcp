import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getSession, saveBep, toon } from '../session.ts';
import { NamingConventionSchema } from '@dotbep/core';

export function registerNamingConventionTools(server: McpServer) {
  server.tool(
    'set_deliverable_naming_convention',
    `Sets or clears the deliverable naming convention for this BEP.

The convention defines how deliverable codes are generated from a sequence of segments separated by a delimiter. Each segment is either a \`field\` (a value resolved from the deliverable or its related entities) or a \`sequence\` (a zero-padded counter).

Supported field values: "projectCode", "teamId", "zoneCode", "locationCode", "assetTypeId", "disciplineId".

Pass \`convention: null\` to remove the convention and fall back to the built-in default format.`,
    {
      convention: NamingConventionSchema.nullable()
        .describe('The new naming convention, or null to revert to the built-in default.'),
    },
    { readOnlyHint: false, destructiveHint: false },
    async ({ convention }) => {
      const { bep } = getSession();
      try {
        bep.setNamingConvention(convention);
      } catch (e) {
        return toon({ error: (e as Error).message });
      }
      await saveBep();
      return toon({ convention: bep.getNamingConvention() ?? null });
    }
  );
}
