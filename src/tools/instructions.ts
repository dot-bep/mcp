import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { toon } from '../session.ts';

const DOCS_INDEX_URL = 'https://dotbep.com/llm/docs/index.json';
const DOCS_BASE_URL = 'https://dotbep.com/llm/docs';

export function registerInstructionsTools(server: McpServer) {
  server.tool(
    'get_docs',
    'Returns an index of the dotBEP documentation. Call this at the start of any session to understand how dotBEP works before taking any action.',
    {},
    { readOnlyHint: true, destructiveHint: false },
    async () => {
      const response = await fetch(DOCS_INDEX_URL);
      if (!response.ok) return toon({ error: `Failed to fetch docs index: ${response.status}` });
      const index = await response.json();
      return toon({ baseUrl: DOCS_BASE_URL, docs: index });
    }
  );
}
