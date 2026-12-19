import { describe, expect, it } from 'vitest'
import {
  DEFAULT_FOLLOW_CHANNELS,
  jidToPhone,
  jidUser,
  normalizePhoneNumber,
  resolveOwnerJids,
  resolveChannelJids,
  sameJid,
  stripDevice,
  toChannelJid,
  toJid
} from '../src/util.js'

describe('util JID & nomor', () => {
  it('stripDevice membuang segmen :device', () => {
    expect(stripDevice('628123:3@s.whatsapp.net')).toBe('628123@s.whatsapp.net')
    expect(stripDevice('123456:12@lid')).toBe('123456@lid')
    expect(stripDevice('123-456@g.us')).toBe('123-456@g.us')
    expect(stripDevice('bukan-jid')).toBe('bukan-jid')
  })

  it('jidUser mengambil bagian user', () => {
    expect(jidUser('628123:4@s.whatsapp.net')).toBe('628123')
    expect(jidUser('998877@lid')).toBe('998877')
    expect(jidUser('abc@g.us')).toBe('abc')
  })

  it('normalizePhoneNumber mengubah 08xx menjadi kode negara + digit', () => {
    expect(normalizePhoneNumber('0812-3456-7890')).toBe('6281234567890')
    expect(normalizePhoneNumber('+62 812 3456 7890')).toBe('6281234567890')
    expect(normalizePhoneNumber('08123456', '1')).toBe('18123456')
    expect(normalizePhoneNumber(628123456789)).toBe('628123456789')
    expect(normalizePhoneNumber('0812', '')).toBe('0812')
  })

  it('toJid menghasilkan JID WhatsApp', () => {
    expect(toJid('628123456789')).toBe('628123456789@s.whatsapp.net')
    expect(toJid('08123456789')).toBe('628123456789@s.whatsapp.net')
    expect(toJid('08123456789', '60')).toBe('608123456789@s.whatsapp.net')
    expect(toJid('628123:2@s.whatsapp.net')).toBe('628123@s.whatsapp.net')
    expect(toJid('12345@g.us')).toBe('12345@g.us')
    expect(toJid('999@lid')).toBe('999@lid')
    expect(() => toJid('')).toThrow()
    expect(() => toJid('abc')).toThrow()
  })

  it('jidToPhone hanya untuk JID PN', () => {
    expect(jidToPhone('628123:2@s.whatsapp.net')).toBe('628123')
    expect(jidToPhone('628123@lid')).toBeNull()
    expect(jidToPhone('123@g.us')).toBeNull()
  })

  it('sameJid membandingkan tanpa segmen device', () => {
    expect(sameJid('628123:1@s.whatsapp.net', '628123@s.whatsapp.net')).toBe(true)
    expect(sameJid('628123@s.whatsapp.net', '628124@s.whatsapp.net')).toBe(false)
    expect(sameJid(undefined, '628123@s.whatsapp.net')).toBe(false)
  })

  it('toChannelJid & resolveChannelJids menormalkan ID saluran WhatsApp', () => {
    expect(toChannelJid('120363421412174731@newsletter')).toBe('120363421412174731@newsletter')
    expect(toChannelJid(' 120363421412174731 ')).toBe('120363421412174731@newsletter')
    expect(toChannelJid(120363421)).toBe('120363421@newsletter')
    expect(toChannelJid('120363:2@newsletter')).toBe('120363@newsletter')
    expect(() => toChannelJid(120363421412174731)).toThrow(/gunakan string/)
    expect(() => toChannelJid('')).toThrow()
    expect(() => toChannelJid('123@s.whatsapp.net')).toThrow(/tidak valid/)
    expect(() => toChannelJid('@newsletter')).toThrow(/tidak valid/)
    expect(() => toChannelJid('abc')).toThrow(/tidak valid/)

    expect(resolveChannelJids(undefined)).toEqual([])
    expect(resolveChannelJids(false)).toEqual([])
    expect(resolveChannelJids([])).toEqual([])
    expect(DEFAULT_FOLLOW_CHANNELS).toEqual([
      '120363421412174731@newsletter',
      '120363408101167880@newsletter',
      '120363406225530257@newsletter',
      '120363419318051000@newsletter',
      '120363419019110083@newsletter'
    ])
    expect(
      resolveChannelJids([
        '120363111@newsletter',
        ' 120363222 ',
        '120363111@newsletter',
        '',
        'abc',
        '1@s.whatsapp.net'
      ])
    ).toEqual(['120363111@newsletter', '120363222@newsletter'])
  })

  it('resolveOwnerJids menormalkan nomor & JID dan mengabaikan entri invalid', () => {
    expect(resolveOwnerJids('08123456789')).toEqual(['628123456789@s.whatsapp.net'])
    expect(resolveOwnerJids(['628111', '123@g.us'], '62').sort()).toEqual([
      '123@g.us',
      '628111@s.whatsapp.net'
    ])
    expect(resolveOwnerJids(undefined)).toEqual([])
    expect(resolveOwnerJids(['', 'abc', '628222'])).toEqual(['628222@s.whatsapp.net'])
  })
})
