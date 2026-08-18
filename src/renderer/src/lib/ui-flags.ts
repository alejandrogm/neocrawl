import { useSyncExternalStore } from 'react'

let architecture = false
const subs = new Set<() => void>()

function emit(): void {
  for (const s of subs) s()
}

export function setArchitecture(on: boolean): void {
  if (architecture === on) return
  architecture = on
  emit()
}

export function useArchitecture(): boolean {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb)
      return () => {
        subs.delete(cb)
      }
    },
    () => architecture
  )
}
