#!/usr/bin/env node
// Banner kecil saat `npm install`. Tidak pernah menggagalkan instalasi.
import { readFileSync } from 'node:fs'

const RESET = '\x1b[0m'
const BOLD = '\x1b[1m'
const DIM = '\x1b[2m'

function hex(red, green, blue, text, enabled) {
  if (!enabled) return text
  return `\x1b[38;2;${red};${green};${blue}m${text}${RESET}`
}

function paint(text, enabled) {
  return hex(244, 114, 182, text, enabled)
}

function gradient(text, enabled) {
  if (!enabled) return text
  const from = [255, 95, 162]
  const to = [56, 189, 248]
  const chars = [...text]
  const span = Math.max(1, chars.length - 1)
  return chars
    .map((char, index) => {
      const ratio = index / span
      const rgb = from.map((value, channel) => Math.round(value + (to[channel] - value) * ratio))
      return hex(rgb[0], rgb[1], rgb[2], char, true)
    })
    .join('')
}

function main() {
  if (process.env.CI || process.env.HABIBIH_NO_BANNER) return
  let version = ''
  try {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
    version = pkg.version ? ` · v${pkg.version}` : ''
  } catch {
    version = ''
  }
  const color = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR && process.env.TERM !== 'dumb'
  const bold = color ? BOLD : ''
  const reset = color ? RESET : ''
  const dim = color ? DIM : ''
  const title = `${bold}${gradient('HABIBIH BAILYS ZAPO', color)}${reset}`
  const cat = [
    `  /\\_/\\    ${title}`,
    ` ( o.o )   ${hex(139, 92, 246, 'WhatsApp Bot Framework', color)}`,
    `  > ^ <    ${dim}${hex(148, 163, 184, `powered by Habibih Official${version}`, color)}${reset}`
  ]
  const width = Math.max(44, ...cat.map((line) => [...line.replace(/\x1b\[[0-9;]*m/g, '')].length))
  const top = paint(`╭${'─'.repeat(width + 2)}╮`, color)
  const bottom = paint(`╰${'─'.repeat(width + 2)}╯`, color)
  const body = cat.map((line) => {
    const bare = line.replace(/\x1b\[[0-9;]*m/g, '')
    return `${paint('│', color)} ${line}${' '.repeat(Math.max(0, width - [...bare].length))} ${paint('│', color)}`
  })
  process.stdout.write(
    `\n${[top, ...body, bottom].join('\n')}\n` +
      `${dim}  Terima kasih sudah memasang habibih-bailys-zapo. Selamat membuat bot!${reset}\n\n`
  )
}

try {
  main()
} catch {
  // Banner tidak boleh menggagalkan npm install.
}
