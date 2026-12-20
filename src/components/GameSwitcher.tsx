import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown, Crosshair, Swords } from 'lucide-react'
import type { Game } from '../services/deadlock'

const games = {
  dota: { label:'Dota 2', Icon:Swords },
  deadlock: { label:'Deadlock', Icon:Crosshair },
} as const

export function GameSwitcher({game,choose}:{game:Game;choose:(value:Game)=>void}) {
  const [open,setOpen] = useState(false)
  const menuId = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(()=>{
    if (!open) return
    function outside(event: Event) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown',outside)
    document.addEventListener('focusin',outside)
    return () => {
      document.removeEventListener('pointerdown',outside)
      document.removeEventListener('focusin',outside)
    }
  },[open])
  const {label,Icon} = games[game]
  return <div ref={root} className="game-switch" onKeyDown={event=>{
    if (open && event.key==='Escape') { setOpen(false); trigger.current?.focus() }
  }}>
    <button ref={trigger} type="button" className="user game-trigger" aria-expanded={open}
      aria-controls={menuId} aria-label={'Выбрать игру · '+label} title={'Выбрать игру · '+label} onClick={()=>setOpen(!open)}>
      <Icon size={17}/><span>{label}</span><ChevronDown size={14}/>
    </button>
    {open && <div className="panel popover game-options" id={menuId} aria-label="Игры">
      {(Object.keys(games) as Game[]).map(value=>{
        const {label:title,Icon:ItemIcon} = games[value]
        return <button key={value} type="button" aria-pressed={game===value}
          onClick={()=>{setOpen(false);choose(value);trigger.current?.focus()}}>
          <ItemIcon size={17}/>{title}
        </button>
      })}
    </div>}
  </div>
}
