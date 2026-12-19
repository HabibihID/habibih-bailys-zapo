import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Proto } from 'zapo-js'
import { createBot } from '../src/bot.js'
import type { BotOptions } from '../src/types.js'
import { FakeClient, silentLogger } from './helpers/fake-client.js'

const { generateQr } = vi.hoisted(() => ({ generateQr: vi.fn() }))

vi.mock('qrcode-terminal', () => ({
  generate: generateQr,
  default: { generate: generateQr }
}))

function setup(options: BotOptions = {}) {
  const fake = new FakeClient()
  const bot = createBot({
    client: fake.asClient(),
    silent: true,
    cooldownMs: 0,
    logger: silentLogger,
    ...options
  })
  return { fake, bot }
}

function closeEvent(reason: string, overrides: Record<string, unknown> = {}) {
  return {
    status: 'close',
    reason,
    code: 500,
    isLogout: false,
    ...overrides
  } as never
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  generateQr.mockClear()
})

describe('QR & pairing code', () => {
  it('meneruskan event QR dan merender QR saat tidak memakai pairing code', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const { fake, bot } = setup({ silent: false })
    const events: Array<{ qr: string; ttlMs: number }> = []
    bot.on('qr', (info) => events.push(info))

    fake.emit('auth_qr', { qr: 'QR-DATA', ttlMs: 45_000 })
    expect(events).toEqual([{ qr: 'QR-DATA', ttlMs: 45_000 }])
    expect(generateQr).toHaveBeenCalledWith('QR-DATA', { small: true })
    expect(log.mock.calls.map((call) => String(call[0])).join('\n')).toContain('Scan QR')
    expect(log.mock.calls.map((call) => String(call[0])).join('\n')).toContain('45 detik')
  })

  it('mode silent tidak mencetak QR maupun kode pairing ke terminal', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const { fake, bot } = setup({
      silent: true,
      pairing: { phoneNumber: '08123456789' }
    })
    const codes: string[] = []
    bot.on('pairing_code', ({ code }) => codes.push(code))

    fake.emit('auth_qr', { qr: 'QR-DATA', ttlMs: 45_000 })
    fake.emit('auth_pairing_required', { forceManual: false })
    await new Promise((resolve) => setImmediate(resolve))
    expect(codes).toEqual(['ABCD1234'])
    expect(log).not.toHaveBeenCalled()
    expect(generateQr).not.toHaveBeenCalled()
  })

  it('memakai pairing code saat phoneNumber diisi, termasuk dedupe & reset setelah paired', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const { fake, bot } = setup({
      silent: false,
      pairing: { phoneNumber: '0812-3456-789' }
    })
    const codes: string[] = []
    const paired: unknown[] = []
    const qrEvents: unknown[] = []
    const hookPaired: unknown[] = []
    bot.on('pairing_code', ({ code }) => codes.push(code))
    bot.on('paired', (info) => paired.push(info))
    bot.on('qr', (info) => qrEvents.push(info))
    bot.register({
      name: 'listen',
      hooks: {
        onPaired: (info) => {
          hookPaired.push(info)
        }
      }
    })

    // QR tetap diumumkan lewat event, tapi tidak dirender karena mode pairing code
    fake.emit('auth_qr', { qr: 'QR-DATA', ttlMs: 30_000 })
    expect(qrEvents).toHaveLength(1)
    expect(generateQr).not.toHaveBeenCalled()

    fake.emit('auth_pairing_required', { forceManual: false })
    await new Promise((resolve) => setImmediate(resolve))
    expect(fake.requestPairingCode).toHaveBeenCalledTimes(1)
    expect(fake.requestPairingCode).toHaveBeenCalledWith('628123456789')
    expect(codes).toEqual(['ABCD1234'])

    const printed = log.mock.calls.map((call) => String(call[0])).join('\n')
    expect(printed).toContain('ABCD-1234')
    expect(printed).toContain('Kode pairing')

    // permintaan ulang non-manual diabaikan selama sudah diminta
    fake.emit('auth_pairing_required', { forceManual: false })
    await new Promise((resolve) => setImmediate(resolve))
    expect(fake.requestPairingCode).toHaveBeenCalledTimes(1)

    // event auth_pairing_code dengan kode sama dalam 3 detik di-dedupe
    fake.emit('auth_pairing_code', { code: 'ABCD1234' })
    expect(codes).toEqual(['ABCD1234'])

    // kode berbeda tetap diteruskan
    fake.emit('auth_pairing_code', { code: 'WXYZ9876' })
    expect(codes).toEqual(['ABCD1234', 'WXYZ9876'])

    const credentials = { meJid: '628999@s.whatsapp.net' } as Proto.IMessage
    fake.emit('auth_paired', { credentials } as never)
    await new Promise((resolve) => setImmediate(resolve))
    expect(paired).toEqual([{ credentials }])
    expect(hookPaired).toEqual([{ credentials }])

    // setelah paired, permintaan pairing baru diizinkan lagi (mis. re-pair)
    fake.requestPairingCode.mockResolvedValueOnce('NEWC0DE1')
    fake.emit('auth_pairing_required', { forceManual: true })
    await new Promise((resolve) => setImmediate(resolve))
    expect(fake.requestPairingCode).toHaveBeenCalledTimes(2)
    expect(codes).toEqual(['ABCD1234', 'WXYZ9876', 'NEWC0DE1'])
  })

  it('kegagalan requestPairingCode dilaporkan sebagai error phase pairing dan bisa dicoba lagi', async () => {
    const { fake, bot } = setup({ pairing: { phoneNumber: '628123456789' } })
    const errors: string[] = []
    bot.on('error', (error, info) => errors.push(`${info.phase}:${(error as Error).message}`))
    fake.requestPairingCode.mockRejectedValueOnce(new Error('pairing ditolak'))

    fake.emit('auth_pairing_required', { forceManual: false })
    await new Promise((resolve) => setImmediate(resolve))
    expect(errors).toEqual(['pairing:pairing ditolak'])

    fake.emit('auth_pairing_required', { forceManual: false })
    await new Promise((resolve) => setImmediate(resolve))
    expect(fake.requestPairingCode).toHaveBeenCalledTimes(2)
  })

  it('forceManual memaksa requestPairingCode ulang meski sudah pernah diminta', async () => {
    const { fake, bot } = setup({ pairing: { phoneNumber: '628123456789' } })
    fake.emit('auth_pairing_required', { forceManual: false })
    await new Promise((resolve) => setImmediate(resolve))
    fake.emit('auth_pairing_required', { forceManual: true })
    await new Promise((resolve) => setImmediate(resolve))
    expect(fake.requestPairingCode).toHaveBeenCalledTimes(2)
  })
})

