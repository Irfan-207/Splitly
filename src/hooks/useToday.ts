import { useSyncExternalStore } from 'react'

let today = new Date()
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | undefined

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (!timer) {
    timer = setInterval(() => {
      const next = new Date()
      if (
        next.getFullYear() === today.getFullYear() &&
        next.getMonth() === today.getMonth() &&
        next.getDate() === today.getDate()
      )
        return
      today = next
      listeners.forEach((notify) => notify())
    }, 60_000)
  }

  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && timer) {
      clearInterval(timer)
      timer = undefined
    }
  }
}

function getSnapshot() {
  return today
}

export function useToday() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
