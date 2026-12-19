import { describe, expect, it } from 'vitest'
import { createBot } from '../src/bot.js'
import { createBuiltinPlugin, formatDuration } from '../src/builtins.js'
import { FakeClient, flushPromises, makeEvent, makeQuickReplyEvent, silentLogger } from './helpers/fake-client.js'

function setupRegister(plugin = createBuiltinPlugin(), botName = 'Bot Test') {
  const fake = new FakeClient()
  const bot = createBot({
    client: fake.asClient(),
    silent: true,
    cooldownMs: 0,
    logger: silentLogger,
    botName,
    owner: '08123456789'
  })
  bot.register(plugin)
  return { fake, bot }
}

function parseListPayload(content: unknown): {
  body: string
  title: string
  sections: Array<{ title?: string; rows: Array<{ id: string; title: string; description?: string }> }>
} {
  const native = (content as {
    interactiveMessage: {
      body: { text: string }
      nativeFlowMessage: { buttons: Array<{ name: string; buttonParamsJson: string }> }
    }
  }).interactiveMessage
  const button = native.nativeFlowMessage.buttons[0]!
  expect(button.name).toBe('single_select')
  const params = JSON.parse(button.buttonParamsJson) as {
    title: string
    sections: Array<{ title?: string; rows: Array<{ id: string; title: string; description?: string }> }>
  }
  return { body: native.body.text, title: params.title, sections: params.sections }
}

describe('formatDuration', () => {
  it('memformat hari, jam, menit, detik', () => {
    expect(formatDuration(-5)).toBe('0d')
    expect(formatDuration(0)).toBe('0d')
    expect(formatDuration(59_000)).toBe('59d')
    expect(formatDuration(60_000)).toBe('1m')
    expect(formatDuration(61_000)).toBe('1m')
    expect(formatDuration(3_600_000)).toBe('1j')
    expect(formatDuration(3_660_000)).toBe('1j 1m')
    expect(formatDuration(90_061_000)).toBe('1h 1j 1m')
  })
})

describe('plugin bawaan', () => {
  it('mendaftarkan perintah ping, menu (alias help/bantuan), dan owner', () => {
    const plugin = createBuiltinPlugin()
    expect(plugin.name).toBe('core')
    expect(plugin.commands!.map((command) => command.name)).toEqual(['ping', 'menu', 'owner'])
    expect(plugin.commands![1]!.aliases).toEqual(['help', 'bantuan'])
    expect(plugin.commands!.every((command) => command.category === 'core')).toBe(true)
  })

  it('.ping membalas Pong dengan uptime', async () => {
    const { fake } = setupRegister()
    fake.emit('message', makeEvent('.ping'))
    await flushPromises()
    expect(fake.sent).toHaveLength(1)
    expect(fake.sent[0]!.content).toMatch(/^Pong! 🏓/)
    expect(fake.sent[0]!.content).toContain('Latensi:')
    expect(fake.sent[0]!.content).toContain('Uptime:')
  })

  it('.menu mengirim tombol daftar berisi perintah yang terlihat', async () => {
    const { fake, bot } = setupRegister(createBuiltinPlugin(), 'Bot Keren')
    bot.addCommand({ name: 'rahasia', hidden: true, handler: () => undefined })
    bot.register({
      name: 'extra',
      commands: [{ name: 'tanpadeskripsi', handler: () => undefined }]
    })

    fake.emit('message', makeEvent('.menu'))
    await flushPromises()
    expect(fake.sent).toHaveLength(1)
    const payload = parseListPayload(fake.sent[0]!.content)
    expect(payload.body).toContain('*Bot Keren*')
    expect(payload.body).toContain('Prefix: .')
    expect(payload.title).toBe('Lihat Menu')

    const rows = payload.sections.flatMap((section) => section.rows)
    const core = payload.sections.find((section) => section.title === 'Core')
    expect(core).toBeDefined()
    expect(core!.rows.map((row) => row.id)).toEqual(['.ping', '.menu', '.owner'])
    expect(core!.rows[0]!.description).toBe('Cek apakah bot merespons')
    expect(rows.some((row) => row.id === '.rahasia')).toBe(false)

    const extra = payload.sections.find((section) => section.title === 'Extra')
    expect(extra!.rows).toEqual([
      { id: '.tanpadeskripsi', title: '.tanpadeskripsi', description: 'Tanpa deskripsi' }
    ])
  })

  it('tombol pada menu dapat ditekan dan menjalankan perintahnya', async () => {
    const { fake } = setupRegister()
    fake.emit('message', makeEvent('.menu'))
    await flushPromises()
    const payload = parseListPayload(fake.sent[0]!.content)
    const pingRow = payload.sections
      .flatMap((section) => section.rows)
      .find((row) => row.id === '.ping')
    expect(pingRow).toBeDefined()

    fake.emit('message', makeQuickReplyEvent(pingRow!.id, pingRow!.title))
    await flushPromises()
    expect(fake.sent.at(-1)!.content).toMatch(/^Pong! 🏓/)
  })

  it('alias .help dan .bantuan memanggil menu yang sama', async () => {
    const { fake } = setupRegister()
    fake.emit('message', makeEvent('.help'))
    fake.emit('message', makeEvent('.bantuan'))
    await flushPromises()
    expect(fake.sent).toHaveLength(2)
    for (const item of fake.sent) {
      expect(parseListPayload(item.content).title).toBe('Lihat Menu')
    }
  })

  it('mode menu teks saat menuWithButtons: false', async () => {
    const { fake } = setupRegister(createBuiltinPlugin({ menuWithButtons: false }))
    fake.emit('message', makeEvent('.menu'))
    await flushPromises()
    const text = String(fake.sent[0]!.content)
    expect(text).toContain('*Bot Test*')
    expect(text).toContain('.ping — Cek apakah bot merespons')
    expect(text).toContain('.menu (help, bantuan) — Tampilkan daftar perintah bot')
    expect(text).toContain('.owner — Tampilkan kontak owner bot')
  })

  it('.owner menampilkan tautan wa.me atau pesan belum diatur', async () => {
    const withOwner = setupRegister()
    withOwner.fake.emit('message', makeEvent('.owner'))
    await flushPromises()
    expect(withOwner.fake.sent[0]!.content).toBe('Owner bot:\nwa.me/628123456789')

    const fake = new FakeClient()
    const bot = createBot({ client: fake.asClient(), silent: true, logger: silentLogger })
    bot.register(createBuiltinPlugin())
    fake.emit('message', makeEvent('.owner'))
    await flushPromises()
    expect(fake.sent[0]!.content).toBe('Owner bot belum diatur di konfigurasi.')
  })
})
