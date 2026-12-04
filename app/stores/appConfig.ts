import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Theme = 'light' | 'dark' | 'system'

export interface AppConfigs {
  theme: Theme
}

interface AppConfigState extends AppConfigs {
  setTheme: (theme: Theme) => void
}

export const useAppConfigStore = create<AppConfigState>()(
  persist(
    (set) => ({
      theme: 'system',
      setTheme: (theme) => set({ theme }),
    }),
    {
      name: 'app-config-store',
      version: 2,
    },
  ),
)

/** 解析后的实际明暗，供按钮图标与图表配色使用。 */
export function resolveTheme(theme: Theme): 'light' | 'dark' {
  if (theme !== 'system') return theme
  if (typeof window === 'undefined') return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}
