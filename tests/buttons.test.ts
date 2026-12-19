import { describe, expect, it } from 'vitest'
import type { Proto } from 'zapo-js'
import {
  buildCtaUrl,
  buildList,
  buildMixed,
  buildQuickReply,
  parseButtonResponse
} from '../src/buttons.js'

type RawButton = { name?: string; buttonParamsJson?: string }

function interactive(message: Proto.IMessage): {
  body: string
  footer?: string
  header?: string
  buttons: RawButton[]
  messageVersion?: number
} {
  const value = (message as unknown as {
    interactiveMessage: {
      body: { text: string }
      footer?: { text: string }
      header?: { title: string }
      nativeFlowMessage: { buttons: RawButton[]; messageVersion?: number }
    }
  }).interactiveMessage
  return {
    body: value.body.text,
    footer: value.footer?.text,
    header: value.header?.title,
    buttons: value.nativeFlowMessage.buttons,
    messageVersion: value.nativeFlowMessage.messageVersion
  }
}

describe('buildQuickReply', () => {
  it('membangun nativeFlowMessage quick_reply', () => {
    const result = interactive(
      buildQuickReply({
        body: 'Yakin?',
        footer: 'pilih salah satu',
        header: 'Konfirmasi',
        buttons: [
          { id: '.ya', text: 'Ya' },
          { id: '.tidak', text: 'Tidak' }
        ]
      })
    )
    expect(result.body).toBe('Yakin?')
    expect(result.footer).toBe('pilih salah satu')
    expect(result.header).toBe('Konfirmasi')
    expect(result.messageVersion).toBe(1)
    expect(result.buttons).toHaveLength(2)
    expect(result.buttons[0]!.name).toBe('quick_reply')
    expect(JSON.parse(result.buttons[0]!.buttonParamsJson!)).toEqual({
      display_text: 'Ya',
      id: '.ya'
    })
    expect(JSON.parse(result.buttons[1]!.buttonParamsJson!)).toEqual({
      display_text: 'Tidak',
      id: '.tidak'
    })
  })

  it('tidak menyertakan header/footer bila kosong', () => {
    const result = interactive(
      buildQuickReply({ body: 'Halo', buttons: [{ id: 'a', text: 'A' }] })
    )
    expect(result.footer).toBeUndefined()
    expect(result.header).toBeUndefined()
  })

  it('memvalidasi input', () => {
    expect(() => buildQuickReply({ body: '', buttons: [{ id: 'a', text: 'A' }] })).toThrow()
    expect(() => buildQuickReply({ body: 'x', buttons: [] })).toThrow(/1\.\.3/)
    expect(() =>
      buildQuickReply({
        body: 'x',
        buttons: [
          { id: '1', text: '1' },
          { id: '2', text: '2' },
          { id: '3', text: '3' },
          { id: '4', text: '4' }
        ]
      })
    ).toThrow(/1\.\.3/)
    expect(() => buildQuickReply({ body: 'x', buttons: [{ id: ' ', text: 'A' }] })).toThrow(/id/)
    expect(() => buildQuickReply({ body: 'x', buttons: [{ id: 'a', text: '' }] })).toThrow(/text/)
  })
})

