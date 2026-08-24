import { createBepClient } from '@dotbep/sdk'
import type { BepClient } from '@dotbep/sdk'

const url   = process.env.DOTBEP_URL   ?? 'https://app.dotbep.com/api'
const token = process.env.DOTBEP_TOKEN ?? ''

if (!token) {
  process.stderr.write('Error: DOTBEP_TOKEN environment variable is required.\n')
  process.exit(1)
}

export const platform: BepClient = createBepClient({ url, token })

let platformAuthor  = ''
let platformUserId  = ''
let platformName    = ''
let platformIsAdmin = false
try {
  const me = await platform.me()
  if (me) {
    platformAuthor  = me.email
    platformUserId  = me.uid
    platformName    = me.displayName || me.email
    platformIsAdmin = me.admin
  }
} catch {
  // Non-fatal — author/id/name/admin will be empty/false if the token is invalid
}

export { platformAuthor, platformUserId, platformName, platformIsAdmin }
