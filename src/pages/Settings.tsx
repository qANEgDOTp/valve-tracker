import { useState } from 'react'
import { accountID } from '../services/opendota'
import { useTracker } from '../state/Tracker'
import { Preferences } from '../components/Preferences'
import { Modal } from '../components/Modal'
import { web } from '../services/native'
import type { Theme } from '../types/tracker'
import { themeLabels } from '../data/ru'

export default function Settings({ compact, setCompact, theme, setTheme }: {
  compact: boolean
  setCompact: (value: boolean) => void
  theme: Theme
  setTheme: (value: Theme) => void
}) {
  const { current, profiles, select, sync, clear, setError, busy } = useTracker()
  const [text, setText] = useState('')
  const [confirm, setConfirm] = useState(false)
  const valid = accountID(text)
  return <>
    <section className="panel padded">
      <h2>Аккаунты</h2>
      <form className="setting connect" onSubmit={e => {
        e.preventDefault()
        if (valid && !busy) { void sync(valid); setText('') }
      }}>
        <input aria-label="SteamID64 или Account ID" inputMode="numeric" maxLength={17} value={text}
          onChange={e => setText(e.target.value)} placeholder="SteamID64 или Account ID" />
        <button disabled={!valid || busy} className="primary">Подключить</button>
      </form>
      <p className="text-muted mb-3">{text && !valid ? 'Проверьте номер. Нужны только цифры.' : web ? 'Открытая статистика OpenDota и Deadlock API. Аккаунты сохраняются в этом браузере.' : 'Только открытая статистика OpenDota. Пароль Steam не требуется.'}</p>
      {(web ? profiles : [...profiles, { id: 0, name: 'Демопрофиль' }]).map(p => <div key={p.id} className="setting">
        <div><strong>{p.name}</strong><p>{p.id ? 'Account ID · ' + p.id : 'Вымышленные данные'}</p></div>
        {p.id === current.id ? <span>Выбран</span> : <button className="link ml-auto" disabled={busy} onClick={() => { setError(''); void select(p.id) }}>Выбрать</button>}
      </div>)}
    </section>
    {current.id > 0 && <section className="panel padded">
      <h2>Данные аккаунта</h2>
      <div className="setting"><div><strong>Последняя синхронизация</strong>
        <p>{current.synced ? new Date(current.synced * 1000).toLocaleString('ru-RU') : 'Ещё не выполнялась'}</p></div>
        <button className="link ml-auto" disabled={busy} onClick={() => sync()}>Обновить сейчас</button>
      </div>
      <Preferences key={current.id + "/" + current.days + "/" + current.interval} />
      <div className="setting"><div><strong>Локальный кеш</strong><p>Матчи этого профиля и общие изображения</p></div>
        <button className="link ml-auto" disabled={busy} onClick={() => setConfirm(true)}>Очистить кеш</button></div>
    </section>}
    <section className="panel padded">
      <h2>Интерфейс</h2>
      {web && <div className="setting">
        <label htmlFor="theme"><strong>Тема оформления</strong></label>
        <select id="theme" className="ml-auto" value={theme} onChange={e => setTheme(e.target.value as Theme)}>
          {Object.entries(themeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>}
      <div className="setting"><strong>Язык</strong><select className="ml-auto" aria-label="Язык"><option value="ru">Русский</option></select></div>
      <div className="setting"><strong>Свернуть боковую панель</strong>
        <button className="switch" role="switch" aria-checked={compact} aria-label="Свернуть боковую панель" onClick={() => setCompact(!compact)} />
      </div>
    </section>
    {confirm && <Modal title="Очистить кеш?" close={() => setConfirm(false)}>
      <p>Будут удалены локальные матчи профиля {current.name} и кеш изображений всех аккаунтов. Ручные записи MMR и цели сохранятся.</p>
      <div className="flex justify-end gap-5 mt-5"><button onClick={() => setConfirm(false)}>Отмена</button>
        <button className="primary" disabled={busy} onClick={() => { setConfirm(false); void clear() }}>Очистить кеш</button></div>
    </Modal>}
  </>
}
