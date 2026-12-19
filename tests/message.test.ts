import { describe, expect, it } from 'vitest'
import type { Proto } from 'zapo-js'
import { parseButtonResponse } from '../src/buttons.js'
import {
  describeMessage,
  extractText,
  getMediaInfo,
  getMentionedJids,
  getMessageType,
  getQuotedMessage,
  unwrapIncoming
} from '../src/message.js'
import { makeEvent, makeQuickReplyEvent } from './helpers/fake-client.js'

function msg(value: Record<string, unknown>): Proto.IMessage {
  return value as unknown as Proto.IMessage
}

describe('message helpers', () => {
  it('extractText membaca conversation, extended text, dan caption media', () => {
    expect(extractText(msg({ conversation: 'halo' }))).toBe('halo')
    expect(extractText(msg({ extendedTextMessage: { text: 'halo juga' } }))).toBe('halo juga')
    expect(extractText(msg({ imageMessage: { caption: 'foto' } }))).toBe('foto')
    expect(extractText(msg({ videoMessage: { caption: 'video' } }))).toBe('video')
    expect(extractText(msg({ documentMessage: { caption: 'dok' } }))).toBe('dok')
    expect(extractText(msg({}))).toBe('')
    expect(extractText(undefined)).toBe('')
  })

  it('unwrapIncoming & extractText membuka envelope ephemeral/viewOnce/deviceSent', () => {
    const inner = msg({ extendedTextMessage: { text: 'rahasia' } })
    expect(unwrapIncoming(msg({ ephemeralMessage: { message: inner } }))).toEqual(inner)
    expect(extractText(msg({ viewOnceMessageV2: { message: msg({ imageMessage: { caption: 'sekali' } }) } }))).toBe('sekali')
    expect(extractText(msg({ deviceSentMessage: { message: msg({ conversation: 'sync' }) } }))).toBe('sync')
    expect(unwrapIncoming(undefined)).toBeUndefined()
  })

  it('getMessageType mendeteksi jenis pesan', () => {
    expect(getMessageType(msg({ conversation: 'x' }))).toBe('text')
    expect(getMessageType(msg({ imageMessage: {} }))).toBe('image')
    expect(getMessageType(msg({ videoMessage: {} }))).toBe('video')
    expect(getMessageType(msg({ ptvMessage: {} }))).toBe('video')
    expect(getMessageType(msg({ audioMessage: {} }))).toBe('audio')
    expect(getMessageType(msg({ documentMessage: {} }))).toBe('document')
    expect(getMessageType(msg({ stickerMessage: {} }))).toBe('sticker')
    expect(getMessageType(msg({ locationMessage: {} }))).toBe('location')
    expect(getMessageType(msg({ contactMessage: {} }))).toBe('contact')
    expect(getMessageType(msg({ pollCreationMessage: {} }))).toBe('poll')
    expect(getMessageType(msg({ reactionMessage: {} }))).toBe('reaction')
    expect(getMessageType(msg({ protocolMessage: {} }))).toBe('protocol')
    expect(getMessageType(msg({ interactiveResponseMessage: {} }))).toBe('interactive')
    expect(getMessageType(msg({ listResponseMessage: {} }))).toBe('interactive')
    expect(getMessageType(msg({}))).toBe('unknown')
    expect(getMessageType(undefined)).toBe('unknown')
  })

  it('getMediaInfo mengembalikan metadata media', () => {
    expect(
      getMediaInfo(
        msg({
          imageMessage: { mimetype: 'image/jpeg', caption: 'cap', fileLength: 1234 }
        })
      )
    ).toEqual({ type: 'image', mimetype: 'image/jpeg', caption: 'cap', sizeBytes: 1234 })

    expect(
      getMediaInfo(
        msg({
          documentMessage: { mimetype: 'application/pdf', fileName: 'a.pdf', fileLength: '99' }
        })
      )
    ).toEqual({
      type: 'document',
      mimetype: 'application/pdf',
      caption: undefined,
      fileName: 'a.pdf',
      sizeBytes: 99
    })

    expect(getMediaInfo(msg({ videoMessage: { seconds: 12, mimetype: 'video/mp4' } }))).toEqual({
      type: 'video',
      mimetype: 'video/mp4',
      caption: undefined,
      seconds: 12,
      sizeBytes: undefined
    })
    expect(getMediaInfo(msg({ stickerMessage: { mimetype: 'image/webp' } }))).toEqual({
      type: 'sticker',
      mimetype: 'image/webp'
    })
    expect(getMediaInfo(msg({ conversation: 'x' }))).toBeUndefined()
    expect(getMediaInfo(undefined)).toBeUndefined()
  })

  it('getMentionedJids & getQuotedMessage membaca contextInfo', () => {
    const message = msg({
      extendedTextMessage: {
        text: 'balas @628123',
        contextInfo: {
          stanzaId: 'QUOTED-1',
          participant: '628123@s.whatsapp.net',
          mentionedJid: ['628123@s.whatsapp.net', '628456@s.whatsapp.net'],
          quotedMessage: msg({ conversation: 'pesan lama' })
        }
      }
    })
    expect(getMentionedJids(message)).toEqual(['628123@s.whatsapp.net', '628456@s.whatsapp.net'])
    const quoted = getQuotedMessage(message)
    expect(quoted).toEqual({
      message: msg({ conversation: 'pesan lama' }),
      type: 'text',
      text: 'pesan lama',
      senderJid: '628123@s.whatsapp.net',
      id: 'QUOTED-1'
    })
    expect(getQuotedMessage(msg({ conversation: 'tanpa quote' }))).toBeUndefined()
    expect(getMentionedJids(undefined)).toEqual([])
  })

  it('describeMessage meringkas pesan', () => {
    expect(describeMessage(msg({ conversation: 'halo' }))).toEqual({ type: 'text', text: 'halo' })
    expect(describeMessage(msg({ imageMessage: { mimetype: 'image/png' } }))).toEqual({
      type: 'image',
      text: '',
      media: { type: 'image', mimetype: 'image/png', caption: undefined, sizeBytes: undefined }
    })
  })
})