describe('reconnect otomatis', () => {
  it('reconnect dengan backoff eksponensial dan reset saat koneksi open', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { fake, bot } = setup({
      reconnectBaseDelayMs: 100,
      reconnectMaxDelayMs: 250,
      maxReconnectAttempts: 10
    })
    const events: Array<{ attempt: number; delayMs: number }> = []
    bot.on('reconnect', (info) => events.push(info))

    fake.emit('connection', closeEvent('stream_error_force_login'))
    expect(events).toEqual([{ attempt: 1, delayMs: 100 }])
    expect(fake.connectCalls).toBe(0)

    // close kedua saat timer masih menunggu tidak menjadwalkan ulang
    fake.emit('connection', closeEvent('stream_error_force_login'))
    expect(events).toHaveLength(1)

    await vi.advanceTimersByTimeAsync(99)
    expect(fake.connectCalls).toBe(0)
    await vi.advanceTimersByTimeAsync(1)
    expect(fake.connectCalls).toBe(1)

    fake.emit('connection', closeEvent('stream_error_ack'))
    expect(events[1]).toEqual({ attempt: 2, delayMs: 200 })
    await vi.advanceTimersByTimeAsync(200)
    expect(fake.connectCalls).toBe(2)

    fake.emit('connection', closeEvent('comms_stopped'))
    expect(events[2]).toEqual({ attempt: 3, delayMs: 250 })
    await vi.advanceTimersByTimeAsync(250)
    expect(fake.connectCalls).toBe(3)

    // koneksi sehat mereset backoff
    fake.emit('connection', { status: 'open', isNewLogin: false } as never)
    fake.emit('connection', closeEvent('failure_service_unavailable'))
    expect(events[3]).toEqual({ attempt: 1, delayMs: 100 })
  })

  it('menjadwalkan ulang bila connect() gagal dan berhenti setelah maxReconnectAttempts', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { fake, bot } = setup({
      reconnectBaseDelayMs: 100,
      reconnectMaxDelayMs: 250,
      maxReconnectAttempts: 3
    })
    fake.connectBehavior = async () => {
      throw new Error('jaringan putus')
    }
    const events: Array<{ attempt: number; delayMs: number }> = []
    const errors: string[] = []
    bot.on('reconnect', (info) => events.push(info))
    bot.on('error', (error, info) => errors.push(`${info.phase}:${(error as Error).message}`))

    fake.emit('connection', closeEvent('stream_error_other'))
    await vi.advanceTimersByTimeAsync(100)
    expect(fake.connectCalls).toBe(1)
    expect(errors).toEqual(['reconnect:jaringan putus'])
    expect(events.at(-1)).toEqual({ attempt: 2, delayMs: 200 })

    await vi.advanceTimersByTimeAsync(200)
    expect(fake.connectCalls).toBe(2)
    expect(events.at(-1)).toEqual({ attempt: 3, delayMs: 250 })

    await vi.advanceTimersByTimeAsync(250)
    expect(fake.connectCalls).toBe(3)
    expect(events).toHaveLength(3)
    expect(errors.at(-1)).toBe('reconnect:Reconnect gagal setelah 3 percobaan')

    await vi.advanceTimersByTimeAsync(10_000)
    expect(fake.connectCalls).toBe(3)
  })

  it('tidak reconnect saat isLogout atau alasan fatal', async () => {
    const fatalReasons = [
      'stream_error_replaced',
      'stream_error_device_removed',
      'stream_error_force_logout',
      'failure_not_authorized',
      'failure_banned',
      'failure_locked',
      'failure_client_too_old',
      'failure_bad_user_agent',
      'primary_identity_key_change',
      'client_disconnected'
    ]
    for (const reason of fatalReasons) {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      const { fake, bot } = setup({ reconnectBaseDelayMs: 10 })
      const events: unknown[] = []
      const errors: string[] = []
      bot.on('reconnect', (info) => events.push(info))
      bot.on('error', (error, info) => errors.push(`${info.phase}:${(error as Error).message}`))
      fake.emit('connection', closeEvent(reason))
      await vi.advanceTimersByTimeAsync(1_000)
      expect(fake.connectCalls, reason).toBe(0)
      expect(events, reason).toEqual([])
      expect(errors[0], reason).toContain(`Koneksi ditutup: ${reason}`)
      expect(errors[0], reason).toContain('connection:')
      vi.useRealTimers()
    }

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { fake, bot } = setup({ reconnectBaseDelayMs: 10 })
    const logoutEvents: unknown[] = []
    bot.on('reconnect', (info) => logoutEvents.push(info))
    fake.emit('connection', closeEvent('stream_error_force_logout', { isLogout: true, code: 516 }))
    await vi.advanceTimersByTimeAsync(1_000)
    expect(fake.connectCalls).toBe(0)
    expect(logoutEvents).toEqual([])
  })

  it('autoReconnect: false mematikan reconnect', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { fake, bot } = setup({ autoReconnect: false, reconnectBaseDelayMs: 10 })
    const events: unknown[] = []
    bot.on('reconnect', (info) => events.push(info))
    fake.emit('connection', closeEvent('stream_error_other'))
    await vi.advanceTimersByTimeAsync(1_000)
    expect(fake.connectCalls).toBe(0)
    expect(events).toEqual([])
  })

  it('stop() membatalkan timer reconnect, memutus koneksi, dan menandai stopped', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { fake, bot } = setup({ reconnectBaseDelayMs: 100 })
    const events: unknown[] = []
    bot.on('reconnect', (info) => events.push(info))
    let stopped = 0
    bot.on('stopped', () => {
      stopped += 1
    })

    fake.emit('connection', closeEvent('stream_error_other'))
    await vi.advanceTimersByTimeAsync(50)
    await bot.stop()
    expect(fake.disconnectCalls).toBe(1)
    expect(stopped).toBe(1)
    await vi.advanceTimersByTimeAsync(1_000)
    expect(fake.connectCalls).toBe(0)

    // setelah stop, event close berikutnya tidak memicu reconnect
    fake.emit('connection', closeEvent('stream_error_other'))
    await vi.advanceTimersByTimeAsync(1_000)
    expect(events).toHaveLength(1)
    expect(fake.connectCalls).toBe(0)
  })

  it('disconnect() adalah alias stop() dan logout() melakukan unlink permanen', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { fake, bot } = setup({ reconnectBaseDelayMs: 100 })
    await bot.disconnect()
    expect(fake.disconnectCalls).toBe(1)

    fake.emit('connection', closeEvent('stream_error_other'))
    await vi.advanceTimersByTimeAsync(50)
    await bot.logout()
    expect(fake.logoutCalls).toBe(1)
    await vi.advanceTimersByTimeAsync(1_000)
    expect(fake.connectCalls).toBe(0)
  })

  it('connect() menampilkan banner kecuali silent atau banner: false', async () => {
    const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
    const plain = setup({ silent: false })
    await plain.bot.connect()
    expect(write.mock.calls.map((call) => String(call[0])).join('')).toContain('HABIBIH BAILYS ZAPO')

    write.mockClear()
    const disabled = setup({ silent: false, banner: false })
    await disabled.bot.connect()
    expect(write.mock.calls.map((call) => String(call[0])).join('')).not.toContain(
      'HABIBIH BAILYS ZAPO'
    )

    write.mockClear()
    const silent = setup({ silent: true })
    await silent.bot.connect()
    expect(write.mock.calls.map((call) => String(call[0])).join('')).not.toContain(
      'HABIBIH BAILYS ZAPO'
    )
  })

  it('connect() meneruskan error dan bisa dipanggil lagi setelah stop()', async () => {
    const { fake, bot } = setup()
    const errors: string[] = []
    bot.on('error', (error, info) => errors.push(`${info.phase}:${(error as Error).message}`))
    fake.connectBehavior = async () => {
      throw new Error('tidak bisa konek')
    }
    await expect(bot.connect()).rejects.toThrow('tidak bisa konek')
    expect(errors).toEqual(['connect:tidak bisa konek'])

    fake.connectBehavior = undefined
    await bot.stop()
    await bot.connect()
    expect(fake.connectCalls).toBe(2)
  })

  it('stop() tidak melempar bila disconnect gagal', async () => {
    const { fake, bot } = setup()
    fake.disconnect = async () => {
      throw new Error('sudah tertutup')
    }
    await expect(bot.stop()).resolves.toBeUndefined()
  })
})
