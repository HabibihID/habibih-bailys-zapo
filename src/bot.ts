import { EventEmitter } from 'node:events'
import qrcodeTerminal from 'qrcode-terminal'
import {
  ConsoleLogger,
  WaClient,
  type Logger,
  type LogLevel,
  type WaAuthCredentials,
  type WaClientEventMap,
  type WaClientOptions,
  type WaConnectionEvent,
  type WaGroupEvent,
  type WaGroupMetadata,
  type WaIncomingMessageEvent,
  type WaMessagePublishResult,
  type WaSendMessageContent,
  type WaSendMessageOptions,
  type WaStore
} from 'zapo-js'
import { printBanner } from './banner.js'
import { BotContextImpl } from './context.js'
import { loadPluginDirectory } from './plugins.js'
import { createDefaultStore, DEFAULT_AUTH_PATH } from './store.js'
import type {
  BotContext,
  BotEventMap,
  BotMessageTemplates,
  BotOptions,
  CommandDefinition,
  Middleware,
  PluginDefinition,
  RegisteredCommand,
  RegisteredPlugin,
  ResolvedBotOptions
} from './types.js'
import {
  DEFAULT_FOLLOW_CHANNELS,
  normalizePhoneNumber,
  resolveChannelJids,
  resolveOwnerJids,
  stripDevice,
  toChannelJid,
  toJid
} from './util.js'

const BOT_EVENT_NAMES = new Set<string>([
  'ready',
  'qr',
  'pairing_code',
  'paired',
  'channel_followed',
  'reconnect',
  'command',
  'command_error',
  'error',
  'button',
  'stopped'
])

const NO_RECONNECT_REASONS = new Set<string>([
  'client_disconnected',
  'stream_error_replaced',
  'stream_error_device_removed',
  'stream_error_force_logout',
  'failure_not_authorized',
  'failure_banned',
  'failure_locked',
  'failure_client_too_old',
  'failure_bad_user_agent',
  'primary_identity_key_change'
])

const GROUP_CACHE_TTL_MS = 15_000
const LAST_PAIRING_CODE_DEDUPE_MS = 3_000

const DEFAULT_MESSAGES: BotMessageTemplates = {
  cooldown: 'Tunggu {seconds} detik sebelum memakai perintah ini lagi.',
  ownerOnly: 'Perintah ini hanya untuk owner bot.',
  groupOnly: 'Perintah ini hanya bisa digunakan di dalam grup.',
  privateOnly: 'Perintah ini hanya bisa digunakan di chat pribadi.',
  adminOnly: 'Perintah ini hanya untuk admin grup.',
  botAdminOnly: 'Jadikan bot admin grup dulu untuk memakai perintah ini.',
  error: 'Terjadi kesalahan saat menjalankan perintah.',
  unknownCommand: 'Perintah tidak dikenal: {command}'
}

type ParseResult =
  | { readonly kind: 'none' }
  | { readonly kind: 'unknown'; readonly prefix: string; readonly name: string }
  | {
      readonly kind: 'command'
      readonly prefix?: string
      readonly command: RegisteredCommand
      readonly args: readonly string[]
      readonly viaButton: boolean
    }

function normalizeLogger(logger: Logger | LogLevel | undefined, fallback: LogLevel): Logger {
  if (!logger) return new ConsoleLogger(fallback)
  if (typeof logger === 'string') return new ConsoleLogger(logger)
  return logger
}

function resolvePrefix(prefix: BotOptions['prefix']): string[] {
  if (prefix === undefined) return ['.']
  const list = Array.isArray(prefix) ? prefix : [prefix]
  const seen = new Set<string>()
  for (const item of list) {
    if (typeof item === 'string' && item.length > 0 && !seen.has(item)) seen.add(item)
  }
  return [...seen].sort((a, b) => b.length - a.length)
}

