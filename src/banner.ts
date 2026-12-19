/** Versi tampilan banner; dijaga sinkron dengan `package.json` lewat test. */
export const VERSION = '0.1.0'

export interface BannerOptions {
  /** Versi yang ditampilkan. Default: `VERSION`. */
  version?: string
  /** Teks kecil di bawah nama. Default: `'WhatsApp Bot Framework'`. */
  tagline?: string
  /** Paksa warna ANSI nyala/mati. Default: deteksi TTY + `NO_COLOR`/`FORCE_COLOR`. */
  color?: boolean
  /** Stream tujuan `printBanner`. Default: `process.stdout`. */
  stream?: NodeJS.WritableStream
}

type Color = readonly [red: number, green: number, blue: number]

const RESET = '\x1b[0m'
const BOLD = '\x1b[1m'
const DIM = '\x1b[2m'
const ANSI_PATTERN = /\x1b\[[0-9;]*m/g

const PINK: Color = [244, 114, 182]
const HOT_PINK: Color = [255, 95, 162]
const PURPLE: Color = [139, 92, 246]
const CYAN: Color = [56, 189, 248]
const MUTED: Color = [148, 163, 184]

function supportsColor(stream: NodeJS.WritableStream = process.stdout): boolean {
  const env = process.env
  if (env.NO_COLOR !== undefined && env.NO_COLOR !== '') return false
  if (env.FORCE_COLOR !== undefined && env.FORCE_COLOR !== '0') return true
  if (env.TERM === 'dumb') return false
  return Boolean((stream as { isTTY?: boolean }).isTTY)
}

function paint(text: string, color: Color, enabled: boolean): string {
  if (!enabled) return text
  return `\x1b[38;2;${color[0]};${color[1]};${color[2]}m${text}${RESET}`
}

function gradient(text: string, from: Color, to: Color, enabled: boolean): string {
  if (!enabled) return text
  const chars = [...text]
  const span = Math.max(1, chars.length - 1)
  return chars
    .map((char, index) => {
      const ratio = index / span
      const rgb: Color = [
        Math.round(from[0] + (to[0] - from[0]) * ratio),
        Math.round(from[1] + (to[1] - from[1]) * ratio),
        Math.round(from[2] + (to[2] - from[2]) * ratio)
      ]
      return paint(char, rgb, true)
    })
    .join('')
}

function visibleLength(text: string): number {
  return [...text.replace(ANSI_PATTERN, '')].length
}

function padEndVisible(text: string, width: number): string {
  return text + ' '.repeat(Math.max(0, width - visibleLength(text)))
}

/**
 * Render banner terminal (tanpa menulis ke stream). Aman untuk log/CI karena
 * warna bisa dimatikan lewat `color: false`.
 */
export function renderBanner(options: BannerOptions = {}): string {
  const version = options.version ?? VERSION
  const tagline = options.tagline ?? 'WhatsApp Bot Framework'
  const color = options.color ?? supportsColor()
  const bold = color ? BOLD : ''
  const reset = color ? RESET : ''
  const dim = color ? DIM : ''
  const title = `${bold}${gradient('HABIBIH BAILYS ZAPO', HOT_PINK, CYAN, color)}${reset} ✦`
  const cat = ['  /\\_/\\', ' ( o.o )', '  > ^ <']
  const details = [
    title,
    paint(tagline, PURPLE, color),
    `${paint('powered by Habibih Official', MUTED, color)}${paint(` · v${version}`, MUTED, color)}`
  ]

  const rows = cat.map((line, index) => {
    const label = padEndVisible(paint(line, PINK, color), 10)
    return `${label}${details[index] ?? ''}`
  })
  const width = Math.max(50, ...rows.map(visibleLength))
  const border = (left: string, right: string) =>
    paint(`${left}${'─'.repeat(width + 2)}${right}`, PINK, color)

  const body = rows.map((row) => {
    const padded = padEndVisible(row, width)
    return `${paint('│', PINK, color)} ${padded} ${paint('│', PINK, color)}`
  })

  return [
    border('╭', '╮'),
    ...body,
    border('╰', '╯'),
    `${paint('  ', MUTED, color)}${dim}${paint('Siap bikin bot WhatsApp yang rapi.', MUTED, color)}${reset}`
  ].join('\n')
}

/** Cetak banner ke terminal. */
export function printBanner(options: BannerOptions = {}): void {
  const stream = options.stream ?? process.stdout
  stream.write(`\n${renderBanner(options)}\n\n`)
}
