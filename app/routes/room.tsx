import {
  CalendarDaysIcon,
  EllipsisIcon,
  FileJsonIcon,
  Info,
  LanguagesIcon,
  LinkIcon,
  PaletteIcon,
  SearchIcon,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useSearchParams } from 'react-router'
import { DateJumpDialog } from '~/components/shared/date-jump-dialog'
import { UserAvatar } from '~/components/shared/media'
import { MediaLightbox } from '~/components/shared/media-lightbox'
import { SearchPanel } from '~/components/shared/search-panel'
import { LoadError } from '~/components/shared/states'
import type { TimelineHandle } from '~/components/shared/timeline'
import { Button } from '~/components/ui/button'
import {
  Menu,
  MenuCheckboxItem,
  MenuItem,
  MenuLinkItem,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubPopup,
  MenuSubTrigger,
  MenuTrigger,
} from '~/components/ui/menu'
import { SegmentedControl, SegmentedControlItem } from '~/components/ui/segmented-control'
import { toastManager } from '~/components/ui/toast'
import type { LightboxState, RoomOutletContext } from '~/lib/archive/context'
import { roomLoader } from '~/lib/archive/loaders'
import { createMediaTools } from '~/lib/archive/media'
import { generateSEOMeta } from '~/lib/seo'
import { cn } from '~/lib/utils'
import type { Theme } from '~/stores/appConfig'
import { useAppConfigStore } from '~/stores/appConfig'
import type { Route } from './+types/room'

const TABS = [
  { to: '', label: '时间线' },
  { to: 'stats', label: '统计' },
  { to: 'media', label: '媒体' },
] as const

const THEMES: { value: Theme; label: string }[] = [
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
  { value: 'system', label: '跟随系统' },
]

export function meta(_: Route.MetaArgs) {
  return generateSEOMeta({ title: '聊天记录' })
}

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  return roomLoader(params.slug)
}