function resolveOptions(options: BotOptions): ResolvedBotOptions {
  const defaultCountryCode = String(options.defaultCountryCode ?? '62').replace(/\D+/g, '') || '62'
  const prefix = resolvePrefix(options.prefix)
  const hasPhone = options.pairing?.phoneNumber !== undefined && String(options.pairing.phoneNumber).trim() !== ''
  const phoneNumber = hasPhone
    ? normalizePhoneNumber(options.pairing!.phoneNumber!, defaultCountryCode)
    : undefined
  return {
    sessionId: options.sessionId?.trim() || 'default',
    authPath: options.authPath || DEFAULT_AUTH_PATH,
    prefix,
    allowWithoutPrefix: options.allowWithoutPrefix ?? false,
    owner: resolveOwnerJids(options.owner, defaultCountryCode),
    followChannels: resolveChannelJids(
      options.followChannel === undefined ? DEFAULT_FOLLOW_CHANNELS : options.followChannel
    ),
    defaultCountryCode,
    botName: options.botName?.trim() || 'Zapo Bot',
    pairing: {
      phoneNumber,
      showQR: options.pairing?.showQR ?? !phoneNumber,
      showCode: options.pairing?.showCode ?? true
    },
    silent: options.silent ?? false,
    banner: options.banner ?? true,
    cooldownMs: options.cooldownMs ?? 3_000,
    autoReconnect: options.autoReconnect ?? true,
    maxReconnectAttempts: options.maxReconnectAttempts ?? 10,
    reconnectBaseDelayMs: options.reconnectBaseDelayMs ?? 1_000,
    reconnectMaxDelayMs: options.reconnectMaxDelayMs ?? 30_000,
    readReceipts: options.readReceipts ?? false,
    typingIndicator: options.typingIndicator ?? false,
    onUnknownCommand: options.onUnknownCommand ?? 'ignore',
    replyOnError: options.replyOnError ?? false,
    handleOwnMessages: options.handleOwnMessages ?? false,
    messages: { ...DEFAULT_MESSAGES, ...(options.messages ?? {}) }
  }
}

function normalizeCommandName(input: string, label = 'command'): string {
  if (typeof input !== 'string' || !input.trim()) {
    throw new Error(`${label} wajib string non-kosong`)
  }
  const name = input.trim().toLowerCase()
  if (/\s/.test(name)) {
    throw new Error(`${label} tidak boleh mengandung spasi: "${input}"`)
  }
  return name
}

function formatTemplate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in vars ? String(vars[key]) : match
  )
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.stack ?? error.message
  return String(error)
}

/** Bot WhatsApp di atas Zapo dengan router perintah, plugin, middleware, dan tombol. */
export class ZapoBot {
  readonly client: WaClient
  readonly store?: WaStore
  readonly options: ResolvedBotOptions
  readonly startedAt = Date.now()

  private readonly logger: Logger
  private readonly emitter = new EventEmitter()
  private readonly middlewares: Middleware[] = []
  private readonly pluginList: RegisteredPlugin[] = []
  private readonly commandIndex = new Map<string, RegisteredCommand>()
  private readonly directCommands: RegisteredCommand[] = []
  private readonly ownerJids: ReadonlySet<string>
  private readonly cooldowns = new Map<string, number>()
  private readonly groupCache = new Map<string, { meta: WaGroupMetadata; expiresAt: number }>()
  private readonly followedChannels = new Set<string>()
  private readonly followInFlight = new Map<string, Promise<void>>()

  private stopped = false
  private reconnectTimer?: NodeJS.Timeout
  private reconnecting = false
  private reconnectAttempts = 0
  private pairingCodeRequested = false
  private lastPairingCode?: { code: string; at: number }

  constructor(options: BotOptions = {}) {
    this.options = resolveOptions(options)
    this.logger = normalizeLogger(options.logger, options.logLevel ?? 'warn')
    if (options.client) {
      this.client = options.client
    } else {
      this.store = options.store ?? createDefaultStore(this.options.authPath)
      const clientOptions: WaClientOptions = {
        ...(options.clientOptions ?? {}),
        store: this.store,
        sessionId: this.options.sessionId
      }
      this.client = new WaClient(clientOptions, this.logger)
    }
    this.ownerJids = new Set(
      resolveOwnerJids(options.owner, this.options.defaultCountryCode).map(stripDevice)
    )
    this.attachClientHandlers()
  }

