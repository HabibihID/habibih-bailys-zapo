import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { createSqliteStore } from '@zapo-js/store-sqlite'
import { createStore, type WaStore } from 'zapo-js'

export const DEFAULT_AUTH_PATH = '.auth/state.sqlite'

/**
 * Buat store SQLite default untuk sesi Zapo.
 * Semua state penting (auth, signal, session, app-state, privacy token)
 * disimpan persisten; arsip pesan/kontak dimatikan agar ringan.
 */
export function createDefaultStore(authPath: string = DEFAULT_AUTH_PATH): WaStore {
  const absolutePath = resolve(authPath)
  mkdirSync(dirname(absolutePath), { recursive: true })
  const sqlite = createSqliteStore({ path: absolutePath, driver: 'auto' })
  return createStore({
    backends: { sqlite },
    providers: {
      auth: 'sqlite',
      signal: 'sqlite',
      preKey: 'sqlite',
      session: 'sqlite',
      identity: 'sqlite',
      senderKey: 'sqlite',
      appState: 'sqlite',
      privacyToken: 'sqlite',
      messages: 'none',
      threads: 'none',
      contacts: 'none'
    }
  })
}
