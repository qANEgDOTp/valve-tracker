import { useEffect, useRef, useState } from 'react'
import { loadDeadlock, type DeadlockSnapshot } from '../services/deadlock'

type View = { id: number; data?: DeadlockSnapshot; error?: string; busy: boolean }
export function useDeadlock(enabled: boolean, id: number) {
  const [view, setView] = useState<View>()
  const [attempt, setAttempt] = useState(0)
  const requested = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (!enabled || !id) return
    let active = true
    setView(previous => ({ id, busy:true, data:previous?.id===id ? previous.data : undefined }))
    const refresh = requested.current === id
    requested.current = undefined
    loadDeadlock(id,refresh).then(data => {
      if (active) setView({id,data,busy:false})
    }, error => {
      if (active) setView(previous => ({id,busy:false,error:String(error),data:previous?.id===id?previous.data:undefined}))
    })
    return () => { active = false }
  },[enabled,id,attempt])

  return {
    busy: enabled && !!id && (view?.id!==id || !!view.busy),
    data: view?.id===id ? view.data : undefined,
    error: view?.id===id ? view.error : undefined,
    refresh: () => { requested.current=id; setAttempt(n=>n+1) },
  }
}
