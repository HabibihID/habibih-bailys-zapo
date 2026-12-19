import { readdir } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { CommandDefinition, PluginDefinition } from './types.js'

const PLUGIN_EXTENSIONS = new Set(['.js', '.mjs', '.cjs'])

function assertPlugin(value: unknown, source: string): PluginDefinition {
  if (!value || typeof value !== 'object') {
    throw new Error(`${source}: plugin wajib berupa objek dengan properti "name"`)
  }
  const plugin = value as Partial<PluginDefinition>
  if (typeof plugin.name !== 'string' || !plugin.name.trim()) {
    throw new Error(`${source}: plugin wajib punya "name" berupa string non-kosong`)
  }
  return plugin as PluginDefinition
}

/** Helper identitas untuk menulis plugin dengan type-checking yang baik. */
export function definePlugin(plugin: PluginDefinition): PluginDefinition {
  return assertPlugin(plugin, 'definePlugin')
}

/** Helper identitas untuk mendefinisikan satu perintah. */
export function defineCommand(command: CommandDefinition): CommandDefinition {
  return command
}

type PluginModule = {
  readonly default?: unknown
  readonly plugin?: unknown
}

/**
 * Muat plugin dari sebuah direktori.
 *
 * Setiap file `.js` / `.mjs` / `.cjs` (selain yang diawali `_` atau `.`) harus
 * mengekspor default (atau named export `plugin`) berupa `PluginDefinition`,
 * atau fungsi (sync/async) yang mengembalikan `PluginDefinition`.
 * File diurutkan alfabetis agar urutan registrasi deterministik.
 */
export async function loadPluginDirectory(dir: string): Promise<PluginDefinition[]> {
  const absolute = resolve(dir)
  const entries = await readdir(absolute, { withFileTypes: true })
  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((name) => !name.startsWith('_') && !name.startsWith('.'))
    .filter((name) => PLUGIN_EXTENSIONS.has(extname(name).toLowerCase()))
    .sort((a, b) => a.localeCompare(b))

  const plugins: PluginDefinition[] = []
  for (const file of files) {
    const fullPath = join(absolute, file)
    let mod: PluginModule
    try {
      mod = (await import(pathToFileURL(fullPath).href)) as PluginModule
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      throw new Error(`Gagal memuat plugin "${file}": ${reason}`)
    }
    let candidate: unknown = mod.default ?? mod.plugin
    if (typeof candidate === 'function') {
      candidate = await (candidate as () => unknown | Promise<unknown>)()
    }
    if (candidate === undefined && mod.plugin !== undefined) candidate = mod.plugin
    plugins.push(assertPlugin(candidate, `Plugin "${file}"`))
  }
  return plugins
}