  /** Waktu aktif bot (ms sejak instance dibuat). */
  get uptimeMs(): number {
    return Date.now() - this.startedAt
  }

  /** Semua perintah terdaftar (langsung maupun dari plugin). */
  get commands(): RegisteredCommand[] {
    return [...this.directCommands, ...this.pluginList.flatMap((plugin) => plugin.commands)]
  }

  /** Semua plugin terdaftar. */
  get plugins(): RegisteredPlugin[] {
    return [...this.pluginList]
  }

  getCommand(nameOrAlias: string): RegisteredCommand | undefined {
    return this.commandIndex.get(nameOrAlias.trim().toLowerCase())
  }

  // ---------------------------------------------------------------------------
  // Event forwarding: event bot khusus ditangani internal, sisanya ke WaClient.
  // ---------------------------------------------------------------------------

  on<K extends keyof BotEventMap>(event: K, listener: BotEventMap[K]): this
  on<K extends keyof WaClientEventMap>(event: K, listener: WaClientEventMap[K]): this
  on(event: string, listener: (...args: any[]) => void): this {
    if (BOT_EVENT_NAMES.has(event)) {
      this.emitter.on(event, listener)
    } else {
      this.client.on(event as keyof WaClientEventMap, listener as never)
    }
    return this
  }

  once<K extends keyof BotEventMap>(event: K, listener: BotEventMap[K]): this
  once<K extends keyof WaClientEventMap>(event: K, listener: WaClientEventMap[K]): this
  once(event: string, listener: (...args: any[]) => void): this {
    if (BOT_EVENT_NAMES.has(event)) {
      this.emitter.once(event, listener)
    } else {
      this.client.once(event as keyof WaClientEventMap, listener as never)
    }
    return this
  }

  off<K extends keyof BotEventMap>(event: K, listener: BotEventMap[K]): this
  off<K extends keyof WaClientEventMap>(event: K, listener: WaClientEventMap[K]): this
  off(event: string, listener: (...args: any[]) => void): this {
    if (BOT_EVENT_NAMES.has(event)) {
      this.emitter.off(event, listener)
    } else {
      this.client.off(event as keyof WaClientEventMap, listener as never)
    }
    return this
  }

  private emitCustom<K extends keyof BotEventMap>(
    event: K,
    ...args: Parameters<BotEventMap[K]>
  ): void {
    this.emitter.emit(event, ...args)
  }

  private emitError(error: unknown, info: { phase: string; ctx?: BotContext }): void {
    if (this.emitter.listenerCount('error') > 0) {
      this.emitter.emit('error', error, info)
    }
  }

  // ---------------------------------------------------------------------------
  // Plugin, perintah, dan middleware
  // ---------------------------------------------------------------------------

  /** Tambilkan middleware Koa-style: `bot.use(async (ctx, next) => { ...; await next() })`. */
  use(middleware: Middleware): this {
    if (typeof middleware !== 'function') throw new Error('Middleware wajib berupa fungsi')
    this.middlewares.push(middleware)
    return this
  }

  addCommand(command: CommandDefinition): this {
    const registered = this.buildCommand(command, 'core')
    this.assertAvailable([registered.name, ...registered.aliases])
    for (const key of [registered.name, ...registered.aliases]) {
      this.commandIndex.set(key, registered)
    }
    this.directCommands.push(registered)
    return this
  }

  register(plugin: PluginDefinition): this {
    if (!plugin || typeof plugin !== 'object' || typeof plugin.name !== 'string' || !plugin.name.trim()) {
      throw new Error('Plugin wajib punya properti name berupa string non-kosong')
    }
    const pluginName = plugin.name.trim()
    if (this.pluginList.some((item) => item.name === pluginName)) {
      throw new Error(`Plugin "${pluginName}" sudah terdaftar`)
    }

    const commands = (plugin.commands ?? []).map((command) =>
      this.buildCommand(command, pluginName)
    )
    for (const command of commands) {
      this.assertAvailable([command.name, ...command.aliases])
    }

    for (const command of commands) {
      for (const key of [command.name, ...command.aliases]) {
        this.commandIndex.set(key, command)
      }
    }

    this.pluginList.push({
      ...plugin,
      name: pluginName,
      commands,
      hooks: plugin.hooks ?? {}
    })
    return this
  }

