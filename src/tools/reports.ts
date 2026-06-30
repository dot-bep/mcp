import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { ReportSchema } from '@dotbep/core'
import { getSession, saveBep, toon } from '../session.ts'

export function registerReportTools(server: McpServer) {
  // ─── Tool: manage_reports ─────────────────────────────────────────────────

  server.tool(
    'manage_reports',
    [
      'Create or delete reports for the currently open BEP.',
      'Reports are Markdown snapshots authored in dotbep Flavored Markdown (DFM).',
      'After creating, use write_report_content to draft the content, then call save_report to publish.',
      'Published reports are immutable — to correct one, delete it and create a new one.',
      'Deletion is only allowed when no local BEP session is active on the platform.',
    ].join(' '),
    {
      create: z.array(
        ReportSchema.omit({ id: true }).extend({
          content: z.string().describe('Initial Markdown content. Can be an empty string — use write_report_content to iterate before publishing.'),
        })
      ).min(1).optional(),
      remove: z.array(ReportSchema.shape.id).min(1).optional(),
    },
    { readOnlyHint: false, destructiveHint: false },
    async ({ create, remove }) => {
      const { bep } = getSession()

      const removed = remove ? bep.reports.remove(remove) : null
      const created = create ? bep.reports.add(create) : null

      const anySucceeded =
        (removed?.succeeded.length ?? 0) +
        (created?.succeeded.length ?? 0) > 0

      if (anySucceeded) await saveBep()

      return toon({
        ...(created && {
          created: {
            succeeded: created.succeeded.map(r => ({ id: r.id, name: r.name })),
            failed: created.failed,
          },
        }),
        ...(removed && { removed: { succeeded: removed.succeeded, failed: removed.failed } }),
      })
    }
  )

  // ─── Tool: get_report_content ─────────────────────────────────────────────

  server.tool(
    'get_report_content',
    'Reads the current Markdown content of a report. Call before write_report_content to get the current state.',
    {
      id: ReportSchema.shape.id,
    },
    { readOnlyHint: true },
    async ({ id }) => {
      const { bep } = getSession()
      const report = bep.reports.list().find(r => r.id === id)
      if (!report)
        return toon({ error: `Report not found: ${id}`, available: bep.reports.list().map(r => ({ id: r.id, name: r.name })) })
      try {
        const content = await bep.reports.getContent(id)
        return toon({ id, name: report.name, content })
      } catch (e) {
        return toon({ error: (e as Error).message })
      }
    }
  )

  // ─── Tool: write_report_content ───────────────────────────────────────────

  server.tool(
    'write_report_content',
    [
      'Applies targeted text patches to a report\'s Markdown content.',
      'Call get_report_content first to read the current state before patching.',
      'Fetch https://dotbep.com/docs/reports.md before writing for full documentation on how to author reports.',
      'Iterate freely; changes stay local until you call save_report.',
    ].join(' '),
    {
      id: ReportSchema.shape.id,
      patches: z.array(z.object({
        previous: z.string().min(1).describe('Exact text to find in the current content.'),
        updated: z.string().describe('Text to replace it with.'),
        replaceAll: z.boolean().optional().describe('Replace all occurrences. Defaults to false (replaces only the first match).'),
      })).min(1),
    },
    { readOnlyHint: false, destructiveHint: false },
    async ({ id, patches }) => {
      const { bep } = getSession()

      let content: string
      try {
        content = await bep.reports.getContent(id)
      } catch (e) {
        return toon({ error: (e as Error).message, available: bep.reports.list().map(r => ({ id: r.id, name: r.name })) })
      }

      let applied = 0
      const failed: { previous: string; reason: string }[] = []

      for (const { previous, updated, replaceAll } of patches) {
        if (!content.includes(previous)) {
          failed.push({ previous, reason: 'No match found.' })
          continue
        }
        content = replaceAll
          ? content.split(previous).join(updated)
          : content.replace(previous, updated)
        applied++
      }

      if (applied > 0) {
        bep.reports.setContent(id, content)
        await saveBep()
      }

      return toon({ applied, failed })
    }
  )

}