describe('buildList', () => {
  it('membangun satu tombol single_select dengan sections', () => {
    const result = interactive(
      buildList({
        body: 'Pilih menu',
        footer: 'footer',
        header: 'Bot',
        title: 'Lihat Menu',
        sections: [
          {
            title: 'Umum',
            highlightLabel: 'Baru',
            rows: [
              { id: '.ping', title: 'Ping', description: 'Cek bot' },
              { id: '.menu', title: 'Menu', header: 'H' }
            ]
          }
        ]
      })
    )
    expect(result.buttons).toHaveLength(1)
    expect(result.buttons[0]!.name).toBe('single_select')
    expect(JSON.parse(result.buttons[0]!.buttonParamsJson!)).toEqual({
      title: 'Lihat Menu',
      sections: [
        {
          title: 'Umum',
          highlight_label: 'Baru',
          rows: [
            { id: '.ping', title: 'Ping', description: 'Cek bot' },
            { id: '.menu', title: 'Menu', header: 'H' }
          ]
        }
      ]
    })
  })

  it('memvalidasi sections/rows/title', () => {
    expect(() => buildList({ body: 'x', title: 'T', sections: [] })).toThrow(/sections/)
    expect(() => buildList({ body: 'x', title: 'T', sections: [{ rows: [] }] })).toThrow(/rows/)
    expect(() => buildList({ body: 'x', title: '', sections: [{ rows: [{ id: 'a', title: 'A' }] }] })).toThrow(/title/)
    expect(() =>
      buildList({ body: 'x', title: 'T', sections: [{ rows: [{ id: '', title: 'A' }] }] })
    ).toThrow(/id/)
  })
})

describe('buildCtaUrl', () => {
  it('membangun tombol cta_url', () => {
    const result = interactive(
      buildCtaUrl({
        body: 'Kunjungi web',
        buttons: [{ text: 'Toko', url: 'https://example.com' }]
      })
    )
    expect(result.buttons[0]!.name).toBe('cta_url')
    expect(JSON.parse(result.buttons[0]!.buttonParamsJson!)).toEqual({
      display_text: 'Toko',
      url: 'https://example.com'
    })
  })

  it('menolak URL non http(s) dan jumlah tombol tidak valid', () => {
    expect(() => buildCtaUrl({ body: 'x', buttons: [{ text: 'A', url: 'ftp://x' }] })).toThrow(/http/)
    expect(() => buildCtaUrl({ body: 'x', buttons: [{ text: 'A', url: 'javascript:alert(1)' }] })).toThrow()
    expect(() => buildCtaUrl({ body: 'x', buttons: [] })).toThrow(/1\.\.3/)
  })
})

describe('buildMixed', () => {
  it('mencampur quick_reply dan cta_url dalam satu pesan', () => {
    const result = interactive(
      buildMixed({
        body: 'Menu',
        buttons: [
          { text: 'Store', url: 'https://example.com', kind: 'cta_url' },
          { id: '.menu', text: 'Menu' },
          { kind: 'quick_reply', id: '.ping', text: 'Ping' }
        ]
      })
    )
    expect(result.buttons.map((button) => button.name)).toEqual([
      'cta_url',
      'quick_reply',
      'quick_reply'
    ])
    expect(JSON.parse(result.buttons[0]!.buttonParamsJson!)).toEqual({
      display_text: 'Store',
      url: 'https://example.com'
    })
    expect(JSON.parse(result.buttons[1]!.buttonParamsJson!)).toEqual({
      display_text: 'Menu',
      id: '.menu'
    })
  })

  it('memvalidasi tombol cta_url dan jumlah tombol', () => {
    expect(() => buildMixed({ body: 'x', buttons: [{ kind: 'cta_url', text: 'A' }] })).toThrow(/url/)
    expect(() => buildMixed({ body: 'x', buttons: [{ text: 'A' }] })).toThrow(/id/)
    expect(() =>
      buildMixed({
        body: 'x',
        buttons: [{ id: '1', text: '1' }, { id: '2', text: '2' }, { id: '3', text: '3' }, { id: '4', text: '4' }]
      })
    ).toThrow(/1\.\.3/)
  })
})

describe('parseButtonResponse untuk tiap builder', () => {
  it('id tombol quick_reply dapat dibaca kembali', () => {
    const built = buildQuickReply({ body: 'x', buttons: [{ id: '.menu', text: 'Menu' }] })
    const paramsJson = interactive(built).buttons[0]!.buttonParamsJson!
    const parsed = parseButtonResponse({
      interactiveResponseMessage: {
        nativeFlowResponseMessage: { paramsJson }
      }
    } as unknown as Proto.IMessage)
    expect(parsed).toEqual({ kind: 'quick_reply', id: '.menu', title: 'Menu' })
  })
})
