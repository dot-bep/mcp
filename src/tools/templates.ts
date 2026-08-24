import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import fs from 'node:fs/promises'
import { Bep } from '@dotbep/core'
import { platform, platformUserId, platformIsAdmin } from '../platform.ts'
import { session, sessionCallbacks, getSession, workingCopyPath, toon } from '../session.ts'
import { startViewer } from '../viewer.ts'

// ─── Tool: list_templates ─────────────────────────────────────────────────────

export function registerTemplatesTools(server: McpServer) {
  server.tool(
    'list_templates',
    'Returns all available BEP templates: system-provided templates and templates created by the authenticated user.',
    {},
    { readOnlyHint: true },
    async () => {
      try {
        const templates = await platform.templates.list()
        return toon({ templates })
      } catch (e) {
        return toon({ error: (e as Error).message })
      }
    }
  )

  // ─── Tool: open_template ─────────────────────────────────────────────────────

  server.tool(
    'open_template',
    'Downloads a template from the platform and loads it into the session for viewing. The session is read-only — use create_bep with templateId to start a new BEP from this template. Call get_docs first if you have not done so in this session.',
    {
      id: z.string().min(1).describe('Template record ID. Use list_templates to find available IDs.'),
    },
    { readOnlyHint: true },
    async ({ id }) => {
      if (session.bep !== null) {
        return toon({
          error: session.templateId
            ? 'A template is already loaded in session.'
            : 'A BEP is already loaded in session.',
          currentSession: session.platformId ?? `template:${session.templateId}`,
          hint: 'Use close_bep to release the current session first.',
        })
      }

      try {
        const buffer = await platform.templates.download(id)
        const bep    = await Bep.open(buffer)

        const filePath = await workingCopyPath(`template_${id}`)
        await fs.writeFile(filePath, await bep.save())

        session.bep        = bep
        session.path       = filePath
        session.templateId = id
        session.platformId = null
        session.readOnly   = true
        await startViewer()
        sessionCallbacks.notifyAvailable()

        const skillsIndex = bep.listSkills().map(name => ({
          name,
          resources: bep.listSkillResources(name),
        }))

        return toon({
          templateId: id,
          readOnly:   true,
          memories:   bep.memories.list().map(m => ({ id: m.id, name: m.name, type: m.type })),
          skill:      await bep.getSkill('bep-authoring'),
          skills:     skillsIndex,
          project:    bep.data.project,
        })
      } catch (e) {
        return toon({ error: (e as Error).message })
      }
    }
  )

  // ─── Tool: get_template ──────────────────────────────────────────────────────

  server.tool(
    'get_template',
    'Downloads a template and returns a summary of its content (roles, BIM uses, standards, phases, etc.). Use this to inspect a template before creating a BEP from it.',
    {
      id: z.string().min(1).describe('Template record ID. Use list_templates to find available IDs.'),
    },
    { readOnlyHint: true },
    async ({ id }) => {
      try {
        const buffer = await platform.templates.download(id)
        const bep = await Bep.open(buffer)
        const d = bep.data
        return toon({
          id,
          project:      d.project,
          roles:        d.roles,
          phases:       d.phases,
          milestones:   d.milestones,
          disciplines:  d.disciplines,
          bimUses:      d.bimUses.length,
          standards:    d.standards.length,
          lods:         d.lods.length,
          lois:         d.lois.length,
          deliverables: d.deliverables.length,
          workflows:    d.workflows.length,
          objectives:   d.objectives.length,
          annexes:      d.annexes.length,
        })
      } catch (e) {
        return toon({ error: (e as Error).message })
      }
    }
  )

  // ─── Tool: manage_templates ──────────────────────────────────────────────────

  server.tool(
    'manage_templates',
    'Create, update, or replace BEP templates. Creating a template saves the active BEP (stripping members, teams, notes, flags and version history) as a reusable starting point. Replacing overwrites an existing template\'s content with the active BEP — use this to update a template you already published, instead of creating a duplicate.',
    {
      create: z.array(z.object({
        tags:        z.array(z.string()).optional().describe('e.g. ["buildings", "infrastructure"]'),
      })).min(1).optional(),

      update: z.array(z.object({
        id:          z.string().min(1),
        name:        z.string().min(1).optional(),
        description: z.string().optional(),
        tags:        z.array(z.string()).optional(),
      })).min(1).optional(),

      replace: z.array(z.object({
        id:   z.string().min(1).describe('Existing template record ID to overwrite with the active BEP\'s content.'),
        tags: z.array(z.string()).optional(),
      })).min(1).optional(),
    },
    { readOnlyHint: false, destructiveHint: false },
    async ({ create, update, replace }) => {
      const results: Record<string, unknown> = {}

      const canEdit = (record: { owner: string; isSystem: boolean }) =>
        record.owner === platformUserId || (record.isSystem && platformIsAdmin)

      if (create) {
        const { bep } = getSession()
        const created: { id: string; name: string }[] = []
        const failed:  { error: string }[] = []
        for (const meta of create) {
          try {
            const bytes = await bep.save()
            const { id, name } = await platform.templates.create(bytes, { ...meta })
            created.push({ id, name })
          } catch (e) {
            failed.push({ error: (e as Error).message })
          }
        }
        results['created'] = { succeeded: created, failed }
      }

      if (update) {
        const succeeded: string[] = []
        const failed:    { id: string; error: string }[] = []
        for (const { id, ...meta } of update) {
          try {
            const record = await platform.templates.get(id)
            if (!canEdit(record)) {
              failed.push({ id, error: record.isSystem ? 'System templates can only be modified by an admin.' : 'Only the owner can update this template.' })
              continue
            }
            await platform.templates.update(id, meta)
            succeeded.push(id)
          } catch (e) {
            failed.push({ id, error: (e as Error).message })
          }
        }
        results['updated'] = { succeeded, failed }
      }

      if (replace) {
        const { bep } = getSession()
        const succeeded: string[] = []
        const failed:    { id: string; error: string }[] = []
        for (const { id, tags } of replace) {
          try {
            const record = await platform.templates.get(id)
            if (!canEdit(record)) {
              failed.push({ id, error: record.isSystem ? 'System templates can only be modified by an admin.' : 'Only the owner can replace this template.' })
              continue
            }
            const bytes = await bep.save()
            await platform.templates.upload(id, bytes, { tags })
            succeeded.push(id)
          } catch (e) {
            failed.push({ id, error: (e as Error).message })
          }
        }
        results['replaced'] = { succeeded, failed }
      }

      return toon(results)
    }
  )
}
