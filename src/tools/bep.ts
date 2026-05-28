import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import fs from 'node:fs/promises'
import { Bep, ProjectSchema } from '@dotbep/core'
import pkg from '../../package.json' with { type: 'json' }
import { platform, platformUserId, platformName, platformAuthor } from '../platform.ts'
import { session, sessionCallbacks, getSession, saveBep, workingCopyPath, toon } from '../session.ts'
import { startViewer } from '../viewer.ts'

// ─── Manifest ─────────────────────────────────────────────────────────────────

function buildManifest(bep: import('@dotbep/core').Bep, version: string, versions: { date?: string }[], status: unknown) {
  const d = bep.data
  return {
    version,
    lastCommit:   (versions.at(-1) as { date?: string })?.date ?? null,
    roles:        d.roles.length,
    teams:        d.teams.length,
    members:      d.members.length,
    phases:       d.phases.length,
    milestones:   d.milestones.length,
    lbs:          d.lbs.length,
    disciplines:  d.disciplines.length,
    deliverables: d.deliverables.length,
    workflows:    d.workflows.length,
    bimUses:      d.bimUses.length,
    standards:    d.standards.length,
    loin:         d.loin.length,
    flags:        d.flags.length,
    notes:        d.notes.length,
    pendingChanges: status,
  }
}

