import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'
import { vi } from 'vitest'
import type {
  Logger,
  Proto,
  WaAuthCredentials,
  WaClient,
  WaGroupMetadata,
  WaIncomingMessageEvent,
  WaIncomingMessageKey,
  WaMessagePublishResult
} from 'zapo-js'

const noop = (): void => undefined
export const silentLogger: Logger = {
  level: 'error',
  trace: noop,
  debug: noop,
  info: noop,
  warn: noop,
  error: noop,
  child: () => silentLogger
}

let counter = 0

export interface FakeSend {
  readonly to: string
  readonly content: unknown
  readonly options: Record<string, unknown> | undefined
}

export interface FakeCredentials {
  readonly meJid?: string
  readonly meLid?: string
}

/**
 * WaClient palsu untuk test: merekam semua panggilan dan memungkinkan test
 * memicu event Zapo secara manual lewat `emit`.
 */
export class FakeClient extends EventEmitter {
  readonly sent: FakeSend[] = []
  readonly receipts: Array<{ target: unknown; options: unknown }> = []
  readonly chatstates: Array<{ jid: string; state: string }> = []
  readonly downloads: Array<{ source: unknown; dest?: string }> = []
  readonly groupMetadataCalls: string[] = []
  readonly followedChannels: string[] = []
  readonly requestPairingCode = vi.fn(async (_phone: string): Promise<string> => 'ABCD1234')

  connectCalls = 0
  disconnectCalls = 0
  logoutCalls = 0
  connectBehavior: (() => Promise<void>) | undefined
  followBehavior: ((jid: string) => Promise<void>) | undefined
  credentials: FakeCredentials | null = { meJid: '628999@s.whatsapp.net', meLid: '12345@lid' }
  groups: Record<string, WaGroupMetadata> = {}

  readonly auth = {
    requestPairingCode: (phone: string): Promise<string> => this.requestPairingCode(phone)
  }

  readonly message = {
    send: async (
      to: string,
      content: unknown,
      options?: Record<string, unknown>
    ): Promise<WaMessagePublishResult> => {
      this.sent.push({ to, content, options })
      return {
        id: `OUT-${this.sent.length}`,
        attempts: 1,
        ackNode: {} as never,
        ack: { refreshLid: false }
      }
    },
    sendReceipt: async (target: unknown, options?: unknown): Promise<void> => {
      this.receipts.push({ target, options })
    },
    download: async (source: unknown): Promise<Readable> => {
      this.downloads.push({ source })
      return Readable.from(['media-bytes'])
    },
    downloadToFile: async (source: unknown, dest: string): Promise<void> => {
      this.downloads.push({ source, dest })
    },
    downloadBytes: async (source: unknown): Promise<Uint8Array> => {
      this.downloads.push({ source })
      return new TextEncoder().encode('media-bytes')
    }
  }

  readonly newsletter = {
    follow: async (jid: string): Promise<void> => {
      if (this.followBehavior) await this.followBehavior(jid)
      this.followedChannels.push(jid)
    }
  }

  readonly presence = {
    sendChatstate: async (jid: string, options: { state: string }): Promise<void> => {
      this.chatstates.push({ jid, state: options.state })
    }
  }

  readonly group = {
    queryGroupMetadata: async (jid: string): Promise<WaGroupMetadata> => {
      this.groupMetadataCalls.push(jid)
      const meta = this.groups[jid]
      if (!meta) throw new Error(`grup tidak ditemukan: ${jid}`)
      return meta
    }
  }

  async connect(): Promise<void> {
    this.connectCalls += 1
    if (this.connectBehavior) await this.connectBehavior()
  }

  async disconnect(): Promise<void> {
    this.disconnectCalls += 1
  }

  async logout(): Promise<void> {
    this.logoutCalls += 1
  }

  getCredentials(): WaAuthCredentials | null {
    return this.credentials as unknown as WaAuthCredentials | null
  }

  asClient(): WaClient {
    return this as unknown as WaClient
  }
}

export function flushPromises(times = 4): Promise<void> {
  let chain = Promise.resolve()
  for (let index = 0; index < times; index += 1) {
    chain = chain.then(() => new Promise<void>((resolve) => setImmediate(resolve)))
  }
  return chain
}

