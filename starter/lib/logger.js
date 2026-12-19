// Logger kecil tanpa dependency. Dipakai juga sebagai logger Zapo.

const LEVELS = { trace: 10, debug: 20, info: 30, warn: 40, error: 50 }
const RESET = '\x1b[0m'
const COLORS = {
  trace: '\x1b[90m',
  debug: '\x1b[36m',
  info: '\x1b[32m',
  warn: '\x1b[33m',
  error: '\x1b[31m'
}

const colorEnabled =
  Boolean(process.stdout.isTTY) &&
  !process.env.NO_COLOR &&
  process.env.TERM !== 'dumb'

function paint(text, color) {
  return colorEnabled ? `${color}${text}${RESET}` : text
}

function timestamp() {
  return new Date().toLocaleTimeString('id-ID', { hour12: false })
}

function formatContext(context) {
  if (!context || typeof context !== 'object') return ''
  const entries = Object.entries(context).filter(([, value]) => value !== undefined)
  if (entries.length === 0) return ''
  return ` ${entries.map(([key, value]) => `${key}=${String(value)}`).join(' ')}`
}

function createLogger(level = 'info', bindings = {}) {
  const threshold = LEVELS[level] ?? LEVELS.info
  const logger = {
    level,
    child(extra = {}) {
      return createLogger(level, { ...bindings, ...extra })
    }
  }

  for (const [name, priority] of Object.entries(LEVELS)) {
    logger[name] = (message, context) => {
      if (priority < threshold) return
      const merged = { ...bindings, ...(context ?? {}) }
      const line = `${paint(timestamp(), '\x1b[90m')} ${paint(name.toUpperCase().padEnd(5), COLORS[name])} ${message}${formatContext(merged)}`
      if (name === 'error') console.error(line)
      else if (name === 'warn') console.warn(line)
      else console.log(line)
    }
  }
  return logger
}

export const logger = createLogger(process.env.LOG_LEVEL ?? 'info', { app: 'bot' })
export { createLogger }
