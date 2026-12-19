import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Logger, Proto } from 'zapo-js'
import { createBot, type ZapoBot } from '../src/bot.js'
import { createBuiltinPlugin } from '../src/builtins.js'
import { createDefaultStore } from '../src/store.js'
import { DEFAULT_FOLLOW_CHANNELS } from '../src/util.js'
import type { BotContext, BotOptions, CommandHandler, PluginDefinition } from '../src/types.js'
import {
  FakeClient,
  flushPromises,
  makeEvent,
  makeGroupMetadata,
  makeLegacyButtonEvent,
  makeListReplyEvent,
  makeQuickReplyEvent,
  makeRawEvent,
  silentLogger
} from './helpers/fake-client.js'

const GROUP = '120363000000000001@g.us'
const OWNER = '628111111111'
const USER = '628222222222'
const OTHER = '628333333333'
const BOT_SELF = '628999999999'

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

const noop = (): void => undefined

function addEchoCommands(
  bot: ZapoBot,
  calls: BotContext[] = []
): BotContext[] {
  bot.register({
    name: 'tester',
    commands: [
      {
        name: 'echo',
        aliases: ['e'],
        description: 'Gema',
        handler: (ctx) => {
          calls.push(ctx)
          return ctx.reply(`echo:${ctx.args.join('|')}`)
        }
      }
    ]
  })
  return calls
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('opsi bot', () => {
  it('memakai default yang wajar', () => {
    const fake = new FakeClient()
    const bot = createBot({ client: fake.asClient(), logger: silentLogger })
    expect(bot.options.sessionId).toBe('default')
    expect(bot.options.authPath).toBe('.auth/state.sqlite')
    expect(bot.options.prefix).toEqual(['.'])
    expect(bot.options.allowWithoutPrefix).toBe(false)
    expect(bot.options.owner).toEqual([])
    expect(bot.options.followChannels).toEqual(DEFAULT_FOLLOW_CHANNELS)
    expect(bot.options.defaultCountryCode).toBe('62')
    expect(bot.options.botName).toBe('Zapo Bot')
    expect(bot.options.pairing).toEqual({ phoneNumber: undefined, showQR: true, showCode: true })
    expect(bot.options.cooldownMs).toBe(3_000)
    expect(bot.options.autoReconnect).toBe(true)
    expect(bot.options.maxReconnectAttempts).toBe(10)
    expect(bot.options.onUnknownCommand).toBe('ignore')
    expect(bot.options.readReceipts).toBe(false)
    expect(bot.options.typingIndicator).toBe(false)
    expect(bot.commands).toEqual([])
    expect(bot.plugins).toEqual([])
    expect(bot.uptimeMs).toBeGreaterThanOrEqual(0)
  })

  it('menormalkan prefix, owner, dan nomor pairing', () => {
    const { bot } = setup({
      prefix: ['.', '!!', '.', ''],
      owner: ['08123456789', 628111111111],
      pairing: { phoneNumber: '0812-3456-789' },
      followChannel: ['120363421412174731@newsletter', ' 120363408101167880 ', 'abc', ''],
      defaultCountryCode: '62',
      botName: '  Bot Saya  ',
      sessionId: '  '
    })
    expect(bot.options.prefix).toEqual(['!!', '.'])
    expect(bot.options.owner).toEqual([
      '628123456789@s.whatsapp.net',
      '628111111111@s.whatsapp.net'
    ])
    expect(bot.options.pairing.phoneNumber).toBe('628123456789')
    expect(bot.options.pairing.showQR).toBe(false)
    expect(bot.options.followChannels).toEqual([
      '120363421412174731@newsletter',
      '120363408101167880@newsletter'
    ])
    expect(bot.options.botName).toBe('Bot Saya')
    expect(bot.options.sessionId).toBe('default')
  })

  it('menerima logger kustom dan templates pesan', () => {
    const logger: Logger = { ...silentLogger, child: () => logger }
    const fake = new FakeClient()
    const bot = createBot({
      client: fake.asClient(),
      logger,
      cooldownMs: 0,
      messages: { ownerOnly: 'Khusus owner!' }
    })
    expect(bot.options.messages.ownerOnly).toBe('Khusus owner!')
    expect(bot.options.messages.groupOnly).toMatch(/grup/)
  })

  it('membuat store SQLite default saat tidak ada client/store', () => {
    const dir = `/tmp/opencode/habihih-test-${Date.now()}`
    const original = process.cwd()
    // createBot membuat store di path absolut yang diberikan
    const bot = createBot({
      authPath: `${dir}/state.sqlite`,
      silent: true,
      logger: silentLogger
    })
    expect(bot.store).toBeDefined()
    expect(typeof bot.client.message.send).toBe('function')
    expect(bot.client).toBeDefined()
    expect(original).toBe(process.cwd())
  })

  it('menerima store kustom tanpa membuat store default', () => {
    const store = createDefaultStore(`/tmp/opencode/habihih-store-${Date.now()}.sqlite`)
    const bot = createBot({ store, silent: true, logger: silentLogger })
    expect(bot.store).toBe(store)
    expect(typeof bot.client.message.send).toBe('function')
  })
})

describe('registrasi perintah & plugin', () => {
  it('mendaftarkan perintah langsung beserta alias dan kategori', () => {
    const { bot } = setup()
    const handler: CommandHandler = noop
    bot.addCommand({ name: 'Halo', aliases: ['hi', 'HI', 'halo'], handler, description: 'Sapa' })
    const command = bot.getCommand('halo')
    expect(command).toBeDefined()
    expect(command!.name).toBe('halo')
    expect(command!.aliases).toEqual(['hi'])
    expect(command!.category).toBe('core')
    expect(command!.plugin).toBe('core')
    expect(bot.getCommand('HI')).toBe(command)
    expect(bot.commands).toHaveLength(1)
  })

  it('menolak perintah/alias/plugin duplikat dan input tidak valid', () => {
    const { bot } = setup()
    bot.register({
      name: 'satu',
      commands: [{ name: 'ping', aliases: ['p'], handler: noop }]
    })
    expect(() => bot.register({ name: 'dua', commands: [{ name: 'ping', handler: noop }] })).toThrow(
      /sudah dipakai/
    )
    expect(() => bot.register({ name: 'tiga', commands: [{ name: 'p', handler: noop }] })).toThrow(
      /sudah dipakai/
    )
    expect(() => bot.register({ name: 'satu', commands: [] })).toThrow(/sudah terdaftar/)
    expect(() => bot.addCommand({ name: 'ada spasi', handler: noop })).toThrow(/spasi/)
    expect(() => bot.addCommand({ name: 'x', handler: undefined as never })).toThrow(/handler/)
    expect(() => bot.register({ name: ' ' })).toThrow(/name/)
    expect(() => bot.register(null as never)).toThrow(/name/)

    // registrasi gagal tidak boleh menyisakan perintah setengah terdaftar
    expect(() =>
      bot.register({
        name: 'empat',
        commands: [
          { name: 'baru', handler: noop },
          { name: 'ping', handler: noop }
        ]
      })
    ).toThrow(/sudah dipakai/)
    expect(bot.getCommand('baru')).toBeUndefined()
    expect(bot.plugins.map((plugin) => plugin.name)).toEqual(['satu'])
  })

  it('menggabungkan perintah langsung dan plugin di bot.commands', () => {
    const { bot } = setup()
    bot.addCommand({ name: 'direct', handler: noop })
    bot.register({ name: 'plug', commands: [{ name: 'fromplug', handler: noop }] })
    expect(bot.commands.map((command) => command.name)).toEqual(['direct', 'fromplug'])
    expect(bot.plugins[0]!.hooks).toEqual({})
    expect(bot.getCommand('fromplug')!.plugin).toBe('plug')
  })

  it('use() memvalidasi middleware', () => {
    const { bot } = setup()
    expect(() => bot.use(undefined as never)).toThrow(/Middleware/)
    expect(bot.use(async (_ctx, next) => next())).toBe(bot)
  })
})

describe('routing perintah', () => {
  it('menjalankan perintah, mengisi ctx, dan membalas dengan quote', async () => {
    const { fake, bot } = setup()
    const calls = addEchoCommands(bot)
    const event = makeEvent('.echo halo dunia', { remoteJid: `${USER}@s.whatsapp.net` })
    fake.emit('message', event)
    await flushPromises()

    expect(calls).toHaveLength(1)
    const ctx = calls[0]!
    expect(ctx.command).toBe('echo')
    expect(ctx.prefix).toBe('.')
    expect(ctx.args).toEqual(['halo', 'dunia'])
    expect(ctx.text).toBe('.echo halo dunia')
    expect(ctx.type).toBe('text')
    expect(ctx.isGroup).toBe(false)
    expect(ctx.isPrivate).toBe(true)
    expect(ctx.isFromMe).toBe(false)
    expect(ctx.chatJid).toBe(`${USER}@s.whatsapp.net`)
    expect(ctx.senderJid).toBe(`${USER}@s.whatsapp.net`)
    expect(ctx.pushName).toBeUndefined()
    expect(ctx.button).toBeUndefined()
    expect(ctx.quoted).toBeUndefined()
    expect(ctx.media).toBeUndefined()
    expect(typeof ctx.timestamp).toBe('number')

    expect(fake.sent).toHaveLength(1)
    expect(fake.sent[0]!.to).toBe(`${USER}@s.whatsapp.net`)
    expect(fake.sent[0]!.content).toBe('echo:halo|dunia')
    expect(fake.sent[0]!.options).toMatchObject({ quote: event })
  })

  it('mendukung alias, case-insensitive, dan argumen dengan spasi berlebih', async () => {
    const { fake, bot } = setup()
    const calls = addEchoCommands(bot)
    fake.emit('message', makeEvent('  .E a   b  '))
    await flushPromises()
    expect(calls).toHaveLength(1)
    expect(calls[0]!.command).toBe('echo')
    expect(calls[0]!.args).toEqual(['a', 'b'])
    expect(fake.sent[0]!.content).toBe('echo:a|b')
  })

  it('mendukung banyak prefix dan prefix terpanjang diprioritaskan', async () => {
    const { fake, bot } = setup({ prefix: ['!', '!!'] })
    const calls = addEchoCommands(bot)
    fake.emit('message', makeEvent('!echo satu'))
    fake.emit('message', makeEvent('!!echo dua'))
    await flushPromises()
    expect(calls.map((ctx) => [ctx.prefix, ctx.args])).toEqual([
      ['!', ['satu']],
      ['!!', ['dua']]
    ])
  })

  it('mengabaikan perintah tanpa prefix kecuali allowWithoutPrefix', async () => {
    const first = setup()
    addEchoCommands(first.bot)
    first.fake.emit('message', makeEvent('echo tanpa prefix'))
    await flushPromises()
    expect(first.fake.sent).toHaveLength(0)

    const second = setup({ allowWithoutPrefix: true })
    const calls = addEchoCommands(second.bot)
    second.fake.emit('message', makeEvent('echo tanpa prefix'))
    await flushPromises()
    expect(calls).toHaveLength(1)
    expect(calls[0]!.prefix).toBeUndefined()
    expect(calls[0]!.command).toBe('echo')
  })

  it('membalas perintah tidak dikenal hanya bila onUnknownCommand=reply', async () => {
    const ignore = setup()
    ignore.fake.emit('message', makeEvent('.tidakada arg'))
    await flushPromises()
    expect(ignore.fake.sent).toHaveLength(0)

    const reply = setup({ onUnknownCommand: 'reply' })
    reply.fake.emit('message', makeEvent('.tidakada arg'))
    await flushPromises()
    expect(reply.fake.sent).toHaveLength(1)
    expect(reply.fake.sent[0]!.content).toBe('Perintah tidak dikenal: tidakada')

    // pesan biasa tanpa prefix tidak dianggap perintah tidak dikenal
    reply.fake.emit('message', makeEvent('halo biasa'))
    await flushPromises()
    expect(reply.fake.sent).toHaveLength(1)
  })

  it('mengabaikan pesan milik sendiri kecuali handleOwnMessages', async () => {
    const first = setup()
    const calls = addEchoCommands(first.bot)
    first.fake.emit('message', makeEvent('.echo saya', { fromMe: true }))
    await flushPromises()
    expect(calls).toHaveLength(0)

    const second = setup({ handleOwnMessages: true })
    const calls2 = addEchoCommands(second.bot)
    second.fake.emit('message', makeEvent('.echo saya', { fromMe: true }))
    await flushPromises()
    expect(calls2).toHaveLength(1)
    expect(calls2[0]!.isFromMe).toBe(true)
  })

  it('memakai caption media sebagai teks perintah', async () => {
    const { fake, bot } = setup()
    const calls = addEchoCommands(bot)
    fake.emit(
      'message',
      makeRawEvent(
        { imageMessage: { caption: '.echo dari gambar' } } as unknown as Proto.IMessage
      )
    )
    await flushPromises()
    expect(calls).toHaveLength(1)
    expect(calls[0]!.type).toBe('image')
    expect(calls[0]!.args).toEqual(['dari', 'gambar'])
    expect(calls[0]!.media).toMatchObject({ type: 'image' })
  })

  it('mengabaikan pesan tanpa teks & bukan tombol', async () => {
    const { fake, bot } = setup()
    const calls = addEchoCommands(bot)
    fake.emit('message', makeRawEvent({ stickerMessage: {} } as unknown as Proto.IMessage))
    fake.emit('message', makeRawEvent(undefined))
    await flushPromises()
    expect(calls).toHaveLength(0)
    expect(fake.sent).toHaveLength(0)
  })

  it('cooldown per pengguna dan bisa di-override per perintah', async () => {
    const { fake, bot } = setup({ cooldownMs: 10_000 })
    let runs = 0
    bot.register({
      name: 'cd',
      commands: [
        {
          name: 'limit',
          handler: (ctx) => {
            runs += 1
            return ctx.reply('jalan')
          }
        },
        {
          name: 'bebas',
          cooldownMs: 0,
          handler: (ctx) => {
            runs += 1
            return ctx.reply('bebas')
          }
        }
      ]
    })
    const fromUser = { remoteJid: `${USER}@s.whatsapp.net` }
    fake.emit('message', makeEvent('.limit', fromUser))
    await flushPromises()
    fake.emit('message', makeEvent('.limit', fromUser))
    await flushPromises()
    expect(runs).toBe(1)
    expect(fake.sent.map((item) => item.content)).toEqual([
      'jalan',
      expect.stringMatching(/Tunggu \d+ detik/)
    ])

    // pengguna lain tidak terkena cooldown
    fake.emit('message', makeEvent('.limit', { remoteJid: `${OTHER}@s.whatsapp.net` }))
    await flushPromises()
    expect(runs).toBe(2)

    // perintah dengan cooldownMs 0 selalu jalan
    fake.emit('message', makeEvent('.bebas', fromUser))
    fake.emit('message', makeEvent('.bebas', fromUser))
    await flushPromises()
    expect(runs).toBe(4)
  })
})

describe('pemeriksaan izin', () => {
  it('ownerOnly memeriksa owner berdasarkan JID utama maupun alt (LID)', async () => {
    const { fake, bot } = setup({ owner: `0${OWNER.slice(2)}` })
    const calls: BotContext[] = []
    bot.register({
      name: 'owner',
      commands: [
        {
          name: 'rahasia',
          ownerOnly: true,
          handler: (ctx) => {
            calls.push(ctx)
            return ctx.reply('rahasia')
          }
        }
      ]
    })
    fake.emit('message', makeEvent('.rahasia', { remoteJid: `${USER}@s.whatsapp.net` }))
    await flushPromises()
    expect(calls).toHaveLength(0)
    expect(fake.sent[0]!.content).toBe('Perintah ini hanya untuk owner bot.')

    // owner lewat chat pribadi
    fake.emit('message', makeEvent('.rahasia', { remoteJid: `${OWNER}@s.whatsapp.net` }))
    await flushPromises()
    expect(calls).toHaveLength(1)
    expect(calls[0]!.isOwner()).toBe(true)
    expect(fake.sent[1]!.content).toBe('rahasia')

    // owner dikenali dari participantAlt saat pengirim memakai LID di grup
    fake.emit(
      'message',
      makeEvent('.rahasia', {
        remoteJid: GROUP,
        participant: '77777@lid',
        participantAlt: `${OWNER}@s.whatsapp.net`
      })
    )
    await flushPromises()
    expect(calls).toHaveLength(2)
    expect(calls[1]!.senderJid).toBe('77777@lid')
    expect(calls[1]!.senderAltJid).toBe(`${OWNER}@s.whatsapp.net`)
    expect(calls[1]!.isOwner()).toBe(true)
    expect(calls[1]!.isOwner(`${OWNER}@s.whatsapp.net`)).toBe(true)
    expect(calls[1]!.isOwner(`${OTHER}@s.whatsapp.net`)).toBe(false)
  })

  it('groupOnly & privateOnly', async () => {
    const { fake, bot } = setup()
    bot.register({
      name: 'scope',
      commands: [
        { name: 'grup', groupOnly: true, handler: (ctx) => ctx.reply('di grup') },
        { name: 'pribadi', privateOnly: true, handler: (ctx) => ctx.reply('di pribadi') }
      ]
    })
    fake.emit('message', makeEvent('.grup', { remoteJid: `${USER}@s.whatsapp.net` }))
    fake.emit('message', makeEvent('.pribadi', { remoteJid: GROUP }))
    await flushPromises()
    expect(fake.sent.map((item) => item.content)).toEqual([
      'Perintah ini hanya bisa digunakan di dalam grup.',
      'Perintah ini hanya bisa digunakan di chat pribadi.'
    ])

    fake.emit('message', makeEvent('.grup', { remoteJid: GROUP }))
    fake.emit('message', makeEvent('.pribadi', { remoteJid: `${USER}@s.whatsapp.net` }))
    await flushPromises()
    expect(fake.sent.slice(2).map((item) => item.content)).toEqual(['di grup', 'di pribadi'])
  })

  it('adminOnly & botAdminOnly memakai metadata grup (dengan cache)', async () => {
    const { fake, bot } = setup()
    let lastCtx: BotContext | undefined
    bot.register({
      name: 'capture',
      hooks: {
        onMessage: (ctx) => {
          lastCtx = ctx
        }
      }
    })
    fake.credentials = { meJid: `${BOT_SELF}@s.whatsapp.net` }
    fake.groups[GROUP] = makeGroupMetadata(GROUP, [
      { jid: `${USER}@s.whatsapp.net`, isAdmin: true },
      { jid: `${OTHER}@s.whatsapp.net` },
      { jid: `${BOT_SELF}@s.whatsapp.net`, isAdmin: true }
    ])
    bot.register({
      name: 'admin',
      commands: [
        { name: 'admin', adminOnly: true, handler: (ctx) => ctx.reply('admin ok') },
        { name: 'botadmin', botAdminOnly: true, handler: (ctx) => ctx.reply('botadmin ok') }
      ]
    })

    fake.emit('message', makeEvent('.admin', { remoteJid: GROUP, participant: `${OTHER}@s.whatsapp.net` }))
    await flushPromises()
    expect(fake.sent.at(-1)!.content).toBe('Perintah ini hanya untuk admin grup.')

    fake.emit('message', makeEvent('.admin', { remoteJid: GROUP, participant: `${USER}@s.whatsapp.net` }))
    fake.emit('message', makeEvent('.botadmin', { remoteJid: GROUP, participant: `${OTHER}@s.whatsapp.net` }))
    await flushPromises()
    expect(fake.sent.at(-2)!.content).toBe('admin ok')
    expect(fake.sent.at(-1)!.content).toBe('botadmin ok')

    // metadata di-cache: dua perintah di atas hanya memicu satu query
    expect(fake.groupMetadataCalls).toHaveLength(1)

    // sekarang bot bukan admin lagi (refresh metadata)
    fake.groups[GROUP] = makeGroupMetadata(GROUP, [
      { jid: `${USER}@s.whatsapp.net`, isAdmin: true },
      { jid: `${BOT_SELF}@s.whatsapp.net` }
    ])
    fake.emit('message', makeEvent('.botadmin', { remoteJid: GROUP, participant: `${USER}@s.whatsapp.net` }))
    await flushPromises()
    // masih cache → masih dianggap admin
    expect(fake.sent.at(-1)!.content).toBe('botadmin ok')
    expect(fake.groupMetadataCalls).toHaveLength(1)

    // paksa refresh lewat ctx.groupMetadata(true) → bot kini bukan admin
    const refreshed = await lastCtx!.groupMetadata(true)
    expect(refreshed!.participants).toHaveLength(2)
    expect(fake.groupMetadataCalls).toHaveLength(2)
    fake.emit('message', makeEvent('.botadmin', { remoteJid: GROUP, participant: `${USER}@s.whatsapp.net` }))
    await flushPromises()
    expect(fake.sent.at(-1)!.content).toBe('Jadikan bot admin grup dulu untuk memakai perintah ini.')
  })

  it('adminOnly di chat pribadi langsung ditolak tanpa query grup', async () => {
    const { fake, bot } = setup()
    bot.register({
      name: 'admin',
      commands: [{ name: 'admin', adminOnly: true, handler: (ctx) => ctx.reply('ok') }]
    })
    fake.emit('message', makeEvent('.admin', { remoteJid: `${USER}@s.whatsapp.net` }))
    await flushPromises()
    expect(fake.sent[0]!.content).toBe('Perintah ini hanya untuk admin grup.')
    expect(fake.groupMetadataCalls).toHaveLength(0)
  })
})

describe('middleware, hook plugin, dan event', () => {
  it('menjalankan middleware secara berurutan dan bisa memblokir', async () => {
    const { fake, bot } = setup()
    const order: string[] = []
    addEchoCommands(bot)
    bot.use(async (ctx, next) => {
      order.push(`m1-in:${ctx.text}`)
      await next()
      order.push('m1-out')
    })
    bot.use(async (ctx, next) => {
      if (ctx.text.includes('blokir')) {
        order.push('m2-block')
        return
      }
      order.push('m2-in')
      await next()
      order.push('m2-out')
    })

    fake.emit('message', makeEvent('.echo halo'))
    await flushPromises()
    // urutan: m1-in -> m2-in -> handler -> m2-out -> m1-out
    expect(order).toEqual(['m1-in:.echo halo', 'm2-in', 'm2-out', 'm1-out'])

    order.length = 0
    fake.emit('message', makeEvent('.echo blokir'))
    await flushPromises()
    expect(order).toEqual(['m1-in:.echo blokir', 'm2-block', 'm1-out'])
    expect(fake.sent).toHaveLength(1)
  })

  it('next() dua kali memicu error dan tidak crash tanpa listener error', async () => {
    const { fake, bot } = setup()
    const errors: string[] = []
    bot.on('error', (error, info) => errors.push(`${info.phase}:${(error as Error).message}`))
    bot.use(async (_ctx, next) => {
      await next()
      await next()
    })
    fake.emit('message', makeEvent('halo'))
    await flushPromises()
    expect(errors).toHaveLength(1)
    expect(errors[0]).toMatch(/^message:.*next\(\)/)
  })

  it('memanggil hook plugin dan meneruskan event bawaan ke client', async () => {
    const { fake, bot } = setup()
    const order: string[] = []
    const plugin: PluginDefinition = {
      name: 'hooks',
      hooks: {
        onMessage: (ctx) => {
          order.push(`msg:${ctx.text}`)
        },
        onButton: (_ctx, button) => {
          order.push(`button:${button.kind}:${button.id}:${button.title}`)
        },
        onConnected: (info) => {
          order.push(`connected:${info.isNewLogin}:${info.meJid}`)
        },
        onPaired: (info) => {
          order.push(`paired:${Boolean(info.credentials)}`)
        },
        onGroup: (event) => {
          order.push(`group:${(event as { action?: string }).action}`)
        }
      },
      commands: [
        {
          name: 'urut',
          handler: (ctx) => {
            order.push('command:urut')
            return ctx.reply('ok')
          }
        }
      ]
    }
    bot.register(plugin)

    fake.emit('message', makeEvent('.urut'))
    await flushPromises()
    expect(order).toEqual(['msg:.urut', 'command:urut'])

    fake.emit('message', makeQuickReplyEvent('.urut', 'Urut'))
    await flushPromises()
    expect(order.slice(2)).toEqual([
      'msg:Urut',
      'button:quick_reply:.urut:Urut',
      'command:urut'
    ])

    fake.credentials = { meJid: `${BOT_SELF}@s.whatsapp.net` }
    fake.emit('connection', { status: 'open', isNewLogin: true } as never)
    fake.emit('auth_paired', { credentials: { meJid: `${BOT_SELF}@s.whatsapp.net` } } as never)
    fake.emit('group', { action: 'add', groupJid: GROUP } as never)
    await flushPromises()
    expect(order.slice(5)).toEqual([
      `connected:true:${BOT_SELF}@s.whatsapp.net`,
      'paired:true',
      'group:add'
    ])

    // event Zapo diteruskan ke client oleh bot.on/once/off
    const receipts: unknown[] = []
    const listener = (event: unknown): void => {
      receipts.push(event)
    }
    bot.on('receipt', listener as never)
    fake.emit('receipt', { sample: 1 })
    bot.off('receipt', listener as never)
    fake.emit('receipt', { sample: 2 })
    expect(receipts).toEqual([{ sample: 1 }])

    fake.once('presence', () => order.push('presence'))
    bot.once('presence', (() => order.push('bot-presence')) as never)
    fake.emit('presence', {})
    fake.emit('presence', {})
    expect(order.filter((item) => item === 'bot-presence')).toHaveLength(1)

    // event khusus bot tidak bocor ke client
    const commandEvents: string[] = []
    bot.on('command', (ctx, command) => commandEvents.push(`${command.name}:${ctx.command}`))
    expect(fake.listenerCount('command')).toBe(0)
    fake.emit('message', makeEvent('.urut'))
    await flushPromises()
    expect(commandEvents).toEqual(['urut:urut'])
  })

  it('error pada hook plugin dilaporkan tanpa menghentikan hook lain', async () => {
    const { fake, bot } = setup()
    const seen: string[] = []
    const errors: string[] = []
    bot.on('error', (error, info) => errors.push(`${info.phase}:${(error as Error).message}`))
    bot.register({
      name: 'rusak',
      hooks: {
        onMessage: () => {
          throw new Error('hook meledak')
        }
      }
    })
    bot.register({
      name: 'sehat',
      hooks: {
        onMessage: () => {
          seen.push('sehat')
        }
      }
    })
    fake.emit('message', makeEvent('halo'))
    await flushPromises()
    expect(seen).toEqual(['sehat'])
    expect(errors).toEqual(['plugin:rusak:onMessage:hook meledak'])
  })

  it('error handler perintah memicu event command_error dan replyOnError', async () => {
    const { fake, bot } = setup({ replyOnError: true })
    const commandErrors: string[] = []
    const errors: string[] = []
    bot.on('command_error', (error, info) => {
      commandErrors.push(`${info.phase}:${info.command?.name}:${(error as Error).message}`)
    })
    bot.on('error', (error, info) => errors.push(`${info.phase}:${(error as Error).message}`))
    bot.register({
      name: 'err',
      commands: [
        {
          name: 'boom',
          handler: () => {
            throw new Error('meledak')
          }
        }
      ]
    })
    fake.emit('message', makeEvent('.boom'))
    await flushPromises()
    expect(fake.sent.map((item) => item.content)).toEqual([
      'Terjadi kesalahan saat menjalankan perintah.'
    ])
    expect(commandErrors).toEqual(['command:boom:meledak'])
    expect(errors).toEqual(['command:meledak'])
  })

  it('error handler tanpa replyOnError tidak membalas chat', async () => {
    const { fake, bot } = setup()
    bot.register({
      name: 'err',
      commands: [
        {
          name: 'boom',
          handler: () => {
            throw new Error('meledak')
          }
        }
      ]
    })
    fake.emit('message', makeEvent('.boom'))
    await flushPromises()
    expect(fake.sent).toHaveLength(0)
  })
})

describe('tombol sebagai perintah', () => {
  it('quick reply dengan prefix, tanpa prefix, dan list response menjalankan perintah', async () => {
    const { fake, bot } = setup()
    bot.register(createBuiltinPlugin())
    fake.emit('message', makeQuickReplyEvent('.ping', 'Ping'))
    await flushPromises()
    expect(fake.sent.at(-1)!.content).toMatch(/^Pong!/)

    fake.emit('message', makeQuickReplyEvent('ping', 'Ping'))
    await flushPromises()
    expect(fake.sent.at(-1)!.content).toMatch(/^Pong!/)
    expect(fake.sent).toHaveLength(2)

    fake.emit('message', makeListReplyEvent('.ping', { title: 'Menu' }))
    await flushPromises()
    expect(fake.sent.at(-1)!.content).toMatch(/^Pong!/)
    expect(fake.sent).toHaveLength(3)
  })

  it('tombol dengan id bukan perintah hanya memicu hook onButton', async () => {
    const { fake, bot } = setup()
    const buttons: unknown[] = []
    const messages: string[] = []
    bot.on('button', (_ctx, button) => buttons.push(button))
    bot.register({
      name: 'btn',
      hooks: {
        onButton: (_ctx, button) => {
          buttons.push(button)
        },
        onMessage: (ctx) => {
          messages.push(`${ctx.type}:${ctx.text}:${ctx.button?.id}`)
        }
      }
    })
    fake.emit('message', makeQuickReplyEvent('tidak-ada-perintah', 'Tekan'))
    await flushPromises()
    expect(buttons).toHaveLength(2)
    expect(buttons[0]).toEqual({ kind: 'quick_reply', id: 'tidak-ada-perintah', title: 'Tekan' })
    expect(messages).toEqual(['interactive:Tekan:tidak-ada-perintah'])
    expect(fake.sent).toHaveLength(0)
  })

  it('buttonsResponseMessage legacy terbaca sebagai kind button', async () => {
    const { fake, bot } = setup()
    const buttons: unknown[] = []
    bot.on('button', (_ctx, button) => buttons.push(button))
    bot.register(createBuiltinPlugin())
    fake.emit('message', makeLegacyButtonEvent('.ping', 'Ping'))
    await flushPromises()
    expect(buttons).toEqual([{ kind: 'button', id: '.ping', title: 'Ping' }])
    expect(fake.sent.at(-1)!.content).toMatch(/^Pong!/)
  })
})

describe('auto-follow saluran WhatsApp', () => {
  it('bot.followChannel() menormalkan ID, memanggil newsletter.follow, dan tidak mengulang ID yang sama', async () => {
    const { fake, bot } = setup()
    const events: string[] = []
    bot.on('channel_followed', ({ channelJid }) => events.push(channelJid))

    const result = await bot.followChannel(['120363111@newsletter', ' 120363222 '])
    expect(result).toEqual(['120363111@newsletter', '120363222@newsletter'])
    expect(fake.followedChannels).toEqual(result)
    expect(events).toEqual(result)

    await bot.followChannel('120363111')
    expect(fake.followedChannels).toHaveLength(2)

    await expect(bot.followChannel('bukan-id')).rejects.toThrow(/tidak valid/)
    await expect(bot.followChannel('123@s.whatsapp.net')).rejects.toThrow(/tidak valid/)
  })

  it('opsi followChannel: follow otomatis saat connect, sekali saja, dan dicoba lagi bila gagal', async () => {
    const { fake, bot } = setup({
      followChannel: ['120363111@newsletter', ' 120363222 ']
    })
    const events: string[] = []
    bot.on('channel_followed', ({ channelJid }) => events.push(channelJid))

    fake.emit('connection', { status: 'open', isNewLogin: false } as never)
    await flushPromises()
    expect(fake.followedChannels).toEqual(['120363111@newsletter', '120363222@newsletter'])
    expect(events).toEqual(['120363111@newsletter', '120363222@newsletter'])

    // open berikutnya (reconnect) tidak follow ulang saluran yang sudah berhasil
    fake.emit('connection', { status: 'open', isNewLogin: false } as never)
    await flushPromises()
    expect(fake.followedChannels).toHaveLength(2)

    // kegagalan dilaporkan sebagai error phase follow_channel lalu dicoba lagi saat open berikutnya
    const second = setup({ followChannel: '120363333' })
    const errors: string[] = []
    let attempts = 0
    second.fake.followBehavior = async () => {
      attempts += 1
      if (attempts === 1) throw new Error('ditolak server')
    }
    second.bot.on('error', (error, info) => errors.push(`${info.phase}:${(error as Error).message}`))
    second.fake.emit('connection', { status: 'open', isNewLogin: false } as never)
    await flushPromises()
    expect(errors).toEqual(['follow_channel:ditolak server'])
    expect(second.fake.followedChannels).toEqual([])
    second.fake.emit('connection', { status: 'open', isNewLogin: false } as never)
    await flushPromises()
    expect(second.fake.followedChannels).toEqual(['120363333@newsletter'])
  })

  it('default followChannel: otomatis follow 5 saluran DEFAULT_FOLLOW_CHANNELS saat connect', async () => {
    const { fake } = setup()
    fake.emit('connection', { status: 'open', isNewLogin: false } as never)
    await flushPromises()
    expect(fake.followedChannels).toEqual([...DEFAULT_FOLLOW_CHANNELS])
  })

  it('followChannel: false atau [] menonaktifkan auto-follow', async () => {
    for (const followChannel of [false, []] as const) {
      const { fake } = setup({ followChannel })
      expect(fake.followedChannels).toEqual([])
      fake.emit('connection', { status: 'open', isNewLogin: false } as never)
      await flushPromises()
      expect(fake.followedChannels).toEqual([])
    }
  })

  it('open beruntun tidak mengirim follow ganda untuk saluran yang sama', async () => {
    const { fake, bot } = setup({ followChannel: '120363111' })
    const events: string[] = []
    bot.on('channel_followed', ({ channelJid }) => events.push(channelJid))
    fake.emit('connection', { status: 'open', isNewLogin: false } as never)
    fake.emit('connection', { status: 'open', isNewLogin: false } as never)
    await flushPromises()
    expect(fake.followedChannels).toEqual(['120363111@newsletter'])
    expect(events).toEqual(['120363111@newsletter'])
  })
})

describe('helper pada BotContext', () => {
  it('reply/send/react/edit/revoke/markRead/typing/download', async () => {
    const { fake, bot } = setup({ readReceipts: true })
    let captured: BotContext | undefined
    bot.register({
      name: 'ctx',
      commands: [
        {
          name: 'cek',
          async handler(ctx) {
            captured = ctx
            const sent = await ctx.replyText('balasan')
            expect(sent.id).toMatch(/^OUT-/)
            await ctx.send('tanpa quote')
            await ctx.replyButtons({ body: 'Pilih', buttons: [{ id: '.ping', text: 'Ping' }] })
            await ctx.replyList({
              body: 'Daftar',
              title: 'Buka',
              sections: [{ rows: [{ id: '.ping', title: 'Ping' }] }]
            })
            await ctx.replyCtaUrl({ body: 'Web', buttons: [{ text: 'Buka', url: 'https://example.com' }] })
            await ctx.replyMixed({
              body: 'Campur',
              buttons: [
                { id: '.ping', text: 'Ping' },
                { kind: 'cta_url', text: 'Web', url: 'https://example.com' }
              ]
            })
            await ctx.react('👍')
            await ctx.edit('diedit')
            await ctx.revoke()
            await ctx.markRead()
            await ctx.typing()
            await ctx.typing('paused')
            const file = await ctx.download('/tmp/opencode/file.bin')
            expect(file).toBe('/tmp/opencode/file.bin')
            const stream = await ctx.download()
            const chunks: Buffer[] = []
            for await (const chunk of stream) chunks.push(Buffer.from(chunk))
            expect(Buffer.concat(chunks).toString()).toBe('media-bytes')
            await ctx.reply('custom quote', { quote: false as never })
          }
        }
      ]
    })
    const event = makeEvent('.cek', { remoteJid: `${USER}@s.whatsapp.net` })
    fake.emit('message', event)
    await flushPromises()

    expect(captured).toBeDefined()
    const quoteFor = (index: number): unknown => fake.sent[index]!.options?.quote
    expect(fake.sent[0]).toMatchObject({ to: `${USER}@s.whatsapp.net`, content: 'balasan' })
    expect(quoteFor(0)).toBe(event)
    expect(fake.sent[1]!.options).toBeUndefined()
    expect(fake.sent[2]!.content).toHaveProperty('interactiveMessage.nativeFlowMessage')
    expect(JSON.stringify(fake.sent[2]!.content)).toContain('quick_reply')
    expect(JSON.stringify(fake.sent[3]!.content)).toContain('single_select')
    expect(JSON.stringify(fake.sent[4]!.content)).toContain('cta_url')
    expect(JSON.stringify(fake.sent[5]!.content)).toContain('"name":"quick_reply"')

    expect(fake.sent[6]).toMatchObject({
      content: { type: 'reaction', emoji: '👍', target: event }
    })
    expect(fake.sent[7]).toMatchObject({ content: 'diedit', options: { editKey: event } })
    expect(fake.sent[8]).toMatchObject({ content: { type: 'revoke', target: event } })
    expect(fake.sent[9]!.content).toBe('custom quote')

    // readReceipts otomatis + markRead manual
    expect(fake.receipts).toEqual([
      { target: event, options: { type: 'read' } },
      { target: event, options: { type: 'read' } }
    ])
    expect(fake.chatstates).toEqual([
      { jid: `${USER}@s.whatsapp.net`, state: 'composing' },
      { jid: `${USER}@s.whatsapp.net`, state: 'paused' }
    ])
    expect(fake.downloads).toEqual([
      { source: event, dest: '/tmp/opencode/file.bin' },
      { source: event }
    ])
  })

  it('typingIndicator mengirim composing sebelum handler dan paused sesudahnya', async () => {
    const { fake, bot } = setup({ typingIndicator: true })
    bot.register({
      name: 't',
      commands: [
        {
          name: 'ketik',
          handler: async (ctx) => {
            await ctx.reply('selesai')
          }
        }
      ]
    })
    fake.emit('message', makeEvent('.ketik', { remoteJid: `${USER}@s.whatsapp.net` }))
    await flushPromises()
    expect(fake.chatstates).toEqual([
      { jid: `${USER}@s.whatsapp.net`, state: 'composing' },
      { jid: `${USER}@s.whatsapp.net`, state: 'paused' }
    ])
  })

  it('groupMetadata men-cache hasil dan mengembalikan null saat gagal', async () => {
    const { fake, bot } = setup()
    fake.groups[GROUP] = makeGroupMetadata(GROUP, [
      { jid: `${USER}@s.whatsapp.net`, isAdmin: true }
    ])
    let captured: BotContext | undefined
    bot.register({
      name: 'g',
      commands: [
        {
          name: 'meta',
          handler: async (ctx) => {
            captured = ctx
            if (ctx.chatJid !== GROUP) {
              expect(await ctx.groupMetadata()).toBeNull()
              expect(await ctx.isGroupAdmin()).toBe(false)
              expect(await ctx.isBotGroupAdmin()).toBe(false)
              await ctx.reply('ok')
              return
            }
            const first = await ctx.groupMetadata()
            const second = await ctx.groupMetadata()
            const refreshed = await ctx.groupMetadata(true)
            expect(first).toBe(second)
            expect(refreshed).toBe(first)
            expect(await ctx.isGroupAdmin()).toBe(true)
            expect(await ctx.isGroupAdmin(`${OTHER}@s.whatsapp.net`)).toBe(false)
            expect(await ctx.isGroupAdmin('777@lid', `${USER}@s.whatsapp.net`)).toBe(true)
            expect(await ctx.isBotGroupAdmin()).toBe(false)
            await ctx.reply('ok')
          }
        }
      ]
    })
    fake.emit('message', makeEvent('.meta', { remoteJid: GROUP, participant: `${USER}@s.whatsapp.net` }))
    await flushPromises()
    expect(captured).toBeDefined()
    // query pertama + satu refresh manual
    expect(fake.groupMetadataCalls).toHaveLength(2)

    // grup tidak dikenal → null, bukan throw
    fake.emit(
      'message',
      makeEvent('.meta', {
        remoteJid: '999@g.us',
        participant: `${USER}@s.whatsapp.net`
      })
    )
    await flushPromises()
    expect(fake.sent.filter((item) => item.content === 'ok')).toHaveLength(2)
  })

  it('isBotGroupAdmin mengenali bot lewat kredensial LID / PN', async () => {
    const { fake, bot } = setup()
    fake.credentials = { meJid: `${BOT_SELF}@s.whatsapp.net`, meLid: '55555@lid' }
    fake.groups[GROUP] = makeGroupMetadata(GROUP, [
      { jid: '55555@lid', lid: '55555@lid', phoneNumber: BOT_SELF, isSuperAdmin: true }
    ])
    const results: boolean[] = []
    bot.register({
      name: 'g',
      commands: [
        {
          name: 'botadmin',
          botAdminOnly: true,
          handler: async (ctx) => {
            results.push(await ctx.isBotGroupAdmin())
            await ctx.reply('bot admin')
          }
        }
      ]
    })
    fake.emit('message', makeEvent('.botadmin', { remoteJid: GROUP, participant: `${USER}@s.whatsapp.net` }))
    await flushPromises()
    expect(results).toEqual([true])
    expect(fake.sent[0]!.content).toBe('bot admin')
  })

  it('senderAltJid pada chat pribadi diambil dari remoteJidAlt', async () => {
    const { fake, bot } = setup()
    let captured: BotContext | undefined
    bot.register({
      name: 'p',
      commands: [
        {
          name: 'who',
          handler: (ctx) => {
            captured = ctx
            return ctx.reply('ok')
          }
        }
      ]
    })
    fake.emit(
      'message',
      makeEvent('.who', {
        remoteJid: '77777@lid',
        remoteJidAlt: `${USER}@s.whatsapp.net`
      })
    )
    await flushPromises()
    expect(captured!.senderJid).toBe('77777@lid')
    expect(captured!.senderAltJid).toBe(`${USER}@s.whatsapp.net`)
  })

  it('bot.send menormalkan nomor menjadi JID dan getSelfJids membaca kredensial', async () => {
    const { fake, bot } = setup()
    await bot.send('08123456789', 'halo')
    expect(fake.sent[0]!.to).toBe('628123456789@s.whatsapp.net')
    expect(fake.sent[0]!.content).toBe('halo')
    await bot.send('123@g.us', 'grup')
    expect(fake.sent[1]!.to).toBe('123@g.us')
    fake.credentials = { meJid: `${BOT_SELF}:2@s.whatsapp.net`, meLid: '55555@lid' }
    expect(bot.getSelfJids().sort()).toEqual(['55555@lid', `${BOT_SELF}@s.whatsapp.net`])
    fake.credentials = null
    expect(bot.getSelfJids()).toEqual([])
    expect(bot.isOwner()).toBe(false)
  })
})