  registerAll(plugins: readonly PluginDefinition[]): this {
    for (const plugin of plugins) this.register(plugin)
    return this
  }

  /** Muat semua file plugin (.js/.mjs/.cjs) dari sebuah direktori lalu daftarkan. */
  async loadPlugins(dir: string): Promise<this> {
    const plugins = await loadPluginDirectory(dir)
    return this.registerAll(plugins)
  }

  private buildCommand(command: CommandDefinition, pluginName: string): RegisteredCommand {
    if (!command || typeof command !== 'object') {
      throw new Error(`Perintah dari plugin "${pluginName}" tidak valid`)
    }
    const name = normalizeCommandName(command.name, 'Nama perintah')
    const aliasSet = new Set<string>()
    for (const alias of command.aliases ?? []) {
      const normalized = normalizeCommandName(alias, `Alias perintah "${name}"`)
      if (normalized !== name) aliasSet.add(normalized)
    }
    if (typeof command.handler !== 'function') {
      throw new Error(`Perintah "${name}" wajib punya handler berupa fungsi`)
    }
    return {
      ...command,
      name,
      aliases: [...aliasSet],
      category: command.category?.trim() || pluginName,
      plugin: pluginName
    }
  }

  private assertAvailable(keys: readonly string[]): void {
    for (const key of keys) {
      const existing = this.commandIndex.get(key)
      if (existing) {
        throw new Error(
          `Perintah/alias "${key}" sudah dipakai oleh plugin "${existing.plugin}" (perintah "${existing.name}")`
        )
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Koneksi, pairing, reconnect
  // ---------------------------------------------------------------------------

  async connect(): Promise<void> {
    this.stopped = false
    if (!this.options.silent && this.options.banner) printBanner()
    try {
      await this.client.connect()
    } catch (error) {
      this.reportError(error, { phase: 'connect' })
      throw error
    }
  }

  /** Putus koneksi dengan rapi (kredensial tetap tersimpan). */
  async stop(): Promise<void> {
    this.stopped = true
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = undefined
    }
    try {
      await this.client.disconnect()
    } catch (error) {
      this.logger.warn(`[habibih-bailys-zapo] gagal disconnect: ${errorMessage(error)}`)
    }
    this.emitCustom('stopped')
  }

  disconnect(): Promise<void> {
    return this.stop()
  }

  /** Logout permanen: perangkat di-unlink dari akun WhatsApp. */
  async logout(): Promise<void> {
    this.stopped = true
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = undefined
    }
    await this.client.logout()
  }

  send(
    jid: string | number,
    content: WaSendMessageContent,
    options?: WaSendMessageOptions
  ): Promise<WaMessagePublishResult> {
    return this.client.message.send(toJid(jid, this.options.defaultCountryCode), content, options)
  }

  /** JID akun bot sendiri (PN & LID) dari kredensial yang tersimpan. */
  getSelfJids(): string[] {
    let credentials: WaAuthCredentials | null = null
    try {
      credentials = this.client.getCredentials()
    } catch {
      credentials = null
    }
    const out = new Set<string>()
    for (const jid of [credentials?.meJid, credentials?.meLid]) {
      if (jid) out.add(stripDevice(jid))
    }
    return [...out]
  }

  /**
   * Follow satu atau beberapa saluran WhatsApp (newsletter) dengan akun bot.
   * Mengembalikan daftar JID saluran yang sudah di-follow. ID yang sudah
   * di-follow sebelumnya tidak dikirim ulang ke server.
   */
  async followChannel(
    channel: string | number | readonly (string | number)[]
  ): Promise<string[]> {
    const list: readonly (string | number)[] = Array.isArray(channel) ? channel : [channel]
    const unique = [...new Set(list.map((item) => toChannelJid(item)))]
    const followed: string[] = []
    for (const jid of unique) {
      await this.followOne(jid)
      followed.push(jid)
    }
    return followed
  }

  private followOne(jid: string): Promise<void> {
    if (this.followedChannels.has(jid)) return Promise.resolve()
    const pending = this.followInFlight.get(jid)
    if (pending) return pending
    const task = (async () => {
      try {
        await this.client.newsletter.follow(jid)
        this.followedChannels.add(jid)
        this.emitCustom('channel_followed', { channelJid: jid })
      } finally {
        this.followInFlight.delete(jid)
      }
    })()
    this.followInFlight.set(jid, task)
    return task
  }

  private async followConfiguredChannels(): Promise<void> {
    for (const jid of this.options.followChannels) {
      try {
        await this.followOne(jid)
      } catch (error) {
        this.reportError(error, { phase: 'follow_channel' })
      }
    }
  }

  isOwner(...jids: readonly (string | undefined)[]): boolean {
    if (this.ownerJids.size === 0) return false
    for (const jid of jids) {
      if (jid && this.ownerJids.has(stripDevice(jid))) return true
    }
    return false
  }

  async getGroupMetadata(groupJid: string, refresh = false): Promise<WaGroupMetadata | null> {
    const bare = stripDevice(groupJid)
    const now = Date.now()
    const cached = this.groupCache.get(bare)
    if (!refresh && cached && cached.expiresAt > now) return cached.meta
    try {
      const meta = await this.client.group.queryGroupMetadata(bare)
      if (this.groupCache.size > 500) this.groupCache.clear()
      this.groupCache.set(bare, { meta, expiresAt: now + GROUP_CACHE_TTL_MS })
      return meta
    } catch (error) {
      this.logger.warn(`[habibih-bailys-zapo] gagal ambil metadata grup: ${errorMessage(error)}`)
      return cached?.meta ?? null
    }
  }

  private attachClientHandlers(): void {
    this.client.on('message', (event) => {
      void this.handleIncoming(event)
    })

    this.client.on('auth_qr', ({ qr, ttlMs }) => {
      this.emitCustom('qr', { qr, ttlMs })
      if (this.options.pairing.phoneNumber) return
      if (this.options.pairing.showQR && !this.options.silent) {
        console.log('\nScan QR berikut di WhatsApp → Perangkat Tertaut → Tautkan Perangkat:\n')
        qrcodeTerminal.generate(qr, { small: true })
        console.log(`QR berlaku ±${Math.ceil(ttlMs / 1000)} detik\n`)
      }
    })

    this.client.on('auth_pairing_required', ({ forceManual }) => {
      void this.requestPairingCode(forceManual)
    })

    this.client.on('auth_pairing_code', ({ code }) => {
      this.handlePairingCode(code)
    })

    this.client.on('auth_paired', ({ credentials }) => {
      this.pairingCodeRequested = false
      this.lastPairingCode = undefined
      this.emitCustom('paired', { credentials })
      void this.runClientHook('onPaired', { credentials })
    })

    this.client.on('connection', (event) => {
      this.handleConnection(event)
    })

    this.client.on('group', (event) => {
      void this.runClientHook('onGroup', event)
    })
  }

  private async requestPairingCode(forceManual: boolean): Promise<void> {
    const phoneNumber = this.options.pairing.phoneNumber
    if (!phoneNumber) return
    if (this.pairingCodeRequested && !forceManual) return
    this.pairingCodeRequested = true
    try {
      const code = await this.client.auth.requestPairingCode(phoneNumber)
      if (typeof code === 'string' && code) this.handlePairingCode(code)
    } catch (error) {
      this.pairingCodeRequested = false
      this.reportError(error, { phase: 'pairing' })
    }
  }

  private handlePairingCode(code: string): void {
    const now = Date.now()
    if (
      this.lastPairingCode &&
      this.lastPairingCode.code === code &&
      now - this.lastPairingCode.at < LAST_PAIRING_CODE_DEDUPE_MS
    ) {
      return
    }
    this.lastPairingCode = { code, at: now }
    this.emitCustom('pairing_code', { code })
    if (this.options.pairing.showCode && !this.options.silent) {
      const formatted = code.match(/.{1,4}/g)?.join('-') ?? code
      console.log(`\nKode pairing: ${formatted}`)
      console.log(
        'Buka WhatsApp → Perangkat Tertaut → Tautkan dengan nomor telepon, lalu masukkan kode di atas.\n'
      )
    }
  }

  private handleConnection(event: WaConnectionEvent): void {
    if (event.status === 'open') {
      this.reconnectAttempts = 0
      this.reconnecting = false
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer)
        this.reconnectTimer = undefined
      }
      let credentials: WaAuthCredentials | null = null
      try {
        credentials = this.client.getCredentials()
      } catch {
        credentials = null
      }
      this.emitCustom('ready', { credentials, meJid: credentials?.meJid ?? null })
      void this.runClientHook('onConnected', {
        isNewLogin: event.isNewLogin,
        meJid: credentials?.meJid ?? null
      })
      if (this.options.followChannels.length > 0) void this.followConfiguredChannels()
      return
    }

