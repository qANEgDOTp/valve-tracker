import { player } from '../data/demo'

export default function Settings({ compact, setCompact }: { compact: boolean; setCompact: (value: boolean) => void }) {
  return <>
    <section className="panel padded">
      <h2>Профиль</h2>
      <div className="setting">
        <img className="size-14 rounded-lg" src={player.avatar} alt="" />
        <div><h3>{player.name}</h3><p>Демонстрационный аккаунт</p></div>
      </div>
      <div className="setting"><div><strong>Синхронизация</strong>
        <p>Подключение по Steam ID или Account ID будет доступно после согласования дизайна.</p></div>
        <span>Отключена</span></div>
    </section>
    <section className="panel padded">
      <h2>Интерфейс</h2>
      <div className="setting"><strong>Язык</strong><span>Русский</span></div>
      <div className="setting"><div><strong>Свернуть боковую панель</strong><p>Настройка действует до закрытия окна.</p></div>
        <button className="switch" role="switch" aria-checked={compact} aria-label="Свернуть боковую панель" onClick={() => setCompact(!compact)} />
      </div>
    </section>
  </>
}
