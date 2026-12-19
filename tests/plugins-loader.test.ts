import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createBot } from '../src/bot.js'
import { defineCommand, definePlugin, loadPluginDirectory } from '../src/plugins.js'
import type { BotOptions } from '../src/types.js'
import { FakeClient, flushPromises, makeEvent, silentLogger } from './helpers/fake-client.js'

const tempDirs: string[] = []

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp('/tmp/opencode/plugins-test-')
  tempDirs.push(dir)
  return dir
}

function setup(options: BotOptions = {}) {
  const fake = new FakeClient()
  const bot = createBot({
    client: fake.asClient(),
    silent: true,
    cooldownMs: 0,
    logger: silentLogger,
    ...options
  })
  return { fake, bot }
}

afterEach(async () => {
  while (tempDirs.length) {
    await rm(tempDirs.pop()!, { recursive: true, force: true })
  }
})

describe('definePlugin & defineCommand', () => {
  it('mengembalikan objek yang sama dan memvalidasi nama plugin', () => {
    const command = { name: 'halo', handler: () => undefined }
    expect(defineCommand(command)).toBe(command)

    const plugin = { name: 'contoh', commands: [command] }
    expect(definePlugin(plugin)).toBe(plugin)
    expect(() => definePlugin({ name: '' })).toThrow(/name/)
    expect(() => definePlugin(null as never)).toThrow(/name/)
  })
})

describe('loadPluginDirectory', () => {
  it('memuat plugin dari file .mjs dalam urutan alfabetis dan melewati file/folder lain', async () => {
    const dir = await makeTempDir()
    await writeFile(
      join(dir, '02-fn.mjs'),
      `export default () => ({
        name: 'beta',
        commands: [{ name: 'beta', handler: async (ctx) => { await ctx.reply('beta') } }]
      })\n`
    )
    await writeFile(
      join(dir, '01-alpha.mjs'),
      `export default {
        name: 'alpha',
        commands: [{ name: 'alpha', handler: async (ctx) => { await ctx.reply('alpha') } }]
      }\n`
    )
    await writeFile(join(dir, '03-named.mjs'), `export const plugin = { name: 'gamma' }\n`)
    await writeFile(join(dir, '_ignored.mjs'), `throw new Error('tidak boleh dimuat')\n`)
    await writeFile(join(dir, '.hidden.mjs'), `throw new Error('tidak boleh dimuat')\n`)
    await writeFile(join(dir, 'catatan.txt'), 'bukan plugin')
    await mkdir(join(dir, 'sub.mjs'))

    const plugins = await loadPluginDirectory(dir)
    expect(plugins.map((plugin) => plugin.name)).toEqual(['alpha', 'beta', 'gamma'])

    const { fake, bot } = setup()
    const returned = await bot.loadPlugins(dir)
    expect(returned).toBe(bot)
    expect(bot.plugins.map((plugin) => plugin.name)).toEqual(['alpha', 'beta', 'gamma'])
    expect(bot.getCommand('alpha')!.plugin).toBe('alpha')
    expect(bot.getCommand('beta')!.plugin).toBe('beta')

    fake.emit('message', makeEvent('.alpha'))
    fake.emit('message', makeEvent('.beta'))
    await flushPromises()
    expect(fake.sent.map((item) => item.content)).toEqual(['alpha', 'beta'])
  })

  it('mendukung file .cjs dan plugin yang mengekspor objek langsung', async () => {
    const dir = await makeTempDir()
    await writeFile(
      join(dir, 'common.cjs'),
      `module.exports = { name: 'common', commands: [{ name: 'cjs', handler: () => undefined }] }\n`
    )
    const plugins = await loadPluginDirectory(dir)
    expect(plugins.map((plugin) => plugin.name)).toEqual(['common'])
  })

  it('error jelas saat plugin tidak valid atau gagal diimpor', async () => {
    const invalidDir = await makeTempDir()
    await writeFile(join(invalidDir, 'bad.mjs'), `export default { commands: [] }\n`)
    await expect(loadPluginDirectory(invalidDir)).rejects.toThrow(/bad\.mjs.*name/)

    const brokenDir = await makeTempDir()
    await writeFile(join(brokenDir, 'broken.mjs'), `throw new Error('boom')\n`)
    await expect(loadPluginDirectory(brokenDir)).rejects.toThrow(/Gagal memuat plugin "broken\.mjs": boom/)

    await expect(loadPluginDirectory(`${brokenDir}/tidak-ada`)).rejects.toThrow()
  })

  it('menolak plugin duplikat saat loadPlugins dipanggil dua kali', async () => {
    const dir = await makeTempDir()
    await writeFile(join(dir, 'one.mjs'), `export default { name: 'kembar' }\n`)
    const { bot } = setup()
    await bot.loadPlugins(dir)
    await expect(bot.loadPlugins(dir)).rejects.toThrow(/sudah terdaftar/)
  })

  it('direktori kosong menghasilkan array kosong', async () => {
    const dir = await makeTempDir()
    expect(await loadPluginDirectory(dir)).toEqual([])
  })
})
