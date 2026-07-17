import { Bep, Runtime } from '@dotbep/core'
import type { BepRuntimeMeta } from '@dotbep/sdk'
import { platform } from './platform.ts'
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { encode } from '@toon-format/toon'

interface RuntimeMeta { updatedAt: string; bepVersion: string | null }

const _require = createRequire(import.meta.url)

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

async function readBepEnv(platformId: string): Promise<Record<string, string>> {
  const env: Record<string, string> = {}
  try {
    const content = await fs.readFile(bepEnvPath(platformId), 'utf-8')
    for (const line of content.split('\n')) {
      if (!line.startsWith('#') && line.includes('=')) {
        const eq  = line.indexOf('=')
        const key = line.slice(0, eq).trim()
        const val = line.slice(eq + 1).trim()
        if (key && val) env[key] = val
      }
    }
  } catch { /* no bep.env — continue without env vars */ }
  return env
}

export async function ensureEngine(): Promise<void> {
  const { bep, platformId } = getSession()
  const runtimeUpdatedAt = session.runtime?.updatedAt ?? null

  if (!runtimeUpdatedAt) throw new Error('No runtime deployed for this BEP.')

  const env = await readBepEnv(platformId)

  if (session.engineReady) {
    bep.engine.runtime.env = env
    return
  }

  // ── Ensure runtime file is cached and up to date ──────────────────────────
  const runtimeDir  = path.join(DOTBEP_DIR, platformId, 'runtime')
  const runtimePath = path.join(runtimeDir, 'index.cjs')
  const metaPath    = path.join(runtimeDir, 'meta.json')

  await fs.mkdir(runtimeDir, { recursive: true })

  let cacheHit = false
  try {
    const meta = JSON.parse(await fs.readFile(metaPath, 'utf-8')) as RuntimeMeta
    cacheHit = meta.updatedAt === runtimeUpdatedAt
  } catch { /* no cache or corrupted meta */ }

  if (!cacheHit) {
    const bytes = await platform.beps.downloadRuntime(platformId)
    await fs.writeFile(runtimePath, Buffer.from(bytes))
    const meta: RuntimeMeta = { updatedAt: runtimeUpdatedAt, bepVersion: session.runtime?.bepVersion ?? null }
    await fs.writeFile(metaPath, JSON.stringify(meta), 'utf-8')
  }

  // ── Instantiate runtime and init engine ───────────────────────────────────
  const mod          = _require(runtimePath)
  const RuntimeClass = (mod.default ?? mod) as typeof Runtime
  const runtime      = new RuntimeClass({ env })

  bep.engine.init({ runtime })
  session.engineReady = true
}

// ─── Session ──────────────────────────────────────────────────────────────────

export const session = {
  bep:         null as Bep | null,
  path:        null as string | null,
  platformId:  null as string | null,
  templateId:  null as string | null,
  readOnly:    false,
  runtime:     null as BepRuntimeMeta | null,
  engineReady: false,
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