export function registerBepTools(server: McpServer) {
  // ─── Tool: list_beps ──────────────────────────────────────────────────────────

  server.tool(
    'list_beps',
    'Returns all BEPs the authenticated user has access to (owned or as member).',
    {},
    { readOnlyHint: true },
    async () => {
      try {
        const beps = await platform.beps.list()
        return toon({ beps: beps.map(b => ({ ...b, url: `https://app.dotbep.com/bep/${b.id}` })) })
      } catch (e) {
        return toon({ error: (e as Error).message })
      }
    }
  )

  // ─── Tool: open_bep ───────────────────────────────────────────────────────────

  server.tool(
    'open_bep',
    'Downloads a BEP from the platform by its record ID and loads it into the session.',
    {
      id: z.string().min(1).describe('Platform record ID. Use list_beps to find available IDs.'),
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
        const record = await platform.beps.get(id)
        const isOwner = record.owner === platformUserId

        const filePath = await workingCopyPath(id)
        let bep: Bep
        let source: 'local' | 'platform'

        try {
          const buffer = await fs.readFile(filePath)
          bep    = await Bep.open(buffer)
          source = 'local'
        } catch {
          const bytes = await platform.beps.download(id)
          bep    = await Bep.open(bytes)
          source = 'platform'
          await fs.writeFile(filePath, await bep.save())
        }

        session.bep        = bep
        session.path       = filePath
        session.platformId = id
        session.readOnly   = !isOwner
        await startViewer()
        sessionCallbacks.notifyAvailable()

        const version  = await bep.history.current()
        const versions = await bep.history.list()
        const status   = await bep.history.status()

        const skillsIndex = bep.listSkills().map(name => ({
          name,
          resources: bep.listSkillResources(name),
        }))

        return toon({
          url:        `https://app.dotbep.com/bep/${id}`,
          source,
          readOnly:   !isOwner,
          mcpVersion: `@dotbep/mcp@${pkg.version}`,
          memory:     await bep.memory.get(),
          skill:      await bep.getSkill('bep-authoring'),
          skills:     skillsIndex,
          project:    bep.data.project,
          manifest:   buildManifest(bep, version, versions, status),
        })
      } catch (e) {
        return toon({ error: (e as Error).message })
      }
    }
  )

  // ─── Tool: create_bep ─────────────────────────────────────────────────────────

  server.tool(
    'create_bep',
    'Creates a new BEP on the platform and loads it into the session. When using a template, return availableRoles and ask the user for their role so it can be assigned to the new BEP.',
    {
      projectData: ProjectSchema,
      templateId:  z.string().optional().describe('Template record ID. Use list_templates to browse available templates.'),
    },
    { readOnlyHint: false, destructiveHint: false },
    async ({ projectData, templateId }) => {
      if (session.bep !== null) {
        return toon({
          error: session.templateId
            ? 'A template is already loaded in session.'
            : 'A BEP is already loaded in session.',
          currentSession: session.platformId
            ? { platformId: session.platformId, project: session.bep.data.project }
            : `template:${session.templateId}`,
          hint: 'Use close_bep to release the current session first, then call create_bep again.',
        })
      }

      try {
        let bep: Bep
        let fromTemplate = false
        let id: string

        if (templateId) {
          const result = await platform.beps.createFromTemplate(templateId, {
            name:        projectData.name,
            description: projectData.description,
          });
          ({ id } = result)
          const bytes = await platform.beps.download(id)
          bep          = await Bep.open(bytes)
          fromTemplate = true
        } else {
          bep = Bep.create(projectData)
          const roleResult = bep.roles.add([{ name: 'BIM Manager' }])
          const roleId     = roleResult.succeeded[0].id
          bep.members.add([{ name: platformName, email: platformAuthor, roleId }])
          await bep.history.commit({ type: 'patch', author: platformAuthor, description: 'BEP initialized' })
          const bytes   = await bep.save()
          ;({ id } = await platform.beps.create(bytes))
        }
        const filePath = await workingCopyPath(id)
        await fs.writeFile(filePath, await bep.save())

        session.bep        = bep
        session.path       = filePath
        session.platformId = id
        await startViewer()
        sessionCallbacks.notifyAvailable()

        const base = { platformId: id, url: `https://app.dotbep.com/bep/${id}`, project: projectData, version: '0.0' }

        if (fromTemplate) {
          return toon({ ...base, availableRoles: bep.roles.list(), hint: 'BEP created from template. Ask the user for their role before adding them as a member with manage_members.' })
        }
        return toon(base)
      } catch (e) {
        const err = e as Error & { response?: { data?: unknown } }
        return toon({ error: err.message, detail: err.response?.data ?? null })
      }
    }
  )

  // ─── Tool: transfer_bep_ownership ────────────────────────────────────────────

  server.tool(
    'transfer_bep_ownership',
    'Explicit request only. Transfers ownership of the active BEP to another platform user. Any uncommitted changes are discarded — commit first if they should be preserved. The session becomes read-only after the transfer.',
    {
      newOwnerUserId: z.string().min(1).describe('Platform user ID of the new owner. The new owner can find their ID in their platform profile.'),
      confirm: z.literal(true).describe('Must be true. Confirms the transfer is intentional.'),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ newOwnerUserId }) => {
      const { platformId, path } = getSession()
      try {
        // Discard local uncommitted changes
        const downloaded = await platform.beps.download(platformId)
        const bep        = await Bep.open(downloaded)
        const bytes      = await bep.save()
        await fs.writeFile(path, bytes)
        session.bep = bep

        // Transfer ownership on the platform
        await platform.beps.transferOwnership(platformId, newOwnerUserId)

        // Lock this session as read-only
        session.readOnly = true
        sessionCallbacks.notifyBrowser()

        return toon({
          transferred: true,
          newOwnerUserId,
          readOnly: true,
          message: 'Ownership transferred. This session is now read-only.',
        })
      } catch (e) {
        return toon({ error: (e as Error).message })
      }
    }
  )

  // ─── Tool: delete_bep ─────────────────────────────────────────────────────────

  server.tool(
    'delete_bep',
    'Explicit request only. Permanently deletes a BEP record and its file from the platform. Only the owner can delete a BEP. If the deleted BEP is the active session, the session is released automatically.',
    {
      id:      z.string().min(1).describe('Platform record ID of the BEP to delete. Use list_beps to find it.'),
      confirm: z.literal(true).describe('Must be true. Confirms the deletion is intentional and irreversible.'),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ id }) => {
      try {
        const record = await platform.beps.get(id)
        if (record.owner !== platformUserId) {
          return toon({ error: 'Only the owner can delete a BEP.' })
        }

        await platform.beps.delete(id)

        // Release session if the deleted BEP was active
        if (session.platformId === id) {
          const filePath = session.path
          sessionCallbacks.notifyClose()
          session.bep        = null
          session.path       = null
          session.platformId = null
          session.readOnly   = false
          if (filePath) await fs.unlink(filePath).catch(() => {})
        }

        return toon({ deleted: id, name: record.name })
      } catch (e) {
        return toon({ error: (e as Error).message })
      }
    }
  )

  // ─── Tool: upload_bep ─────────────────────────────────────────────────────────

  server.tool(
    'upload_bep',
    'Uploads a local .bep file to the platform and creates a new record. Returns the record ID — use open_bep afterwards to load it into the session.',
    {
      filePath: z.string().min(1).describe('Absolute path to the .bep file on the local filesystem.'),
    },
    { readOnlyHint: false, destructiveHint: false },
    async ({ filePath }) => {
      try {
        const buffer = await fs.readFile(filePath)
        const bep    = await Bep.open(buffer)
        const bytes  = await bep.save()
        const { id } = await platform.beps.create(bytes)
        return toon({ id, name: bep.data.project.name })
      } catch (e) {
        return toon({ error: (e as Error).message })
      }
    }
  )

  // ─── Tool: close_bep ──────────────────────────────────────────────────────────

  server.tool(
    'close_bep',
    'Explicit request only. Releases the active BEP session from memory. The local working copy is preserved so uncommitted changes survive across sessions.',
    {},
    { readOnlyHint: false, destructiveHint: true },
    async () => {
      if (session.bep === null) {
        return toon({ message: 'No BEP loaded in session.' })
      }

      const closedId = session.platformId ?? `template:${session.templateId}`

      session.bep        = null
      session.path       = null
      session.platformId = null
      session.templateId = null
      session.readOnly   = false
      sessionCallbacks.notifyClose()

      return toon({ closed: closedId, message: 'Session released. Local working copy preserved. Use list_beps and open_bep to resume.' })
    }
  )
}
