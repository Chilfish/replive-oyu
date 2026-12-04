import { useEffect } from 'react'
import { useAppConfigStore } from '~/stores/appConfig'

interface ThemeProviderProps {
  children: React.ReactNode
}

/** 把 store 里的主题落到 `<html>` 的 class，系统偏好变化也即时反映。 */
export function ThemeProvider({ children }: ThemeProviderProps) {
  const theme = useAppConfigStore((state) => state.theme)

  useEffect(() => {
    const root = window.document.documentElement
    const media = window.matchMedia('(prefers-color-scheme: dark)')

    const apply = () => {
      const resolved = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme
      root.classList.remove('light', 'dark')
      root.classList.add(resolved)
      root.style.colorScheme = resolved
    }

    apply()
    if (theme !== 'system') return
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])

  return <>{children}</>
}
