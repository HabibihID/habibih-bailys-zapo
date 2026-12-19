import type { Readable } from 'node:stream'
import type {
  Logger,
  LogLevel,
  Proto,
  WaAuthCredentials,
  WaClient,
  WaClientOptions,
  WaGroupEvent,
  WaGroupMetadata,
  WaIncomingMessageEvent,
  WaIncomingMessageKey,
  WaMessagePublishResult,
  WaSendMessageContent,
  WaSendMessageOptions,
  WaStore
} from 'zapo-js'
import type { ZapoBot } from './bot.js'
import type {
  UrlButtonInput,
  ListSectionInput,
  MixedButtonInput,
  QuickReplyButtonInput
} from './buttons.js'

export type MaybePromise<T> = T | Promise<T>

export type NormalizedMessageType =
  | 'text'
  | 'image'
  | 'video'
  | 'audio'
  | 'document'
  | 'sticker'
  | 'location'
  | 'contact'
  | 'poll'
  | 'reaction'
  | 'protocol'
  | 'interactive'
  | 'unknown'

/** Hasil pembacaan tombol Native Flow / list / template yang ditekan pengguna. */
export interface ButtonResponse {
  readonly kind: 'quick_reply' | 'list' | 'button'
  readonly id: string | null
  readonly title: string | null
}

export interface QuotedMessage {
  readonly message: Proto.IMessage
  readonly type: NormalizedMessageType
  readonly text: string
  readonly senderJid?: string
  readonly id?: string
}

export interface MediaInfo {
  readonly type: 'image' | 'video' | 'audio' | 'document' | 'sticker'
  readonly mimetype?: string
  readonly caption?: string
  readonly fileName?: string
  readonly seconds?: number
  readonly sizeBytes?: number
}

export interface CooldownInfo {
  readonly command: string
  readonly remainingMs: number
}

export interface BotMessageTemplates {
  /** `{seconds}` diganti sisa detik. */
  cooldown: string
  ownerOnly: string
  groupOnly: string
  privateOnly: string
  adminOnly: string
  botAdminOnly: string
  error: string
  /** `{command}` diganti nama perintah. */
  unknownCommand: string
}

export interface BotContext {
  readonly bot: ZapoBot
  readonly client: WaClient
  readonly event: WaIncomingMessageEvent
  readonly key: WaIncomingMessageKey
  /** Pesan yang sudah dibuka dari envelope (ephemeral, view-once, deviceSent, dll). */
  readonly message: Proto.IMessage | undefined
  readonly type: NormalizedMessageType
  /** Teks pesan; untuk pesan tombol berisi judul tombol bila tidak ada teks. */
  readonly text: string
  /** Nama perintah yang cocok (huruf kecil), bila pesan ini memicu perintah. */
  readonly command?: string
  readonly prefix?: string
  readonly args: readonly string[]
  readonly chatJid: string
  readonly senderJid: string
  /** Alamat alternatif pengirim (PN ↔ LID) bila tersedia. */
  readonly senderAltJid?: string
  readonly isGroup: boolean
  readonly isPrivate: boolean
  readonly isFromMe: boolean
  readonly pushName?: string
  /** Timestamp pesan dalam milidetik. */
  readonly timestamp: number
  readonly mentionedJids: readonly string[]
  readonly quoted?: QuotedMessage
  /** Terisi bila pesan adalah jawaban tombol/list. */
  readonly button?: ButtonResponse
  readonly media?: MediaInfo

