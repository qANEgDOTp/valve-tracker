import { useState } from 'react'
import { Pencil, Plus } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useTracker } from '../state/Tracker'
import { date, number } from '../utils/format'
import { day } from '../utils/analysis'
import { Modal } from '../components/Modal'
import type { Rating } from '../types/tracker'

export default function RatingPage() {
  const { ratings, current, saveGoal, saveRating } = useTracker()
  const [edit, setEdit] = useState<Rating | 'goal' | 'add'>()
  const [value,setValue]=useState('')
  const [days,setDays]=useState(0)
  const [sending,setSending]=useState(false)
  const [error,setError]=useState('')
  const [limit,setLimit]=useState(10)
  const last = ratings.at(-1)
  const now = current.id ? Date.now() : last?.time || Date.now()
  const visible = days ? ratings.filter(r=>r.time >= now-days*day) : ratings
  const first = visible[0]
  const delta = first && last && visible.length>1 ? last.value - first.value : null
  const all = ratings.map(r=>r.value)
  function open(entry: Rating | 'goal' | 'add') {
    setError('')
    setEdit(entry)
    setValue(entry === 'goal' ? String(current.goal ?? '') : entry === 'add' ? '' : String(entry.value))
  }
  async function submit() {
    if (sending) return
    setSending(true)
    try {
      if(edit==='goal') await saveGoal(value ? Number(value) : null)
      else await saveRating(Number(value),typeof edit==='object'? edit.id:null)
      setEdit(undefined)
    } catch (e) { setError(String(e)) }
    finally { setSending(false) }
  }
  const valid = /^\d{1,5}$/.test(value) && Number(value)<=50000 && (edit!=='goal'||Number(value)>0)
  return <>
    <section className="panel padded">
      <div className="section-head">
        <h2>Рейтинг MMR</h2>
        <div className="flex items-center gap-5">
          <button className="link" onClick={()=>open('goal')}>{current.goal ? 'Изменить цель' : 'Задать цель'}</button>
          <button className="primary" onClick={()=>open('add')}><Plus size={16}/>Записать MMR</button>
        </div>
      </div>
      <p className="text-muted mt-2">{current.id ? 'Только ручные записи. Изменения после матчей не рассчитываются.' : 'Демопрофиль. Изменения действуют только в текущем сеансе.'}</p>
      <div className="samples">
        <div><p>Текущий MMR</p><strong>{last ? number(last.value) : '—'}</strong></div>
        <div><p>Максимум за всё время</p><strong>{number(Math.max(...all))}</strong></div>
        <div><p>Минимум за всё время</p><strong>{number(Math.min(...all))}</strong></div>
        <div><p>За выбранный период</p><strong className={delta == null ? '' : delta < 0 ? 'text-loss':'text-win'}>{delta == null ? '—' : (delta>0?'+':'') + number(delta)}</strong></div>
      </div>
      {current.goal && <div className="goal">
        <div className="section-head"><span>Цель · {number(current.goal)} MMR</span>
          {last && <span>{current.goal>last.value ? 'Осталось ' + number(current.goal-last.value) : 'Цель достигнута'}</span>}</div>
        <progress max={current.goal} value={last?.value ?? 0} />
      </div>}
    </section>
    <section className="panel padded">
      <div className="section-head"><h2>Динамика рейтинга</h2>
        <select aria-label="Период рейтинга" value={days} onChange={e=>setDays(Number(e.target.value))}>
          <option value="0">Всё время</option>{[7,30,90].map(n=><option value={n} key={n}>{n} дней</option>)}
        </select>
      </div>
      {visible.length < 2 ? <p className="empty">Для расчёта изменения нужны две записи за выбранный период.</p> :
        <div className="chart rating-chart">
          <ResponsiveContainer height="100%" width="100%" minWidth={0}>
            <AreaChart data={visible} margin={{top:15,right:28,bottom:5}}>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
              <XAxis dataKey="time" tickFormatter={date} tick={{fill:'var(--color-muted)'}} minTickGap={26} tickMargin={8} axisLine={false} tickLine={false} />
              <YAxis domain={['auto','auto']} tick={{fill:'var(--color-muted)'}} axisLine={false} tickLine={false} />
              <Tooltip labelFormatter={v=>new Date(Number(v)).toLocaleString('ru-RU')} contentStyle={{backgroundColor:'var(--winter-sidebar)',borderColor:'var(--winter-control-border)'}} />
              <Area name="MMR" dataKey="value" type="linear" stroke="var(--color-accent)" fill="var(--winter-chart-fill)" strokeWidth={2.5} dot={visible.length<50} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>}
    </section>
    <section className="panel padded">
      <h2 className="mb-3">Ручные записи</h2>
      {!visible.length && <p className="text-muted">В этом периоде нет записей.</p>}
      {visible.slice(-limit).reverse().map(r=><div className="record" key={r.id}>
        <span>{new Date(r.time).toLocaleString('ru-RU')}</span><strong>{number(r.value)} MMR</strong>
        <button className="icon-button" aria-label="Исправить запись" onClick={()=>open(r)}><Pencil size={16}/></button>
      </div>)}
      {visible.length>limit && <button className="link mt-3" onClick={()=>setLimit(limit+20)}>Показать ещё</button>}
    </section>
    {edit && <Modal title={edit==='add'?'Записать MMR':edit==='goal'?'Цель по MMR':'Исправить запись'} close={()=>setEdit(undefined)}>
      <form onSubmit={e=>{e.preventDefault(); if(valid) void submit()}}>
        <input autoFocus placeholder="MMR" inputMode="numeric" maxLength={5} aria-label="MMR" value={value} onChange={e=>setValue(e.target.value)}/>
        {error && <p className="text-loss mt-3">{error}</p>}
        <div className="flex gap-4 mt-5 justify-end">
          {edit==='goal' && current.goal && <button type="button" className="link mr-auto" onClick={async()=>{
            try { await saveGoal(null); setEdit(undefined) } catch(e){ setError(String(e)) }
          }}>Убрать цель</button>}
          <button type="button" onClick={()=>setEdit(undefined)}>Отмена</button>
          <button disabled={!valid||sending} className="primary">Сохранить</button>
        </div>
      </form>
    </Modal>}
  </>
}
