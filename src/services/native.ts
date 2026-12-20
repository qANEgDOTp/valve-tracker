import { invoke, Channel, isTauri } from '@tauri-apps/api/core'
import type { Account, Match } from '../types/tracker'
import { fromApi, type Raw } from './opendota'
export const desktop = isTauri()
export function request<T>(name: string, args: Record<string, unknown> = {}) {
  return desktop ? invoke<T>(name, args) : Promise.reject(new Error('Откройте Valve Tracker.exe для подключения аккаунта.'))
}
export const accounts = () => request<Account[]>('accounts')
export async function history(id: number): Promise<Match[]> {
  const rows = JSON.parse(await request<string>('history', { id })) as Raw[]
  return rows.map(fromApi)
}
export async function update(id: number, onProgress: (n: number) => void, full = false) {
  const progress = new Channel<number>()
  progress.onmessage = onProgress
  return request<void>('update', { account: String(id), progress, full })
}
