import type { Readable } from 'node:stream'
import {
  isGroupJid,
  type Proto,
  type WaClient,
  type WaGroupMetadata,
  type WaGroupParticipant,
  type WaIncomingMessageEvent,
  type WaIncomingMessageKey,
  type WaMessagePublishResult,
  type WaSendMessageContent,
  type WaSendMessageOptions
} from 'zapo-js'
import { buildCtaUrl, buildList, buildMixed, buildQuickReply, parseButtonResponse } from './buttons.js'
import type { ZapoBot } from './bot.js'
import {
  extractText,
  getMediaInfo,
  getMentionedJids,
  getMessageType,
  getQuotedMessage,
  unwrapIncoming
} from './message.js'
import type {
  BotContext,
  ButtonResponse,
  CtaUrlInput,
  ListInput,
  MediaInfo,
  MixedInput,
  NormalizedMessageType,
  QuickReplyInput,
  QuotedMessage
} from './types.js'
import { jidUser, stripDevice } from './util.js'

function clean(jid: string | undefined): string | undefined {
  if (!jid) return undefined
  const bare = stripDevice(jid)
  return bare.length > 0 ? bare : undefined
}

function participantMatches(
  participants: readonly WaGroupParticipant[],
  jids: readonly (string | undefined)[]
): WaGroupParticipant | undefined {
  const candidates = new Set<string>()
  const candidatePhones = new Set<string>()
  for (const jid of jids) {
    const bare = clean(jid)
    if (!bare) continue
    candidates.add(bare)
    if (bare.endsWith('@s.whatsapp.net')) candidatePhones.add(jidUser(bare))
  }
  if (candidates.size === 0) return undefined

  for (const participant of participants) {
    const ids: string[] = []
    for (const value of [participant.jid, participant.lid]) {
      if (value) ids.push(stripDevice(value))
    }
    if (participant.phoneNumber) {
      const digits = participant.phoneNumber.replace(/\D+/g, '')
      if (digits) {
        ids.push(`${digits}@s.whatsapp.net`)
        if (candidatePhones.has(digits)) return participant
      }
    }
    if (ids.some((id) => candidates.has(id))) return participant
  }
  return undefined
}

/** Implementasi `BotContext` yang dibuat untuk setiap pesan masuk. */
export class BotContextImpl implements BotContext {
  readonly bot: ZapoBot
  readonly client: WaClient
  readonly event: WaIncomingMessageEvent
  readonly key: WaIncomingMessageKey
  readonly message: Proto.IMessage | undefined
  readonly type: NormalizedMessageType
  readonly text: string
  command?: string
  prefix?: string
  args: string[] = []
  readonly chatJid: string
  readonly senderJid: string
  readonly senderAltJid?: string
  readonly isGroup: boolean
  readonly isPrivate: boolean
  readonly isFromMe: boolean
  readonly pushName?: string
  readonly timestamp: number
  readonly mentionedJids: readonly string[]
  readonly quoted?: QuotedMessage
  readonly button?: ButtonResponse
  readonly media?: MediaInfo

  constructor(bot: ZapoBot, event: WaIncomingMessageEvent) {
    this.bot = bot
    this.client = bot.client
    this.event = event
    this.key = event.key

    const chatJid = clean(event.key.remoteJid) ?? event.key.remoteJid
    this.chatJid = chatJid
    this.isGroup = event.key.isGroup || isGroupJid(chatJid)
    this.isPrivate = !this.isGroup && !event.key.isBroadcast && !event.key.isNewsletter
    this.isFromMe = Boolean(event.key.fromMe)

    if (this.isGroup) {
      const participant = clean(event.key.participant)
      const participantAlt = clean(event.key.participantAlt)
      this.senderJid = participant ?? participantAlt ?? chatJid
      this.senderAltJid =
        participant && participantAlt && participantAlt !== participant
          ? participantAlt
          : undefined
    } else {
      this.senderJid = chatJid
      const alt = clean(event.key.remoteJidAlt)
      this.senderAltJid = alt && alt !== chatJid ? alt : undefined
    }

    this.message = unwrapIncoming(event.message)
    this.type = getMessageType(event.message)
    this.button = parseButtonResponse(event) ?? undefined
    const rawText = extractText(event.message)
    this.text = rawText || this.button?.title || ''
    this.pushName = event.pushName
    this.timestamp =
      typeof event.timestampSeconds === 'number'
        ? event.timestampSeconds * 1000
        : Date.now()
    this.mentionedJids = getMentionedJids(event.message)
    this.quoted = getQuotedMessage(event.message, chatJid)
    this.media = getMediaInfo(event.message)
  }