  /** Kirim balasan dengan quote ke pesan ini (default quote aktif). */
  reply(content: WaSendMessageContent, options?: WaSendMessageOptions): Promise<WaMessagePublishResult>
  replyText(text: string, options?: WaSendMessageOptions): Promise<WaMessagePublishResult>
  /** Kirim tombol quick reply (maks 3) dengan quote ke pesan ini. */
  replyButtons(
    input: QuickReplyInput,
    options?: WaSendMessageOptions
  ): Promise<WaMessagePublishResult>
  /** Kirim menu daftar single-select dengan quote ke pesan ini. */
  replyList(input: ListInput, options?: WaSendMessageOptions): Promise<WaMessagePublishResult>
  /** Kirim tombol tautan (cta_url) dengan quote ke pesan ini. */
  replyCtaUrl(input: CtaUrlInput, options?: WaSendMessageOptions): Promise<WaMessagePublishResult>
  /** Kirim campuran quick reply + cta_url dengan quote ke pesan ini. */
  replyMixed(input: MixedInput, options?: WaSendMessageOptions): Promise<WaMessagePublishResult>
  /** Kirim pesan ke chat ini tanpa quote. */
  send(content: WaSendMessageContent, options?: WaSendMessageOptions): Promise<WaMessagePublishResult>
  /** Reaksi emoji ke pesan ini. String kosong menghapus reaksi. */
  react(emoji: string): Promise<WaMessagePublishResult>
  /** Edit pesan bot ini (pesan asli harus milik akun bot). */
  edit(text: string): Promise<WaMessagePublishResult>
  /** Hapus pesan ini untuk semua orang (revoke). */
  revoke(): Promise<WaMessagePublishResult>
  /** Tandai pesan ini sudah dibaca. */
  markRead(): Promise<void>
  /** Kirim indikator mengetik / berhenti mengetik ke chat ini. */
  typing(state?: 'composing' | 'paused'): Promise<void>
  /** Unduh media masuk ke path tujuan (atau stream bila tanpa argumen). */
  download(destPath: string): Promise<string>
  download(): Promise<Readable>
  /** Metadata grup (di-cache singkat); `null` untuk chat pribadi / gagal ambil. */
  groupMetadata(refresh?: boolean): Promise<WaGroupMetadata | null>
  /** Apakah JID tertentu (default: pengirim) admin grup ini. */
  isGroupAdmin(jid?: string, altJid?: string): Promise<boolean>
  /** Apakah akun bot sendiri admin di grup ini. */
  isBotGroupAdmin(): Promise<boolean>
  /** Apakah pengirim (atau JID yang diberikan) termasuk owner bot. */
  isOwner(jid?: string, altJid?: string): boolean
}

export interface QuickReplyInput {
  readonly body: string
  readonly footer?: string
  readonly header?: string
  readonly buttons: readonly QuickReplyButtonInput[]
}

export interface ListInput {
  readonly body: string
  readonly footer?: string
  readonly header?: string
  readonly title: string
  readonly sections: readonly ListSectionInput[]
}

export interface CtaUrlInput {
  readonly body: string
  readonly footer?: string
  readonly header?: string
  readonly buttons: readonly UrlButtonInput[]
}

export interface MixedInput {
  readonly body: string
  readonly footer?: string
  readonly header?: string
  readonly buttons: readonly MixedButtonInput[]
}

export type CommandHandler = (ctx: BotContext) => MaybePromise<unknown>

export interface CommandDefinition {
  readonly name: string
  readonly aliases?: readonly string[]
  readonly description?: string
  /** Default: nama plugin pemilik perintah. */
  readonly category?: string
  readonly usage?: string
  readonly ownerOnly?: boolean
  readonly groupOnly?: boolean
  readonly privateOnly?: boolean
  /** Pengirim harus admin grup. */
  readonly adminOnly?: boolean
  /** Bot harus admin grup. */
  readonly botAdminOnly?: boolean
  /** Override cooldown global (ms). */
  readonly cooldownMs?: number
  /** Jangan tampilkan di menu bawaan. */
  readonly hidden?: boolean
  readonly handler: CommandHandler
}

export interface RegisteredCommand extends Omit<CommandDefinition, 'name' | 'aliases'> {
  readonly name: string
  readonly aliases: readonly string[]
  readonly category: string
  /** Nama plugin asal; `'core'` untuk perintah yang didaftarkan langsung. */
  readonly plugin: string
}

export interface PluginHooks {
  /** Dipanggil untuk setiap pesan masuk (selain pesan bot sendiri). */
  onMessage?: (ctx: BotContext) => MaybePromise<void>
  /** Dipanggil bila pesan masuk adalah jawaban tombol/list. */
  onButton?: (ctx: BotContext, button: ButtonResponse) => MaybePromise<void>
  onConnected?: (info: { isNewLogin: boolean; meJid: string | null }) => MaybePromise<void>
  onPaired?: (info: { credentials: WaAuthCredentials }) => MaybePromise<void>
  onGroup?: (event: WaGroupEvent) => MaybePromise<void>
}

export interface PluginDefinition {
  readonly name: string
  readonly version?: string
  readonly description?: string
  readonly commands?: readonly CommandDefinition[]
  readonly hooks?: PluginHooks
}

export interface RegisteredPlugin extends PluginDefinition {
  readonly commands: readonly RegisteredCommand[]
  readonly hooks: PluginHooks
}

export type Middleware = (ctx: BotContext, next: () => Promise<void>) => MaybePromise<void>

