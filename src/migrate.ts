import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { bufferJsonReviver, migrate, type LossReportEntry } from 'wa-store-migrate'
import type { BaileysAuthSnapshot } from 'wa-store-migrate/baileys'
import type { ZapoStoreSnapshot } from 'wa-store-migrate/zapo'
import type { WaStore } from 'zapo-js'
import { createDefaultStore } from './store.js'

/**
 * Baca folder auth Baileys (`useMultiFileAuthState`) menjadi `BaileysAuthSnapshot`.
 * Format nama file: `<kategori>-<id>.json` (mis. `pre-key-1.json`, `session-628xx.0.json`).
 */
export function readBaileysMultiFile(dir: string): BaileysAuthSnapshot {
  const absolute = resolve(dir)
  const credsPath = join(absolute, 'creds.json')
  const creds = JSON.parse(readFileSync(credsPath, 'utf-8'), bufferJsonReviver) as unknown
  const keys: Record<string, Record<string, unknown>> = {}

  for (const file of readdirSync(absolute)) {
    if (file === 'creds.json') continue
    if (!file.endsWith('.json')) continue
    const match = /^([a-z-]+)-(.+)\.json$/i.exec(file)
    if (!match) continue
    const category = match[1]!
    const id = match[2]!.replace(/__/g, '/').replace(/-/g, ':')
    const parsed = JSON.parse(readFileSync(join(absolute, file), 'utf-8'), bufferJsonReviver) as unknown
    ;(keys[category] ??= {})[id] = parsed
  }

  return { creds, keys } as unknown as BaileysAuthSnapshot
}

export interface MigrateBaileysOptions {
  /** Folder auth Baileys (berisi `creds.json`), atau snapshot yang sudah dibaca. */
  readonly from: string | BaileysAuthSnapshot
  /** Store Zapo tujuan. Bila kosong, dibuat store SQLite di `authPath`. */
  readonly store?: WaStore
  /** Path SQLite tujuan bila `store` tidak diisi. Default: `.auth/state.sqlite`. */
  readonly authPath?: string
  /** Session ID di store Zapo. Default: `'default'`. */
  readonly sessionId?: string
}

export interface MigrateBaileysResult {
  readonly store: WaStore
  readonly sessionId: string
  readonly losses: readonly LossReportEntry[]
  readonly counts: {
    readonly preKeys: number
    readonly identities: number
    readonly sessions: number
    readonly senderKeys: number
    readonly appStateKeys: number
    readonly privacyTokens: number
  }
}

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

/**
 * Migrasi sesi Baileys ke store Zapo tanpa perlu scan QR ulang.
 * Kredensial, pre-key, session Signal, sender-key, app-state, dan privacy token
 * ikut dipindahkan; `losses` melaporkan data yang tidak bisa dipetakan (biasanya
 * hanya warning yang sembuh sendiri).
 */
export async function migrateBaileysSession(
  options: MigrateBaileysOptions
): Promise<MigrateBaileysResult> {
  const snapshot =
    typeof options.from === 'string' ? readBaileysMultiFile(options.from) : options.from
  const store = options.store ?? createDefaultStore(options.authPath)
  const sessionId = options.sessionId?.trim() || 'default'

  const { data, losses } = migrate({ from: 'baileys', to: 'zapo', data: snapshot })
  const target = data as unknown as ZapoStoreSnapshot
  const session = store.session(sessionId)

  await session.auth.save(target.credentials as never)

  for (const preKey of target.preKeys ?? []) {
    await session.preKey.putPreKey(preKey as never)
  }
  if (target.identities?.length) {
    await session.identity.setRemoteIdentities(
      target.identities.map((entry) => ({
        address: entry.address as never,
        identityKey: entry.identityKey as never
      }))
    )
  }
  if (target.sessions?.length) {
    await session.session.setSessionsBatch(
      target.sessions.map((entry) => ({
        address: entry.address as never,
        session: entry.record as never
      }))
    )
  }
  for (const senderKey of target.senderKeys ?? []) {
    await session.senderKey.upsertSenderKey(senderKey.record as never)
  }
  const appStateKeys = target.appState?.keys ?? []
  if (appStateKeys.length) {
    await session.appState.upsertSyncKeys(appStateKeys as never)
  }
  if (target.privacyTokens?.length) {
    await session.privacyToken.upsertBatch(target.privacyTokens as never)
  }

  return {
    store,
    sessionId,
    losses,
    counts: {
      preKeys: target.preKeys?.length ?? 0,
      identities: target.identities?.length ?? 0,
      sessions: target.sessions?.length ?? 0,
      senderKeys: target.senderKeys?.length ?? 0,
      appStateKeys: appStateKeys.length,
      privacyTokens: target.privacyTokens?.length ?? 0
    }
  }
}

/** Cek apakah sebuah folder tampak seperti folder auth Baileys. */
export function isBaileysAuthDir(dir: string): boolean {
  const absolute = resolve(dir)
  return isDirectory(absolute) && fileExists(join(absolute, 'creds.json'))
}

function fileExists(path: string): boolean {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}
