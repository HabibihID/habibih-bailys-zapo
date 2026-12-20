// ============================================================================
//  lib/store.js — Store sesi SQLite pakai driver bawaan Node
// ----------------------------------------------------------------------------
//  Driver dipaksa 'node' (modul node:sqlite, bawaan Node 22.13+), BUKAN
//  'auto' dan BUKAN better-sqlite3. Alasannya: di panel Pterodactyl
//  better-sqlite3 (native) sering gagal install/kompilasi, lalu bot error
//  saat start: optional dependency "better-sqlite3" is not installed.
//  Dengan driver 'node' tidak ada native addon yang perlu diinstall.
// ============================================================================

import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { createSqliteStore } from '@zapo-js/store-sqlite'
import { createStore } from 'zapo-js'

/** Versi Node minimum: node:sqlite tanpa flag eksperimental. */
export const MIN_NODE_VERSION = '22.13.0'

function parseVersion(version) {
  return String(version)
    .replace(/^v/, '')
    .split('.')
    .map((part) => Number.parseInt(part, 10) || 0)
}

/** true kalau Node yang menjalankan bot sudah 22.13.0 atau lebih baru. */
export function nodeVersionOk(version = process.versions.node) {
  const [major = 0, minor = 0, patch = 0] = parseVersion(version)
  const [minMajor, minMinor, minPatch] = parseVersion(MIN_NODE_VERSION)
  if (major !== minMajor) return major > minMajor
  if (minor !== minMinor) return minor > minMinor
  return patch >= minPatch
}

/**
 * Buat store sesi persis seperti store default habibih-bailys-zapo,
 * bedanya driver SQLite dipaksa 'node' (bawaan Node 22.13+).
 */
export function createNodeStore(authPath = './sessions/state.sqlite') {
  const absolutePath = resolve(authPath)
  mkdirSync(dirname(absolutePath), { recursive: true })

  const sqlite = createSqliteStore({ path: absolutePath, driver: 'node' })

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
