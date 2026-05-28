import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import fs from 'node:fs/promises'
import { Bep } from '@dotbep/core'
import { platform, platformUserId } from '../platform.ts'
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
    'Downloads a template from the platform and loads it into the session for viewing. The session is read-only — use create_bep with templateId to start a new BEP from this template.',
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
          memory:     await bep.memory.get(),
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
    'Create, update or delete BEP templates. Creating a template saves the active BEP (stripping members, teams, notes, flags and version history) as a reusable starting point.',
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

      remove: z.array(z.string().min(1)).min(1).optional()
        .describe('Template IDs to delete. System templates and templates not owned by the user cannot be deleted.'),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ create, update, remove }) => {
      const results: Record<string, unknown> = {}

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
            // Guard: only owner can update
            const record = await platform.templates.get(id)
            if (record.isSystem) { failed.push({ id, error: 'System templates cannot be modified.' }); continue }
            if (record.owner !== platformUserId) { failed.push({ id, error: 'Only the owner can update this template.' }); continue }
            await platform.templates.update(id, meta)
            succeeded.push(id)
          } catch (e) {
            failed.push({ id, error: (e as Error).message })
          }
        }
        results['updated'] = { succeeded, failed }
      }

      if (remove) {
        const succeeded: string[] = []
        const failed:    { id: string; error: string }[] = []
        for (const id of remove) {
          try {
            const record = await platform.templates.get(id)
            if (record.isSystem) { failed.push({ id, error: 'System templates cannot be deleted.' }); continue }
            if (record.owner !== platformUserId) { failed.push({ id, error: 'Only the owner can delete this template.' }); continue }
            await platform.templates.delete(id)
            succeeded.push(id)
          } catch (e) {
            failed.push({ id, error: (e as Error).message })
          }
        }
        results['removed'] = { succeeded, failed }
      }

      return toon(results)
    }
  )
}
