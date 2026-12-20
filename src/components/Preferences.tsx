import { MatchGroups } from './MatchGroups'
import { gamesLabel } from '../utils/format'
import { useState } from 'react'
import { useTracker } from '../state/Tracker'
import { request, web } from '../services/native'
import { Modal } from './Modal'

export function Preferences() {
  const { current, select, busy, matches, group } = useTracker()
  const [days, setDays] = useState(current.days)
  const [interval, changeInterval] = useState(current.interval)
  const [warning, warn] = useState(false)
  const [message, setMessage] = useState('')
  const changed = current.interval !== interval || current.days !== days
  async function save() {
    warn(false)
    try {
      await request('settings', {id: current.id, days, interval})
      await select(current.id)
    } catch (e) { setMessage(String(e)) }
  }
  async function download() {
    try {
      const path = await request<string>('export_csv', {id:current.id, group})
      setMessage(web ? 'Скачан файл '+path : 'Файл сохранён в ' + path)
    } catch (e) { setMessage(String(e)) }
  }
  return <>
    <div className="setting">
      <div><strong>Автообновление</strong><p>Только для активного профиля, пока открыто приложение</p></div>
      <select className="ml-auto" aria-label="Автообновление" value={interval} onChange={e=>changeInterval(Number(e.target.value))}>
        <option value="0">Выключено</option>
        {[15,30,60,180].map(i=><option key={i} value={i}>Каждые {i} мин</option>)}
      </select>
    </div>
    <div className="setting">
      <div><strong>Хранение матчей</strong><p>Увеличив срок, обновите статистику для дозагрузки истории.</p></div>
      <select className="ml-auto" aria-label="Хранение матчей" value={days} onChange={e=>setDays(Number(e.target.value))}>
        <option value="0">Без ограничения</option>
        {[90,180,365].map(d=><option key={d} value={d}>{d} дней</option>)}
      </select>
    </div>
    {changed && <button className="primary my-3" disabled={busy} onClick={() =>
      days && (!current.days || days < current.days) ? warn(true) : void save()}>Сохранить</button>}
    <div className="setting export">
      <div><strong>Экспорт статистики</strong><p>В папку «Загрузки» · {gamesLabel(matches.length)}</p></div>
      <MatchGroups />
      <button className="link" disabled={busy || !matches.length} onClick={download}>Сохранить CSV</button>
    </div>
    {message && <p className="text-muted break-all" role="status">{message}</p>}
    {warning && <Modal title="Сократить историю?" close={() => warn(false)}>
      <p>Локальные матчи старше {days} дней будут удалены из кеша. Записи MMR сохранятся.</p>
      <div className="flex gap-4 mt-5 justify-end"><button onClick={()=>warn(false)}>Отмена</button><button className="primary" disabled={busy} onClick={save}>Подтвердить</button></div>
    </Modal>}
  </>
}
