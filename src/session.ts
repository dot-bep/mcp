import { Bep } from '@dotbep/core'
import { platform } from './platform.ts'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { encode } from '@toon-format/toon'

// ─── Working copy paths ───────────────────────────────────────────────────────

const DOTBEP_DIR = path.join(os.homedir(), '.dotbep', 'files')

export async function workingCopyPath(platformId: string): Promise<string> {
  const legacyPath = path.join(DOTBEP_DIR, `${platformId}.bep`)
  const bepDir     = path.join(DOTBEP_DIR, platformId)
  const newPath    = path.join(bepDir, 'project.bep')

  try {
    await fs.access(legacyPath)
    await fs.mkdir(bepDir, { recursive: true })
    await fs.rename(legacyPath, newPath)
  } catch {
    await fs.mkdir(bepDir, { recursive: true })
  }

  return newPath
}

export function bepEnvPath(platformId: string): string {
  return path.join(DOTBEP_DIR, platformId, 'bep.env')
}

// ─── Session ──────────────────────────────────────────────────────────────────

export const session = {
  bep:        null as Bep | null,
  path:       null as string | null,
  platformId: null as string | null,
  templateId: null as string | null,
  readOnly:   false,
}

export const sessionCallbacks = {
  notifyBrowser:   () => {},
  notifyClose:     () => {},
  notifyAvailable: () => {},
}

export function getSession(): { bep: Bep; path: string; platformId: string } {
  if (!session.bep || !session.path || !session.platformId) {
    throw new Error('No BEP open. Use open_bep first.')
  }
  return { bep: session.bep, path: session.path, platformId: session.platformId }
}

/** Writes the current BEP state to the local working copy only. */
export async function saveBep(): Promise<void> {
  if (session.readOnly) throw new Error('This BEP is open in read-only mode. Only the owner can make changes.')
  const { bep, path } = getSession()
  const bytes = await bep.save()
  await fs.writeFile(path, bytes)
  sessionCallbacks.notifyBrowser()
}

/** Pushes the current BEP state to the platform backend. Called only on commit. */
export async function syncToBackend(): Promise<void> {
  const { bep, platformId } = getSession()
  const bytes   = await bep.save()
  await platform.beps.upload(platformId, bytes)
}

// ─── Toon ─────────────────────────────────────────────────────────────────────

function sanitize(value: unknown): unknown {
  if (Array.isArray(value)) return value.length === 0 ? null : value.map(sanitize)
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, sanitize(v)]))
  }
  return value
}

export function toon(data: unknown) {
  return { content: [{ type: 'text' as const, text: encode(sanitize(data)) }] }
}