    if (this.stopped) return

    if (event.isLogout || NO_RECONNECT_REASONS.has(event.reason)) {
      const detail = event.isLogout ? 'perangkat di-unlink / logout' : event.reason
      this.logger.warn(`[habibih-bailys-zapo] koneksi berhenti, tidak reconnect: ${detail}`)
      this.emitError(new Error(`Koneksi ditutup: ${detail}`), { phase: 'connection' })
      return
    }

    this.scheduleReconnect()
  }

  private scheduleReconnect(): void {
    if (!this.options.autoReconnect || this.stopped) return
    if (this.reconnectTimer || this.reconnecting) return
    if (this.reconnectAttempts >= this.options.maxReconnectAttempts) {
      this.emitError(
        new Error(`Reconnect gagal setelah ${this.reconnectAttempts} percobaan`),
        { phase: 'reconnect' }
      )
      return
    }
    const attempt = this.reconnectAttempts + 1
    this.reconnectAttempts = attempt
    const delayMs = Math.min(
      this.options.reconnectMaxDelayMs,
      this.options.reconnectBaseDelayMs * 2 ** (attempt - 1)
    )
    this.emitCustom('reconnect', { attempt, delayMs })
    this.logger.warn(
      `[habibih-bailys-zapo] reconnect dalam ${delayMs}ms (percobaan ${attempt}/${this.options.maxReconnectAttempts})`
    )
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined
      void this.reconnectNow()
    }, delayMs)
  }

  private async reconnectNow(): Promise<void> {
    if (this.stopped) return
    this.reconnecting = true
    try {
      await this.client.connect()
    } catch (error) {
      this.reconnecting = false
      this.reportError(error, { phase: 'reconnect' })
      this.scheduleReconnect()
      return
    }
    this.reconnecting = false
  }

  private async runClientHook(
    hook: 'onConnected' | 'onPaired' | 'onGroup',
    ...args: unknown[]
  ): Promise<void> {
    for (const plugin of this.pluginList) {
      const fn = plugin.hooks[hook] as ((...a: unknown[]) => unknown) | undefined
      if (typeof fn !== 'function') continue
      try {
        await fn(...args)
      } catch (error) {
        this.reportError(error, {
          phase: `plugin:${plugin.name}:${hook}`
        })
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Pemrosesan pesan masuk
  // ---------------------------------------------------------------------------

  private async handleIncoming(event: WaIncomingMessageEvent): Promise<void> {
    if (!this.options.handleOwnMessages && event.key.fromMe) return
    let ctx: BotContextImpl | undefined
    try {
      ctx = new BotContextImpl(this, event)
      if (this.options.readReceipts) {
        try {
          await ctx.markRead()
        } catch (error) {
          this.logger.warn(`[habibih-bailys-zapo] gagal kirim read receipt: ${errorMessage(error)}`)
        }
      }

      const parse = this.parseCommand(ctx)
      if (parse.kind === 'command') {
        ctx.setCommand(parse.prefix, parse.command.name, parse.args)
      }
      const currentCtx = ctx

      const dispatch = async (): Promise<void> => {
        for (const plugin of this.pluginList) {
          const hook = plugin.hooks.onMessage
          if (!hook) continue
          try {
            await hook(currentCtx)
          } catch (error) {
            this.reportError(error, {
              phase: `plugin:${plugin.name}:onMessage`,
              ctx: currentCtx
            })
          }
        }

        if (currentCtx.button) {
          const button = currentCtx.button
          this.emitCustom('button', currentCtx, button)
          for (const plugin of this.pluginList) {
            const hook = plugin.hooks.onButton
            if (!hook) continue
            try {
              await hook(currentCtx, button)
            } catch (error) {
              this.reportError(error, {
                phase: `plugin:${plugin.name}:onButton`,
                ctx: currentCtx
              })
            }
          }
        }

        if (parse.kind === 'command') {
          await this.runCommand(currentCtx, parse.command)
        } else if (parse.kind === 'unknown' && this.options.onUnknownCommand === 'reply') {
          await currentCtx.reply(
            formatTemplate(this.options.messages.unknownCommand, { command: parse.name })
          )
        }
      }

      await this.runMiddlewares(currentCtx, dispatch)
    } catch (error) {
      this.reportError(error, { phase: 'message', ctx })
    }
  }

  private async runMiddlewares(ctx: BotContext, final: () => Promise<void>): Promise<void> {
    let index = -1
    const run = async (position: number): Promise<void> => {
      if (position <= index) throw new Error('next() dipanggil lebih dari sekali dalam middleware')
      index = position
      if (position === this.middlewares.length) {
        await final()
        return
      }
      const middleware = this.middlewares[position]!
      await middleware(ctx, () => run(position + 1))
    }
    await run(0)
  }

  private parseCommand(ctx: BotContextImpl): ParseResult {
    const rawText = ctx.text !== '' && !ctx.button ? ctx.text.trim() : this.rawTextOf(ctx)
    if (rawText) {
      const parsed = this.parseTextCommand(rawText)
      if (parsed.kind !== 'none') return parsed
    }
    const buttonId = ctx.button?.id?.trim()
    if (buttonId) {
      const stripped = this.stripPrefix(buttonId)
      if (stripped) {
        const command = this.findByToken(stripped.rest)
        if (command) {
          return {
            kind: 'command',
            prefix: stripped.prefix,
            command: command.command,
            args: command.args,
            viaButton: true
          }
        }
      } else {
        // Tombol boleh memakai id tanpa prefix (mis. id: 'ping').
        const command = this.findByToken(buttonId)
        if (command) {
          return {
            kind: 'command',
            command: command.command,
            args: command.args,
            viaButton: true
          }
        }
      }
    }
    return { kind: 'none' }
  }

  private rawTextOf(ctx: BotContextImpl): string {
    // ctx.text bisa berisi judul tombol bila pesan hanya jawaban tombol;
    // untuk routing kita hanya ingin teks asli yang diketik pengguna.
    const message = ctx.message
    if (!message) return ''
    const fromConversation = message.conversation
    if (typeof fromConversation === 'string' && fromConversation.trim()) return fromConversation.trim()
    const extended = message.extendedTextMessage?.text
    if (typeof extended === 'string' && extended.trim()) return extended.trim()
    const caption =
      message.imageMessage?.caption ??
      message.videoMessage?.caption ??
      message.ptvMessage?.caption ??
      message.documentMessage?.caption
    return typeof caption === 'string' ? caption.trim() : ''
  }

  private parseTextCommand(text: string): ParseResult {
    const stripped = this.stripPrefix(text)
    if (stripped) {
      const found = this.findByToken(stripped.rest)
      if (found) {
        return {
          kind: 'command',
          prefix: stripped.prefix,
          command: found.command,
          args: found.args,
          viaButton: false
        }
      }
      return { kind: 'unknown', prefix: stripped.prefix, name: stripped.rest.split(/\s+/)[0] ?? '' }
    }
    if (this.options.allowWithoutPrefix) {
      const found = this.findByToken(text)
      if (found) {
        return {
          kind: 'command',
          command: found.command,
          args: found.args,
          viaButton: false
        }
      }
    }
    return { kind: 'none' }
  }

  private stripPrefix(text: string): { prefix: string; rest: string } | undefined {
    for (const prefix of this.options.prefix) {
      if (text.startsWith(prefix)) {
        const rest = text.slice(prefix.length).trim()
        if (rest) return { prefix, rest }
      }
    }
    return undefined
  }

  private findByToken(
    rest: string
  ): { command: RegisteredCommand; args: string[] } | undefined {
    const tokens = rest.split(/\s+/).filter(Boolean)
    const token = tokens[0]
    if (!token) return undefined
    const command = this.commandIndex.get(token.toLowerCase())
    if (!command) return undefined
    return { command, args: tokens.slice(1) }
  }

  private async runCommand(ctx: BotContextImpl, command: RegisteredCommand): Promise<void> {
    const messages = this.options.messages

    if (command.ownerOnly && !ctx.isOwner()) {
      await ctx.reply(messages.ownerOnly)
      return
    }
    if (command.groupOnly && !ctx.isGroup) {
      await ctx.reply(messages.groupOnly)
      return
    }
    if (command.privateOnly && ctx.isGroup) {
      await ctx.reply(messages.privateOnly)
      return
    }
    if (command.adminOnly && (!ctx.isGroup || !(await ctx.isGroupAdmin()))) {
      await ctx.reply(messages.adminOnly)
      return
    }
    if (command.botAdminOnly && (!ctx.isGroup || !(await ctx.isBotGroupAdmin()))) {
      await ctx.reply(messages.botAdminOnly)
      return
    }

    const cooldownMs = command.cooldownMs ?? this.options.cooldownMs
    if (cooldownMs > 0) {
      const key = `${command.name}:${stripDevice(ctx.senderJid)}`
      const now = Date.now()
      const until = this.cooldowns.get(key)
      if (until && until > now) {
        const seconds = Math.max(1, Math.ceil((until - now) / 1000))
        await ctx.reply(formatTemplate(messages.cooldown, { seconds }))
        return
      }
      this.cooldowns.set(key, now + cooldownMs)
      if (this.cooldowns.size > 1_000) {
        for (const [entryKey, expiry] of this.cooldowns) {
          if (expiry <= now) this.cooldowns.delete(entryKey)
        }
      }
    }

    if (this.options.typingIndicator) {
      try {
        await ctx.typing('composing')
      } catch {
        // indikator mengetik opsional; kegagalan tidak boleh menghentikan perintah
      }
    }

    this.emitCustom('command', ctx, command)
    try {
      await command.handler(ctx)
    } catch (error) {
      this.reportError(error, { phase: 'command', ctx, command })
      if (this.options.replyOnError) {
        try {
          await ctx.reply(messages.error)
        } catch {
          // abaikan kegagalan kirim pesan error
        }
      }
    } finally {
      if (this.options.typingIndicator) {
        void ctx.typing('paused').catch(() => undefined)
      }
    }
  }

  private reportError(
    error: unknown,
    info: { phase: string; ctx?: BotContext; command?: RegisteredCommand }
  ): void {
    this.logger.error(`[habibih-bailys-zapo] ${info.phase}: ${errorMessage(error)}`)
    this.emitError(error, { phase: info.phase, ctx: info.ctx })
    if (info.phase === 'command' || info.phase === 'message' || info.command) {
      this.emitCustom('command_error', error, {
        phase: info.phase,
        command: info.command,
        ctx: info.ctx
      })
    }
  }
}

/** Buat instance bot baru. */
export function createBot(options: BotOptions = {}): ZapoBot {
  return new ZapoBot(options)
}