describe('parseButtonResponse', () => {
  it('membaca quick reply dari event atau Proto.IMessage', () => {
    const event = makeQuickReplyEvent('.ping', 'Ping')
    expect(parseButtonResponse(event)).toEqual({ kind: 'quick_reply', id: '.ping', title: 'Ping' })
    expect(parseButtonResponse(event.message)).toEqual({
      kind: 'quick_reply',
      id: '.ping',
      title: 'Ping'
    })
  })

  it('paramsJson rusak tetap terdeteksi sebagai tombol tanpa id', () => {
    const parsed = parseButtonResponse(
      msg({
        interactiveResponseMessage: {
          body: { text: 'Judul' },
          nativeFlowResponseMessage: { paramsJson: '{bukan json' }
        }
      })
    )
    expect(parsed).toEqual({ kind: 'quick_reply', id: null, title: 'Judul' })
  })

  it('membaca list response dan buttons response legacy', () => {
    expect(
      parseButtonResponse(
        msg({
          listResponseMessage: {
            title: 'Menu Utama',
            singleSelectReply: { selectedRowId: 'menu' }
          }
        })
      )
    ).toEqual({ kind: 'list', id: 'menu', title: 'Menu Utama' })

    expect(
      parseButtonResponse(
        msg({ buttonsResponseMessage: { selectedButtonId: 'ya', selectedDisplayText: 'Ya' } })
      )
    ).toEqual({ kind: 'button', id: 'ya', title: 'Ya' })

    expect(
      parseButtonResponse(
        msg({ templateButtonReplyMessage: { selectedId: 't1', selectedDisplayText: 'T1' } })
      )
    ).toEqual({ kind: 'button', id: 't1', title: 'T1' })
  })

  it('mengembalikan null untuk pesan biasa', () => {
    expect(parseButtonResponse(makeEvent('halo'))).toBeNull()
    expect(parseButtonResponse(msg({ conversation: 'halo' }))).toBeNull()
    expect(parseButtonResponse(undefined)).toBeNull()
  })
})
