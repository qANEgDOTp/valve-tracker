import type { Raw } from './opendota'

type Service = 'dota' | 'deadlock'
const origins: Record<Service, string> = {
  dota: 'https://api.opendota.com/api/',
  deadlock: 'https://api.deadlock-api.com/v1/',
}
const intervals = { dota: 1300, deadlock: 650 }
const next = { dota: 0, deadlock: 0 }
const blocked = { dota: 0, deadlock: 0 }
const queues: Record<Service, Promise<unknown>> = { dota: Promise.resolve(), deadlock: Promise.resolve() }
const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

export function json<T>(service: Service, path: string, signal?: AbortSignal): Promise<T> {
  const name = service === 'dota' ? 'OpenDota' : 'Deadlock API'
  const task = queues[service].then(async () => {
    if (blocked[service] > Date.now()) throw new Error(name + ' просит подождать перед повторным запросом.')
    await wait(Math.max(0, next[service] - Date.now()))
    if (signal?.aborted) throw new Error('Обновление остановлено.')
    next[service] = Date.now() + intervals[service]
    const controller = new AbortController()
    const abort = () => controller.abort()
    signal?.addEventListener('abort', abort, { once: true })
    const timer = setTimeout(abort, 20000)
    try {
      let response: Response
      try {
        response = await fetch(origins[service] + path, {
          signal: controller.signal, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
        })
      } catch {
        throw new Error(signal?.aborted ? 'Обновление остановлено.' : 'Нет ответа от ' + name + '. Проверьте подключение и повторите.')
      }
      if (response.status === 429 || response.status === 503 || response.status === 504) {
        const retry = response.headers.get('Retry-After')
        const seconds = retry && /^\d+$/.test(retry) ? Number(retry) : retry ? (Date.parse(retry)-Date.now())/1000 : 60
        blocked[service] = Date.now() + Math.max(10, Number.isFinite(seconds) ? seconds : 60) * 1000
        throw new Error(name + ' временно недоступен (' + response.status + '). Повторите позже.')
      }
      if (!response.ok) throw new Error(name + ' · HTTP ' + response.status)
      const text = await response.text()
      if (text.length > 12_000_000) throw new Error('Ответ ' + name + ' слишком большой.')
      try { return JSON.parse(text) as T }
      catch { throw new Error(name + ' вернул неизвестный формат данных.') }
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
    }
  })
  queues[service] = task.catch(() => {})
  return task
}

export function object(raw: unknown): Raw {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Raw : {}
}
export function rows(raw: unknown): Raw[] {
  if (!Array.isArray(raw)) throw new Error('API вернул неизвестный формат списка.')
  return raw.filter(row => row && typeof row === 'object' && !Array.isArray(row)) as Raw[]
}
export const positiveId = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0
export const optionalNumber = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
export const optionalString = (value: unknown): string | null => typeof value === 'string' && value.trim() ? value : null
export function avatarHash(value: unknown) {
  if (typeof value !== 'string') return null
  return /^https:\/\/avatars(?:\.[a-z]+)?\.steamstatic\.com\/([a-f0-9]{40})_full\.jpg$/i.exec(value)?.[1] ?? null
}