export default function RoomLayout({ loaderData }: Route.ComponentProps) {
  const { room, slug, oshiSlug, data, media, dataset, error } = loaderData
  const [searchParams, setSearchParams] = useSearchParams()
  const { pathname } = useLocation()
  const [lightbox, setLightbox] = useState<LightboxState | null>(null)
  const [dateOpen, setDateOpen] = useState(false)
  const timelineRef = useRef<TimelineHandle>(null)
  const lookup = createMediaTools(media)
  const theme = useAppConfigStore((state) => state.theme)
  const setTheme = useAppConfigStore((state) => state.setTheme)
  const showTranslation = useAppConfigStore((state) => state.showTranslation)
  const setShowTranslation = useAppConfigStore((state) => state.setShowTranslation)

  const openSearch = useCallback(() => {
    setSearchParams(
      (prev) => {
        prev.set('q', '')
        return prev
      },
      { replace: true },
    )
  }, [setSearchParams])

  const closeSearch = useCallback(() => {
    setSearchParams(
      (prev) => {
        prev.delete('q')
        return prev
      },
      { replace: true },
    )
  }, [setSearchParams])

  useEffect(() => {
    function onKeydown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault()
        openSearch()
      }
    }
    window.addEventListener('keydown', onKeydown)
    return () => window.removeEventListener('keydown', onKeydown)
  }, [openSearch])

  if (error || !room || !data) return <LoadError message={error ?? '房间不存在'} />

  const mediaMessages = data.messages.filter((message) => message.type === 'image' || message.type === 'video')
  const base = `/r/${slug ?? room.id}`
  const tabHref = (to: string) => (to === '' ? base : `${base}/${to}`)
  const tabActive = (to: string) => {
    if (to === '') return pathname === base || pathname === `${base}/`
    return pathname === tabHref(to)
  }
  const context: RoomOutletContext = {
    room,
    data,
    media,
    lookup,
    timelineRef,
    openLightbox: setLightbox,
  }

  async function copyRoomLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${base}`)
      toastManager.add({
        title: '已复制房间链接',
        type: 'success',
        timeout: 2400,
      })
    } catch {
      toastManager.add({
        title: '复制失败，请检查浏览器剪贴板权限',
        type: 'error',
        timeout: 3600,
      })
    }
  }

  return (
    <div className="flex h-svh flex-col bg-canvas">
      <header className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1.5 border-b bg-background/85 px-3 py-2 backdrop-blur supports-backdrop-filter:bg-background/72 sm:px-4">
        <Link
          aria-label={`查看 ${room.owner?.displayName ?? 'Replive'} 的资料`}
          className="flex min-w-0 items-center gap-2 rounded-lg pe-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          to={oshiSlug ? `/oshi/${oshiSlug}` : '/'}
        >
          <UserAvatar className="size-8" lookup={lookup} user={room.owner} />
          <span className="min-w-0">
            <span className="block truncate font-medium text-sm leading-tight">
              {room.owner?.displayName ?? 'Replive'}
            </span>
            <span className="block text-muted-foreground text-xs leading-tight tabular-nums">
              {room.messageCount.toLocaleString('zh-CN')}
              {' 条消息'}
            </span>
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-0.5 max-sm:ms-auto sm:order-last">
          <Button aria-label="搜索消息" onClick={openSearch} size="icon-sm" variant="ghost">
            <SearchIcon aria-hidden="true" />
          </Button>
          <Menu>
            <MenuTrigger render={<Button aria-label="更多操作" size="icon-sm" variant="ghost" />}>
              <EllipsisIcon aria-hidden="true" />
            </MenuTrigger>
            <MenuPopup align="end" sideOffset={6}>
              {TABS.map((tab) => {
                const active = tabActive(tab.to)
                return (
                  <MenuLinkItem
                    aria-current={active ? 'page' : undefined}
                    className={cn('sm:hidden', active ? 'font-medium text-foreground' : 'text-muted-foreground')}
                    key={tab.label}
                    render={<Link preventScrollReset to={tabHref(tab.to)} />}
                  >
                    {tab.label}
                  </MenuLinkItem>
                )
              })}
              <MenuSeparator className="sm:hidden" />
              <MenuItem onClick={() => setDateOpen(true)}>
                <CalendarDaysIcon aria-hidden="true" />
                跳转日期
              </MenuItem>
              <MenuItem onClick={copyRoomLink}>
                <LinkIcon aria-hidden="true" />
                复制房间链接
              </MenuItem>
              {dataset && (
                <MenuLinkItem href={`${dataset}/rooms/${room.id}/messages.json`} rel="noreferrer" target="_blank">
                  <FileJsonIcon aria-hidden="true" />
                  原始 JSON
                </MenuLinkItem>
              )}
              <MenuSeparator />
              <MenuCheckboxItem checked={showTranslation} onCheckedChange={setShowTranslation}>
                <LanguagesIcon aria-hidden="true" />
                显示译文
              </MenuCheckboxItem>
              <MenuSeparator />
              <MenuSub>
                <MenuSubTrigger>
                  <PaletteIcon aria-hidden="true" />
                  外观
                </MenuSubTrigger>
                <MenuSubPopup>
                  <MenuRadioGroup onValueChange={(value) => setTheme(value as Theme)} value={theme}>
                    {THEMES.map((item) => (
                      <MenuRadioItem key={item.value} value={item.value}>
                        {item.label}
                      </MenuRadioItem>
                    ))}
                  </MenuRadioGroup>
                </MenuSubPopup>
              </MenuSub>
              <MenuSeparator />
              <MenuItem render={<Link to="/about" />}>
                <Info aria-hidden="true" />
                关于归档
              </MenuItem>
            </MenuPopup>
          </Menu>
        </div>

        <div className="hidden w-full justify-center sm:contents">
          <SegmentedControl className="sm:ms-auto">
            {TABS.map((tab) => {
              const active = tabActive(tab.to)
              return (
                <SegmentedControlItem
                  aria-current={active ? 'page' : undefined}
                  key={tab.label}
                  render={<Link preventScrollReset to={tabHref(tab.to)} />}
                >
                  {tab.label}
                </SegmentedControlItem>
              )
            })}
          </SegmentedControl>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col">
        <Outlet context={context} />
      </main>

      <SearchPanel
        messages={data.messages}
        onClose={closeSearch}
        onSelect={(message) => {
          timelineRef.current?.scrollToMessage(message.id)
        }}
        open={searchParams.has('q')}
      />
      <MediaLightbox
        lookup={lookup}
        messages={mediaMessages}
        onClose={() => setLightbox(null)}
        onNavigate={(message) =>
          setLightbox({
            kind: message.type === 'video' ? 'video' : 'image',
            message,
          })
        }
        state={lightbox}
      />
      <DateJumpDialog
        days={data.days}
        onOpenChange={setDateOpen}
        onPick={(date) => timelineRef.current?.jumpToDate(date)}
        open={dateOpen}
      />
    </div>
  )
}