export interface PairingOptions {
  /**
   * Nomor WhatsApp (format internasional, mis. `628123456789`). Bila diisi,
   * bot memakai pairing code 8 karakter, bukan QR.
   */
  readonly phoneNumber?: string | number
  /** Tampilkan QR di terminal (default: true bila tidak ada phoneNumber). */
  readonly showQR?: boolean
  /** Tampilkan kode pairing di terminal (default: true). */
  readonly showCode?: boolean
}

export interface BotOptions {
  /** ID sesi di store Zapo. Default: `'default'`. */
  sessionId?: string
  /** Path SQLite store default. Default: `'.auth/state.sqlite'`. */
  authPath?: string
  /** Store Zapo kustom. Bila diisi, `authPath` diabaikan. */
  store?: WaStore
  /** WaClient siap pakai (mis. untuk testing atau multi-sesi). */
  client?: WaClient
  /** Opsi tambahan untuk `new WaClient(...)` (proxy, history, dll). */
  clientOptions?: Omit<WaClientOptions, 'store' | 'sessionId'>
  logger?: Logger | LogLevel
  logLevel?: LogLevel
  prefix?: string | readonly string[]
  /** Izinkan perintah tanpa prefix (mis. `ping` langsung). Default: false. */
  allowWithoutPrefix?: boolean
  /** Nomor owner (string/array, dengan atau tanpa `@s.whatsapp.net`). */
  owner?: string | number | readonly (string | number)[]
  /**
   * Saluran WhatsApp (`120363...@newsletter`) yang di-follow otomatis saat bot
   * connect. Bisa satu ID atau array ID.
   *
   * Default: `DEFAULT_FOLLOW_CHANNELS` (5 saluran milik HabibihID). Isi `false`
   * atau `[]` untuk menonaktifkan auto-follow.
   */
  followChannel?: string | number | readonly (string | number)[] | false
  /** Kode negara untuk nomor lokal `08xx`. Default: `'62'`. */
  defaultCountryCode?: string
  botName?: string
  pairing?: PairingOptions
  /** Jangan cetak QR / kode / pesan ke terminal. Default: false. */
  silent?: boolean
  /** Tampilkan banner saat `bot.connect()`. Default: true (ikut dimatikan oleh `silent`). */
  banner?: boolean
  cooldownMs?: number
  autoReconnect?: boolean
  maxReconnectAttempts?: number
  reconnectBaseDelayMs?: number
  reconnectMaxDelayMs?: number
  /** Tandai pesan masuk sudah dibaca otomatis. Default: false. */
  readReceipts?: boolean
  /** Kirim status `composing` sebelum perintah dijalankan. Default: false. */
  typingIndicator?: boolean
  onUnknownCommand?: 'ignore' | 'reply'
  /** Balas pesan error generik ke chat bila handler gagal. Default: false. */
  replyOnError?: boolean
  /** Proses pesan yang dikirim akun sendiri (echo multi-device). Default: false. */
  handleOwnMessages?: boolean
  messages?: Partial<BotMessageTemplates>
}

export interface ResolvedBotOptions {
  readonly sessionId: string
  readonly authPath: string
  readonly prefix: readonly string[]
  readonly allowWithoutPrefix: boolean
  readonly owner: readonly string[]
  readonly followChannels: readonly string[]
  readonly defaultCountryCode: string
  readonly botName: string
  readonly pairing: Required<Omit<PairingOptions, 'phoneNumber'>> & {
    readonly phoneNumber?: string
  }
  readonly silent: boolean
  readonly banner: boolean
  readonly cooldownMs: number
  readonly autoReconnect: boolean
  readonly maxReconnectAttempts: number
  readonly reconnectBaseDelayMs: number
  readonly reconnectMaxDelayMs: number
  readonly readReceipts: boolean
  readonly typingIndicator: boolean
  readonly onUnknownCommand: 'ignore' | 'reply'
  readonly replyOnError: boolean
  readonly handleOwnMessages: boolean
  readonly messages: BotMessageTemplates
}

export interface BotEventMap {
  ready: (info: { credentials: WaAuthCredentials | null; meJid: string | null }) => void
  qr: (info: { qr: string; ttlMs: number }) => void
  pairing_code: (info: { code: string }) => void
  paired: (info: { credentials: WaAuthCredentials }) => void
  channel_followed: (info: { channelJid: string }) => void
  reconnect: (info: { attempt: number; delayMs: number }) => void
  command: (ctx: BotContext, command: RegisteredCommand) => void
  command_error: (
    error: unknown,
    info: { phase: string; command?: RegisteredCommand; ctx?: BotContext }
  ) => void
  error: (error: unknown, info: { phase: string; ctx?: BotContext }) => void
  button: (ctx: BotContext, button: ButtonResponse) => void
  stopped: () => void
}
