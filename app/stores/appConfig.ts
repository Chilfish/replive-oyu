import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Theme = 'light' | 'dark' | 'system'

export interface AppConfigs {
  theme: Theme
  /** 整屏显示译文；单条展开记在时间线内，不持久化。 */
  showTranslation: boolean
}

interface AppConfigState extends AppConfigs {
  setTheme: (theme: Theme) => void
  setShowTranslation: (show: boolean) => void
}

export const useAppConfigStore = create<AppConfigState>()(
  persist(
    (set) => ({
      theme: 'system',
      showTranslation: false,
      setTheme: (theme) => set({ theme }),
      setShowTranslation: (showTranslation) => set({ showTranslation }),
    }),
    {
      name: 'app-config-store',
      version: 3,
    },
  ),
)

/** 解析后的实际明暗，供按钮图标与图表配色使用。 */
export function resolveTheme(theme: Theme): 'light' | 'dark' {
  if (theme !== 'system') return theme
  if (typeof window === 'undefined') return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}