  setCommand(prefix: string | undefined, command: string, args: readonly string[]): void {
    this.prefix = prefix
    this.command = command
    this.args = [...args]
  }

  reply(
    content: WaSendMessageContent,
    options?: WaSendMessageOptions
  ): Promise<WaMessagePublishResult> {
    return this.client.message.send(this.chatJid, content, {
      ...options,
      quote: options?.quote ?? this.event
    })
  }

  replyText(text: string, options?: WaSendMessageOptions): Promise<WaMessagePublishResult> {
    return this.reply(text, options)
  }

  replyButtons(
    input: QuickReplyInput,
    options?: WaSendMessageOptions
  ): Promise<WaMessagePublishResult> {
    return this.reply(buildQuickReply(input), options)
  }

  replyList(input: ListInput, options?: WaSendMessageOptions): Promise<WaMessagePublishResult> {
    return this.reply(buildList(input), options)
  }

  replyCtaUrl(
    input: CtaUrlInput,
    options?: WaSendMessageOptions
  ): Promise<WaMessagePublishResult> {
    return this.reply(buildCtaUrl(input), options)
  }

  replyMixed(input: MixedInput, options?: WaSendMessageOptions): Promise<WaMessagePublishResult> {
    return this.reply(buildMixed(input), options)
  }

  send(
    content: WaSendMessageContent,
    options?: WaSendMessageOptions
  ): Promise<WaMessagePublishResult> {
    return this.client.message.send(this.chatJid, content, options)
  }

  react(emoji: string): Promise<WaMessagePublishResult> {
    return this.client.message.send(this.chatJid, {
      type: 'reaction',
      emoji,
      target: this.event
    })
  }

  edit(text: string): Promise<WaMessagePublishResult> {
    return this.client.message.send(this.chatJid, text, { editKey: this.event })
  }

  revoke(): Promise<WaMessagePublishResult> {
    return this.client.message.send(this.chatJid, {
      type: 'revoke',
      target: this.event
    })
  }

  markRead(): Promise<void> {
    return this.client.message.sendReceipt(this.event, { type: 'read' })
  }

  typing(state: 'composing' | 'paused' = 'composing'): Promise<void> {
    return this.client.presence.sendChatstate(this.chatJid, { state })
  }

  download(destPath: string): Promise<string>
  download(): Promise<Readable>
  async download(destPath?: string): Promise<string | Readable> {
    if (destPath) {
      await this.client.message.downloadToFile(this.event, destPath)
      return destPath
    }
    return this.client.message.download(this.event)
  }

  groupMetadata(refresh = false): Promise<WaGroupMetadata | null> {
    return this.bot.getGroupMetadata(this.chatJid, refresh)
  }

  async isGroupAdmin(jid?: string, altJid?: string): Promise<boolean> {
    if (!this.isGroup) return false
    const targetJid = jid ?? this.senderJid
    const targetAlt = altJid ?? (jid === undefined ? this.senderAltJid : undefined)
    const meta = await this.groupMetadata()
    if (!meta) return false
    const participant = participantMatches(meta.participants, [targetJid, targetAlt])
    return Boolean(participant && (participant.isAdmin || participant.isSuperAdmin))
  }

  async isBotGroupAdmin(): Promise<boolean> {
    if (!this.isGroup) return false
    const meta = await this.groupMetadata()
    if (!meta) return false
    const participant = participantMatches(meta.participants, [
      ...this.bot.getSelfJids(),
      this.key.recipientJid,
      this.key.recipientAlt
    ])
    return Boolean(participant && (participant.isAdmin || participant.isSuperAdmin))
  }

  isOwner(jid?: string, altJid?: string): boolean {
    if (jid === undefined) return this.bot.isOwner(this.senderJid, this.senderAltJid)
    return this.bot.isOwner(jid, altJid)
  }
}
