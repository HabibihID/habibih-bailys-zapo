import { unwrapMessage, type Proto, type WaIncomingMessageEvent } from 'zapo-js'
import type { ButtonResponse } from './types.js'

export interface QuickReplyButtonInput {
  /** Nilai yang dikirim balik saat tombol ditekan; bisa berupa perintah, mis. `'ping'`. */
  readonly id: string
  readonly text: string
}

export interface UrlButtonInput {
  readonly text: string
  readonly url: string
}

export interface ListRowInput {
  readonly id: string
  readonly title: string
  readonly description?: string
  readonly header?: string
}

export interface ListSectionInput {
  readonly title?: string
  readonly highlightLabel?: string
  readonly rows: readonly ListRowInput[]
}

export interface MixedButtonInput {
  readonly kind?: 'quick_reply' | 'cta_url'
  readonly id?: string
  readonly text: string
  readonly url?: string
}

function needText(value: unknown, name: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${name} wajib string non-kosong`)
  }
  return value
}

function needUrlButton(button: { text?: unknown; url?: unknown }, index: number): void {
  needText(button?.text, `buttons[${index}].text`)
  if (typeof button?.url !== 'string' || !/^https?:\/\//i.test(button.url)) {
    throw new Error(`buttons[${index}].url wajib URL http(s)`)
  }
}

function interactiveMessage(input: {
  body: string
  footer?: string
  header?: string
  buttons: readonly unknown[]
}): Proto.IMessage {
  return {
    interactiveMessage: {
      body: { text: input.body },
      ...(input.footer ? { footer: { text: input.footer } } : {}),
      ...(input.header ? { header: { title: input.header } } : {}),
      nativeFlowMessage: {
        buttons: input.buttons,
        messageVersion: 1
      }
    }
  } as unknown as Proto.IMessage
}

/** Bangun pesan berisi tombol balas cepat (quick reply, maks 3). */
export function buildQuickReply(input: {
  body: string
  footer?: string
  header?: string
  buttons: readonly QuickReplyButtonInput[]
}): Proto.IMessage {
  const body = needText(input.body, 'body')
  if (!input.buttons || input.buttons.length < 1 || input.buttons.length > 3) {
    throw new Error('buttons wajib array 1..3 tombol')
  }
  const buttons = input.buttons.map((button, index) => {
    const id = needText(button?.id, `buttons[${index}].id`)
    const text = needText(button?.text, `buttons[${index}].text`)
    return {
      name: 'quick_reply',
      buttonParamsJson: JSON.stringify({ display_text: text, id })
    }
  })
  return interactiveMessage({ body, footer: input.footer, header: input.header, buttons })
}

/** Bangun pesan menu daftar satu pilihan (single_select). */
export function buildList(input: {
  body: string
  footer?: string
  header?: string
  /** Teks tombol pembuka daftar. */
  title: string
  sections: readonly ListSectionInput[]
}): Proto.IMessage {
  const body = needText(input.body, 'body')
  const title = needText(input.title, 'title')
  if (!input.sections || input.sections.length === 0) {
    throw new Error('sections wajib array non-kosong')
  }
  const sections = input.sections.map((section, sectionIndex) => {
    if (!section?.rows || section.rows.length === 0) {
      throw new Error(`sections[${sectionIndex}].rows wajib array non-kosong`)
    }
    const rows = section.rows.map((row, rowIndex) => {
      const id = needText(row?.id, `sections[${sectionIndex}].rows[${rowIndex}].id`)
      const rowTitle = needText(row?.title, `sections[${sectionIndex}].rows[${rowIndex}].title`)
      return {
        id,
        title: rowTitle,
        ...(row.description ? { description: row.description } : {}),
        ...(row.header ? { header: row.header } : {})
      }
    })
    return {
      ...(section.title ? { title: section.title } : {}),
      ...(section.highlightLabel ? { highlight_label: section.highlightLabel } : {}),
      rows
    }
  })
  return interactiveMessage({
    body,
    footer: input.footer,
    header: input.header,
    buttons: [
      {
        name: 'single_select',
        buttonParamsJson: JSON.stringify({ title, sections })
      }
    ]
  })
}

/** Bangun pesan dengan tombol tautan (cta_url, maks 3). */
export function buildCtaUrl(input: {
  body: string
  footer?: string
  header?: string
  buttons: readonly UrlButtonInput[]
}): Proto.IMessage {
  const body = needText(input.body, 'body')
  if (!input.buttons || input.buttons.length < 1 || input.buttons.length > 3) {
    throw new Error('buttons wajib array 1..3 tombol')
  }
  const buttons = input.buttons.map((button, index) => {
    needUrlButton(button, index)
    return {
      name: 'cta_url',
      buttonParamsJson: JSON.stringify({ display_text: button.text, url: button.url })
    }
  })
  return interactiveMessage({ body, footer: input.footer, header: input.header, buttons })
}

/** Bangun pesan campuran quick reply + cta_url dalam satu pesan (maks 3). */
export function buildMixed(input: {
  body: string
  footer?: string
  header?: string
  buttons: readonly MixedButtonInput[]
}): Proto.IMessage {
  const body = needText(input.body, 'body')
  if (!input.buttons || input.buttons.length < 1 || input.buttons.length > 3) {
    throw new Error('buttons wajib array 1..3 tombol')
  }
  const buttons = input.buttons.map((button, index) => {
    if (button?.kind === 'cta_url') {
      needUrlButton(button, index)
      return {
        name: 'cta_url',
        buttonParamsJson: JSON.stringify({ display_text: button.text, url: button.url })
      }
    }
    const id = needText(button?.id, `buttons[${index}].id`)
    const text = needText(button?.text, `buttons[${index}].text`)
    return {
      name: 'quick_reply',
      buttonParamsJson: JSON.stringify({ display_text: text, id })
    }
  })
  return interactiveMessage({ body, footer: input.footer, header: input.header, buttons })
}

function isIncomingEvent(
  input: Proto.IMessage | WaIncomingMessageEvent
): input is WaIncomingMessageEvent {
  return typeof input === 'object' && input !== null && 'key' in input && 'message' in input
}

function asString(value: unknown): string | null {
  if (typeof value === 'string' && value.length > 0) return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return null
}

/**
 * Baca jawaban tombol/list dari pesan masuk (event atau Proto.IMessage).
 * Mengembalikan `null` bila pesan bukan jawaban tombol.
 */
export function parseButtonResponse(
  input: Proto.IMessage | WaIncomingMessageEvent | null | undefined
): ButtonResponse | null {
  if (!input) return null
  const raw = isIncomingEvent(input) ? input.message : input
  if (!raw) return null
  const message = unwrapMessage(raw)

  const interactive = message.interactiveResponseMessage
  if (interactive) {
    const bodyText = asString(interactive.body?.text)
    const paramsJson = interactive.nativeFlowResponseMessage?.paramsJson
    let params: Record<string, unknown> = {}
    if (typeof paramsJson === 'string' && paramsJson.trim()) {
      try {
        const parsed: unknown = JSON.parse(paramsJson)
        if (parsed && typeof parsed === 'object') params = parsed as Record<string, unknown>
      } catch {
        // paramsJson rusak / bukan JSON: tetap laporkan sebagai tombol tanpa id.
      }
    }
    return {
      kind: 'quick_reply',
      id: asString(params.id),
      title:
        asString(params.display_text) ??
        asString(params.title) ??
        asString(params.description) ??
        bodyText
    }
  }

  const list = message.listResponseMessage
  if (list) {
    return {
      kind: 'list',
      id: asString(list.singleSelectReply?.selectedRowId),
      title: asString(list.title) ?? asString(list.description)
    }
  }

  const buttons = message.buttonsResponseMessage
  if (buttons) {
    return {
      kind: 'button',
      id: asString(buttons.selectedButtonId),
      title: asString(buttons.selectedDisplayText)
    }
  }

  const template = message.templateButtonReplyMessage
  if (template) {
    return {
      kind: 'button',
      id: asString(template.selectedId),
      title: asString(template.selectedDisplayText)
    }
  }

  return null
}
