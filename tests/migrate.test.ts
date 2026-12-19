import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bufferJsonReplacer } from 'wa-store-migrate'
import { createDefaultStore } from '../src/store.js'
import {
  isBaileysAuthDir,
  migrateBaileysSession,
  readBaileysMultiFile
} from '../src/migrate.js'

const tempDirs: string[] = []

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp('/tmp/opencode/migrate-test-')
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  while (tempDirs.length) {
    await rm(tempDirs.pop()!, { recursive: true, force: true })
  }
})

const bytes = (n: number, fill: number): Uint8Array => new Uint8Array(n).fill(fill)
const keyPair = (fill: number) => ({ public: bytes(32, fill), private: bytes(32, fill + 1) })

function makeBaileysCreds() {
  return {
    noiseKey: keyPair(1),
    pairingEphemeralKeyPair: keyPair(2),
    signedIdentityKey: keyPair(3),
    signedPreKey: { keyPair: keyPair(4), signature: bytes(64, 5), keyId: 1 },
    registrationId: 12345,
    advSecretKey: Buffer.alloc(32, 7).toString('base64'),
    me: { id: '628123456789:2@s.whatsapp.net', name: 'Bot' },
    account: {
      details: bytes(16, 9),
      accountSignatureKey: bytes(32, 10),
      accountSignature: bytes(64, 11),
      deviceSignature: bytes(64, 12)
    },
    firstUnuploadedPreKeyId: 1,
    nextPreKeyId: 2,
    registered: true,
    platform: 'android'
  }
}

function makeBaileysSnapshot() {
  return {
    creds: makeBaileysCreds(),
    keys: {
      'pre-key': { '1': keyPair(6) },
      'app-state-sync-key': {
        AAAA: {
          keyData: bytes(64, 16),
          fingerprint: { rawId: 1, currentIndex: 2, deviceIndexes: [0, 2] },
          timestamp: 1_700_000_000_000
        }
      },
      tctoken: {
        '628222222222@s.whatsapp.net': { token: bytes(20, 17), timestamp: 1_700_000_000 }
      },
      'device-list': { '628222222222': ['628222222222:0', '628222222222:2'] }
    }
  }
}

describe('migrasi sesi Baileys → Zapo', () => {
  it('membaca folder multi-file Baileys menjadi snapshot', async () => {
    const dir = await makeTempDir()
    const creds = makeBaileysCreds()
    await writeFile(join(dir, 'creds.json'), JSON.stringify(creds, bufferJsonReplacer))
    await writeFile(join(dir, 'pre-key-1.json'), JSON.stringify(keyPair(6), bufferJsonReplacer))
    await writeFile(
      join(dir, 'app-state-sync-key-AAAA.json'),
      JSON.stringify(makeBaileysSnapshot().keys['app-state-sync-key'].AAAA, bufferJsonReplacer)
    )
    // file yang tidak relevan diabaikan
    await writeFile(join(dir, 'catatan.txt'), 'bukan json')
    await writeFile(join(dir, 'acak.json'), '{}')

    const snapshot = readBaileysMultiFile(dir)
    expect((snapshot.creds as unknown as { registrationId: number }).registrationId).toBe(12345)
    expect(Object.keys(snapshot.keys).sort()).toEqual(['app-state-sync-key', 'pre-key'])
    expect(Object.keys(snapshot.keys['pre-key']!)).toEqual(['1'])
    const restoredKey = snapshot.keys['pre-key']!['1'] as unknown as {
      public: Uint8Array
      private: Uint8Array
    }
    expect(restoredKey.public).toEqual(bytes(32, 6))
    expect(restoredKey.private).toEqual(bytes(32, 7))
  })

  it('memigrasikan snapshot ke store SQLite pada sessionId tertentu', async () => {
    const dir = await makeTempDir()
    const snapshot = makeBaileysSnapshot() as never

    const store = createDefaultStore(join(dir, 'state.sqlite'))
    const result = await migrateBaileysSession({
      from: snapshot,
      store,
      sessionId: '  kerja  '
    })
    expect(result.store).toBe(store)
    expect(result.sessionId).toBe('kerja')
    expect(result.counts.preKeys).toBe(1)
    expect(result.counts.appStateKeys).toBe(1)
    expect(result.counts.privacyTokens).toBe(1)
    expect(result.counts.identities).toBe(0)
    expect(result.counts.sessions).toBe(0)
    expect(result.counts.senderKeys).toBe(0)
    expect(result.losses.some((loss) => loss.domain === 'privacyTokens')).toBe(true)

    const saved = await store.session('kerja').auth.load()
    expect(saved).not.toBeNull()
    expect(saved?.meJid).toContain('628123456789')
    expect(await store.session('kerja').preKey.getPreKeyById(1)).not.toBeNull()
    expect(await store.session('kerja').appState.getActiveSyncKey()).not.toBeNull()
    // session lain di store yang sama tidak tersentuh
    expect(await store.session('default').auth.load()).toBeNull()
  })

  it('memigrasikan langsung dari folder Baileys ke authPath baru (session default)', async () => {
    const dir = await makeTempDir()
    const baileysDir = join(dir, 'baileys')
    await mkdir(baileysDir)
    const snapshot = makeBaileysSnapshot()
    await writeFile(join(baileysDir, 'creds.json'), JSON.stringify(snapshot.creds, bufferJsonReplacer))
    await writeFile(
      join(baileysDir, 'pre-key-1.json'),
      JSON.stringify(snapshot.keys['pre-key']['1'], bufferJsonReplacer)
    )

    const authPath = join(dir, 'nested', 'zapo.sqlite')
    const result = await migrateBaileysSession({ from: baileysDir, authPath })
    expect(result.sessionId).toBe('default')
    expect(result.counts.preKeys).toBe(1)
    const saved = await result.store.session('default').auth.load()
    expect(saved?.meJid).toContain('628123456789')
  })

  it('isBaileysAuthDir mendeteksi folder auth Baileys', async () => {
    const dir = await makeTempDir()
    expect(isBaileysAuthDir(dir)).toBe(false)
    expect(isBaileysAuthDir(join(dir, 'tidak-ada'))).toBe(false)
    await writeFile(join(dir, 'creds.json'), '{}')
    expect(isBaileysAuthDir(dir)).toBe(true)
  })
})
