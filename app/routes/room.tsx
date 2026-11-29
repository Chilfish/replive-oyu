import type { Route } from './+types/room'
import { Info, SearchIcon } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useSearchParams } from 'react-router'
import { UserAvatar } from '~/components/shared/media'
import { MediaLightbox } from '~/components/shared/media-lightbox'
import { SearchPanel } from '~/components/shared/search-panel'
import { LoadError } from '~/components/shared/states'
import type { TimelineHandle } from '~/components/shared/timeline'
import { Button } from '~/components/ui/button'
import { SegmentedControl, SegmentedControlItem } from '~/components/ui/segmented-control'
import type { LightboxState, RoomOutletContext } from '~/lib/archive/context'
import { createMediaTools } from '~/lib/archive/media'
import { roomLoader } from '~/lib/archive/loaders'
import { generateSEOMeta } from '~/lib/seo'

const TABS = [
  { to: '', label: '时间线' },
  { to: 'stats', label: '统计' },
  { to: 'media', label: '媒体' },
] as const

export function meta(_: Route.MetaArgs) {
  return generateSEOMeta({ title: '聊天记录' })
}

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  return roomLoader(params.roomId)
}

export default function RoomLayout({ loaderData }: Route.ComponentProps) {
  const { room, data, media, error } = loaderData
  const [searchParams, setSearchParams] = useSearchParams()
  const { pathname } = useLocation()
  const [lightbox, setLightbox] = useState<LightboxState | null>(null)
  const timelineRef = useRef<TimelineHandle>(null)
  const lookup = createMediaTools(media)

  const openSearch = useCallback(() => {
    setSearchParams((prev) => {
      prev.set('q', '')
      return prev
    }, { replace: true })
  }, [setSearchParams])

  const closeSearch = useCallback(() => {
    setSearchParams((prev) => {
      prev.delete('q')
      return prev
    }, { replace: true })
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

  if (error || !room || !data)
    return <LoadError message={error ?? '房间不存在'} />

  const base = `/r/${room.id}`
  const context: RoomOutletContext = {
    room,
    data,
    lookup,
    timelineRef,
    openLightbox: setLightbox,
  }

  return (
    <div className="flex h-svh flex-col bg-background">
      <header className="flex shrink-0 items-center gap-3 border-b px-4 py-2">
        <Link aria-label="返回首页" className="flex min-w-0 items-center gap-2" to="/">
          <UserAvatar className="size-9" lookup={lookup} user={room.owner} />
          <span className="truncate font-medium text-sm">{room.owner?.displayName ?? 'Replive'}</span>
        </Link>
        <span className="ms-auto flex items-center gap-1">
          <Button aria-label="搜索消息" onClick={openSearch} size="icon-sm" variant="ghost">
            <SearchIcon aria-hidden="true" />
          </Button>
          <Button aria-label="关于归档" render={<Link to="/about" />} size="icon-sm" variant="ghost">
            <Info aria-hidden="true" />
          </Button>
        </span>
      </header>

      <nav aria-label="房间视图" className="shrink-0 px-4 py-2">
        <SegmentedControl>
          {TABS.map((tab) => {
            const href = tab.to === '' ? base : `${base}/${tab.to}`
            const active = tab.to === ''
              ? pathname === base || pathname === `${base}/`
              : pathname === href
            return (
              <SegmentedControlItem
                aria-current={active ? 'page' : undefined}
                key={tab.label}
                render={<Link preventScrollReset to={href} />}
              >
                {tab.label}
              </SegmentedControlItem>
            )
          })}
        </SegmentedControl>
      </nav>

      <main className="flex min-h-0 flex-1 flex-col">
        <Outlet context={{ ...context, timelineRef }} />
      </main>

      <SearchPanel
        messages={data.messages}
        onClose={closeSearch}
        onSelect={message => timelineRef.current?.scrollToMessage(message.id)}
        open={searchParams.has('q')}
      />
      <MediaLightbox lookup={lookup} onClose={() => setLightbox(null)} state={lightbox} />
    </div>
  )
}
