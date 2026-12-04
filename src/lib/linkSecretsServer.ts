import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

/**
 * Encrypts website passwords for project_links (migration 097). Server-only: the key never reaches the browser
 * and never goes into the database.
 *
 * Key: env LINK_SECRET_KEY, 32 random bytes as base64 (`openssl rand -base64 32`). Changing or losing it makes
 * every stored password unreadable, so set it once per environment and keep it.
 * Format: "v1:" + base64(iv 12 bytes | auth tag 16 bytes | ciphertext). AES-256-GCM, so tampering is detected.
 */

const PREFIX = 'v1:'
export const MAX_LINK_PASSWORD = 500

function key(): Buffer | null {
  const raw = process.env.LINK_SECRET_KEY
  if (!raw) return null
  const k = Buffer.from(raw, 'base64')
  return k.length === 32 ? k : null
}

/** True when passwords can be saved and read in this environment. */
export function linkSecretsReady(): boolean {
  return key() !== null
}

export function encryptLinkPassword(plain: string): string {
  const k = key()
  if (!k) throw new Error('LINK_SECRET_KEY is missing or not 32 bytes')
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', k, iv)
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64')
}

/** Null when the key is missing or the value can't be decrypted (wrong key, damaged value). */
export function decryptLinkPassword(stored: string): string | null {
  const k = key()
  if (!k || !stored.startsWith(PREFIX)) return null
  try {
    const buf = Buffer.from(stored.slice(PREFIX.length), 'base64')
    const decipher = createDecipheriv('aes-256-gcm', k, buf.subarray(0, 12))
    decipher.setAuthTag(buf.subarray(12, 28))
    return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}
