import { getContextInfo, unwrapMessage, type Proto } from 'zapo-js'
import type { MediaInfo, NormalizedMessageType, QuotedMessage } from './types.js'

/** Buka semua lapis envelope (ephemeral, view-once, deviceSent, dll). */
export function unwrapIncoming(message: Proto.IMessage | null | undefined): Proto.IMessage | undefined {
  if (!message) return undefined
  return unwrapMessage(message)
}

/** Ambil teks dari pesan (conversation, extended text, atau caption media). */
export function extractText(message: Proto.IMessage | null | undefined): string {
  const m = unwrapIncoming(message)
  if (!m) return ''
  const candidates: unknown[] = [
    m.conversation,
    m.extendedTextMessage?.text,
    m.imageMessage?.caption,
    m.videoMessage?.caption,
    m.ptvMessage?.caption,
    m.documentMessage?.caption
  ]
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.length > 0) return candidate
  }
  return ''
}

function toNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'bigint') return Number(value)
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value)
  return undefined
}

function toText(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

/** Tentukan jenis konten pesan setelah envelope dibuka. */
export function getMessageType(message: Proto.IMessage | null | undefined): NormalizedMessageType {
  const m = unwrapIncoming(message)
  if (!m) return 'unknown'

  if (
    m.interactiveResponseMessage ||
    m.listResponseMessage ||
    m.buttonsResponseMessage ||
    m.templateButtonReplyMessage
  ) {
    return 'interactive'
  }
  if (m.conversation || m.extendedTextMessage) return 'text'
  if (m.imageMessage) return 'image'
  if (m.videoMessage || m.ptvMessage) return 'video'
  if (m.audioMessage) return 'audio'
  if (m.documentMessage) return 'document'
  if (m.stickerMessage) return 'sticker'
  if (m.locationMessage || m.liveLocationMessage) return 'location'
  if (m.contactMessage || m.contactsArrayMessage) return 'contact'
  if (m.pollCreationMessage || m.pollCreationMessageV2 || m.pollCreationMessageV3) return 'poll'
  if (m.reactionMessage) return 'reaction'
  if (m.protocolMessage) return 'protocol'
  return 'unknown'
}

/** Info media untuk pesan gambar/video/audio/dokumen/stiker. */
export function getMediaInfo(message: Proto.IMessage | null | undefined): MediaInfo | undefined {
  const m = unwrapIncoming(message)
  if (!m) return undefined
  if (m.imageMessage) {
    const media = m.imageMessage
    return {
      type: 'image',
      mimetype: toText(media.mimetype),
      caption: toText(media.caption),
      sizeBytes: toNumber(media.fileLength)
    }
  }
  if (m.videoMessage || m.ptvMessage) {
    const media = m.videoMessage ?? m.ptvMessage
    if (!media) return undefined
    return {
      type: 'video',
      mimetype: toText(media.mimetype),
      caption: toText(media.caption),
      seconds: toNumber(media.seconds),
      sizeBytes: toNumber(media.fileLength)
    }
  }
  if (m.audioMessage) {
    const media = m.audioMessage
    return {
      type: 'audio',
      mimetype: toText(media.mimetype),
      seconds: toNumber(media.seconds),
      sizeBytes: toNumber(media.fileLength)
    }
  }
  if (m.documentMessage) {
    const media = m.documentMessage
    return {
      type: 'document',
      mimetype: toText(media.mimetype),
      caption: toText(media.caption),
      fileName: toText(media.fileName) ?? toText(media.title),
      sizeBytes: toNumber(media.fileLength)
    }
  }
  if (m.stickerMessage) {
    return { type: 'sticker', mimetype: toText(m.stickerMessage.mimetype) }
  }
  return undefined
}

/** Ambil contextInfo (quote, mention, dll) dari pesan setelah envelope dibuka. */
export function getIncomingContextInfo(
  message: Proto.IMessage | null | undefined
): Proto.IContextInfo | null {
  const m = unwrapIncoming(message)
  if (!m) return null
  try {
    return getContextInfo(m)
  } catch {
    return null
  }
}

/** Daftar JID yang di-mention di pesan. */
export function getMentionedJids(message: Proto.IMessage | null | undefined): string[] {
  const info = getIncomingContextInfo(message)
  const mentioned = info?.mentionedJid
  if (!Array.isArray(mentioned)) return []
  return mentioned.filter((jid): jid is string => typeof jid === 'string' && jid.length > 0)
}

/** Info pesan yang sedang di-quote/dibalas, bila ada. */
export function getQuotedMessage(
  message: Proto.IMessage | null | undefined,
  chatJid?: string
): QuotedMessage | undefined {
  const info = getIncomingContextInfo(message)
  if (!info?.quotedMessage) return undefined
  const quoted = info.quotedMessage as Proto.IMessage
  return {
    message: quoted,
    type: getMessageType(quoted),
    text: extractText(quoted),
    senderJid: info.participant ?? undefined,
    id: info.stanzaId ?? undefined
  }
}

/** Ringkas informasi pesan untuk logging/debug. */
export function describeMessage(message: Proto.IMessage | null | undefined): {
  type: NormalizedMessageType
  text: string
  media?: MediaInfo
} {
  const type = getMessageType(message)
  const text = extractText(message)
  const media = getMediaInfo(message)
  return media ? { type, text, media } : { type, text }
}
