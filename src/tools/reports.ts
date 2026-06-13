import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { getSession, toon } from '../session.js'
import { platform } from '../platform.js'

export function registerReportTools(server: McpServer) {
  server.tool(
    'upload_report',
    [
      'Upload an HTML report to the Reports section of the currently open BEP.',
      'Before generating the HTML, fetch https://app.dotbep.com/_kit/DESIGN.md to get the design system',
      '(tokens, color palette, typography, component patterns) and apply it to your report.',
      'The HTML must NOT contain any JavaScript — no <script> tags, no on* event attributes, no javascript: URLs.',
      'Only the BEP owner can upload reports.',
    ].join(' '),
    {
      name: z.string().describe('Short descriptive title for the report (e.g. "Executive summary — June 2026")'),
      html: z.string().describe('Full HTML string for the report. Must be valid HTML with no JavaScript.'),
    },
    { readOnlyHint: false, destructiveHint: false },
    async (params) => {
      const { platformId } = getSession()
      try {
        const report = await platform.reports.create(platformId, {
          name: params.name,
          html: params.html,
        })
        return toon({ created: report })
      } catch (err) {
        return toon({ error: String(err) })
      }
    }
  )
}
