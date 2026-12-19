import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { printBanner, renderBanner, VERSION } from '../src/banner.js'

const pkg = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8')
) as { version: string }

describe('banner terminal', () => {
  it('VERSION selalu sinkron dengan package.json', () => {
    expect(VERSION).toBe(pkg.version)
  })

  it('renderBanner tanpa warna berisi nama, maskot, dan versi', () => {
    const banner = renderBanner({ color: false })
    expect(banner).toContain('HABIBIH BAILYS ZAPO')
    expect(banner).toContain('WhatsApp Bot Framework')
    expect(banner).toContain(`v${pkg.version}`)
    expect(banner).toContain('( o.o )')
    expect(banner).not.toMatch(/\x1b\[/)
  })

  it('renderBanner dengan warna memakai ANSI dan tetap sejajar', () => {
    const banner = renderBanner({ color: true, version: '9.9.9' })
    expect(banner).toMatch(/\x1b\[/)
    const bare = banner.replace(/\x1b\[[0-9;]*m/g, '')
    const lines = bare.split('\n').filter((line) => line.includes('│'))
    const widths = new Set(lines.map((line) => [...line].length))
    expect(widths.size).toBe(1)
    expect(bare).not.toContain('\x1b')
  })

  it('printBanner menulis ke stream kustom', () => {
    const write = vi.fn()
    printBanner({ color: false, stream: { write } as unknown as NodeJS.WritableStream })
    expect(write).toHaveBeenCalledTimes(1)
    expect(String(write.mock.calls[0]![0])).toContain('HABIBIH BAILYS ZAPO')
  })
})
