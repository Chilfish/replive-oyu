import { useEffect, useState } from 'react'
import type { Theme } from '~/stores/appConfig'
import { resolveTheme, useAppConfigStore } from '~/stores/appConfig'

/** 当前生效的明暗，跟随 store 与系统偏好。 */
export function useResolvedTheme(): 'light' | 'dark' {
  const theme = useAppConfigStore((state) => state.theme)
  const systemDark = useSystemDark()
  return theme === 'system' ? (systemDark ? 'dark' : 'light') : theme
}

function useSystemDark(): boolean {
  const [dark, setDark] = useState(() => {
    if (typeof window === 'undefined') return false
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  })

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => setDark(query.matches)
    query.addEventListener('change', onChange)
    onChange()
    return () => query.removeEventListener('change', onChange)
  }, [])

  return dark
}

export function themeLabel(theme: Theme): string {
  return theme === 'system' ? '跟随系统' : theme === 'dark' ? '深色' : '浅色'
}

export { resolveTheme }