export interface EventOptions {
  readonly remoteJid?: string
  readonly participant?: string
  readonly participantAlt?: string
  readonly remoteJidAlt?: string
  readonly fromMe?: boolean
  readonly id?: string
  readonly pushName?: string
  readonly message?: Proto.IMessage
  readonly timestampSeconds?: number
}

export function makeEvent(text: string, options: EventOptions = {}): WaIncomingMessageEvent {
  return makeRawEvent({ conversation: text }, options)
}

export function makeRawEvent(
  message: Proto.IMessage | undefined,
  options: EventOptions = {}
): WaIncomingMessageEvent {
  counter += 1
  const remoteJid = options.remoteJid ?? '628111111111@s.whatsapp.net'
  const isGroup = remoteJid.endsWith('@g.us')
  const key: WaIncomingMessageKey = {
    remoteJid,
    id: options.id ?? `MSG-${counter}`,
    fromMe: options.fromMe ?? false,
    ...(isGroup ? { participant: options.participant ?? '628222222222@s.whatsapp.net' } : {}),
    isGroup,
    isBroadcast: remoteJid.endsWith('@broadcast'),
    isNewsletter: remoteJid.endsWith('@newsletter'),
    senderDevice: 0,
    ...(options.participantAlt ? { participantAlt: options.participantAlt } : {}),
    ...(options.remoteJidAlt ? { remoteJidAlt: options.remoteJidAlt } : {})
  }
  return {
    key,
    ...(options.timestampSeconds !== undefined ? { timestampSeconds: options.timestampSeconds } : {}),
    ...(options.pushName !== undefined ? { pushName: options.pushName } : {}),
    ...(message ? { message } : {}),
    rawNode: {}
  } as unknown as WaIncomingMessageEvent
}

/** Event untuk jawaban tombol Native Flow (quick reply). */
export function makeQuickReplyEvent(
  id: string,
  displayText: string,
  options: EventOptions = {}
): WaIncomingMessageEvent {
  return makeRawEvent(
    {
      interactiveResponseMessage: {
        body: { text: displayText },
        nativeFlowResponseMessage: {
          name: 'quick_reply',
          paramsJson: JSON.stringify({ id, display_text: displayText }),
          version: 1
        }
      }
    } as unknown as Proto.IMessage,
    options
  )
}

/** Event untuk jawaban daftar (single_select). */
export function makeListReplyEvent(
  selectedRowId: string,
  options: EventOptions & { readonly title?: string } = {}
): WaIncomingMessageEvent {
  return makeRawEvent(
    {
      listResponseMessage: {
        title: options.title ?? 'Menu',
        singleSelectReply: { selectedRowId }
      }
    } as unknown as Proto.IMessage,
    options
  )
}

/** Event untuk jawaban tombol legacy (buttonsResponseMessage). */
export function makeLegacyButtonEvent(
  selectedButtonId: string,
  selectedDisplayText: string,
  options: EventOptions = {}
): WaIncomingMessageEvent {
  return makeRawEvent(
    {
      buttonsResponseMessage: {
        selectedButtonId,
        selectedDisplayText
      }
    } as unknown as Proto.IMessage,
    options
  )
}

export function makeGroupMetadata(
  jid: string,
  participants: Array<{ jid: string; lid?: string; phoneNumber?: string; isAdmin?: boolean; isSuperAdmin?: boolean }>
): WaGroupMetadata {
  return {
    jid,
    subject: 'Grup Test',
    restrict: false,
    announce: false,
    isParentGroup: false,
    isClosedCommunity: false,
    defaultSubgroup: false,
    participants: participants.map((participant) => ({
      jid: participant.jid,
      type: 'participant',
      isAdmin: participant.isAdmin ?? false,
      isSuperAdmin: participant.isSuperAdmin ?? false,
      ...(participant.lid ? { lid: participant.lid } : {}),
      ...(participant.phoneNumber ? { phoneNumber: participant.phoneNumber } : {})
    }))
  } as unknown as WaGroupMetadata
}
