import { ArrowLeftIcon, CalendarDaysIcon, ChevronRightIcon, MessageCircleIcon, PlayIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { UserAvatar } from '~/components/shared/media'
import { ScheduleList } from '~/components/shared/schedule-list'
import { LoadError } from '~/components/shared/states'
import { Dialog, DialogDescription, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from '~/components/ui/dialog'
import type { OshiLoaderData } from '~/lib/archive/loaders'
import { oshiLoader } from '~/lib/archive/loaders'
import { createMediaTools } from '~/lib/archive/media'
import { hasContent, monthLabel, splitSchedules } from '~/lib/archive/schedule'
import { roomSlug } from '~/lib/archive/slug'
import type { VideoSession } from '~/lib/archive/video'
import { groupVideosBySession } from '~/lib/archive/video'
import { generateSEOMeta } from '~/lib/seo'
import { dateLabel, dateShort, jstDate } from '~/lib/time'
import type { Route } from './+types/oshi'

/** 资料页只露最近几条安排，完整列表在活动页。 */
const UPCOMING_PREVIEW = 4

export function meta({ matches }: Route.MetaArgs) {
  // clientLoader 的数据不进 meta 参数，从父级匹配里取。
  const data = matches.at(-1)?.loaderData as OshiLoaderData | undefined
  const name = data?.oshi?.name ?? '艺人'
  return generateSEOMeta({ title: name, canonical: data?.slug ? `/oshi/${data.slug}` : undefined })
}

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  return oshiLoader(params.slug ?? '')
}

export default function OshiPage({ loaderData }: Route.ComponentProps) {
  const { oshi, slug, detail, media, error } = loaderData as OshiLoaderData
  const [playing, setPlaying] = useState<VideoSession | null>(null)

  const lookup = useMemo(() => createMediaTools(media), [media])
  const scheduleSplit = useMemo(
    () => (detail ? splitSchedules(detail.schedules.filter(hasContent), detail.now) : null),
    [detail],
  )
  const upcoming = scheduleSplit?.upcoming.slice(0, UPCOMING_PREVIEW) ?? []
  const sessions = useMemo(() => groupVideosBySession(detail?.videos ?? []), [detail?.videos])
  // 日程横跨两年，条数不如时间范围能说明「这份归档覆盖到哪儿」。
  const scheduleRange = useMemo(() => {
    const past = scheduleSplit?.past
    const first = past?.[0]
    if (!first) return null
    return `${monthLabel(jstDate(Date.parse(first.startAt)).slice(0, 7))} 至今 · ${past.length} 条`
  }, [scheduleSplit])

  if (error || !oshi || !detail) return <LoadError message={error ?? '艺人不存在'} />

  const user = detail.summary.user
  const name = user?.displayName ?? oshi.name ?? '艺人'
  const primeMessage = detail.prime?.messages.at(-1)

  return (
    <div className="min-h-svh bg-canvas">
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-7 px-5 py-6 sm:py-10">
        <Link
          className="inline-flex w-fit items-center gap-1.5 text-muted-foreground text-sm hover:text-foreground"
          to="/"
        >
          <ArrowLeftIcon aria-hidden="true" className="size-4" />
          返回归档
        </Link>

        <header className="flex flex-col gap-4">
          {user?.background && (
            <div className="relative overflow-hidden rounded-2xl">
              <img
                alt=""
                className="h-28 w-full object-cover sm:h-36"
                decoding="async"
                src={lookup.src(lookup.entryOf(user.background), 'w1600') ?? user.background}
              />
            </div>
          )}
          <div className="flex items-center gap-3.5 px-1">
            <UserAvatar className="size-16" lookup={lookup} user={user} />
            <div className="flex min-w-0 flex-col gap-0.5">
              <h1 className="truncate font-heading font-semibold text-xl">{name}</h1>
              <p className="truncate text-muted-foreground text-sm tabular-nums">
                {[
                  user?.username ? `@${user.username}` : null,
                  typeof user?.followerCount === 'number'
                    ? `${user.followerCount.toLocaleString('zh-CN')} 位粉丝`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          </div>
          {user?.bio && (
            <p className="whitespace-pre-wrap px-1 text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
              {user.bio}
            </p>
          )}
        </header>

        <nav className="overflow-hidden rounded-xl border bg-card">
          {detail.room && (
            <ArchiveEntry
              icon={<MessageCircleIcon aria-hidden="true" />}
              meta={`${detail.room.messageCount.toLocaleString('zh-CN')} 条消息`}
              title="聊天记录"
              to={`/r/${roomSlug(detail.room)}`}
            />
          )}
          <ArchiveEntry
            bordered={Boolean(detail.room)}
            icon={<CalendarDaysIcon aria-hidden="true" />}
            meta={scheduleRange ?? '还没有记录'}
            title="日程"
            to={`/oshi/${slug ?? oshi.id}/schedule`}
          />
        </nav>

        {upcoming.length > 0 && (
          <section className="flex flex-col gap-2">
            <h2 className="font-medium text-sm">接下来</h2>
            <ScheduleList grouped={false} items={upcoming} lookup={lookup} />
          </section>
        )}

        {sessions.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="font-medium text-sm">{`直播回顾 ${sessions.length} 场`}</h2>
            {/* 竖屏海报按 2 × N 排列，桌面一行四列。 */}
            <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {sessions.map((session) => (
                <li key={session.date}>
                  <SessionCard lookup={lookup} onOpen={() => setPlaying(session)} session={session} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {primeMessage?.text && (
          <section className="flex flex-col gap-2">
            <h2 className="font-medium text-sm">关注后收到的消息</h2>
            <blockquote className="rounded-xl border bg-card p-4">
              <p className="whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]">
                {primeMessage.text}
              </p>
              <footer className="mt-2 text-muted-foreground text-xs tabular-nums">
                {dateShort(primeMessage.date)}
              </footer>
            </blockquote>
          </section>
        )}
      </main>

      <SessionDialog lookup={lookup} onClose={() => setPlaying(null)} session={playing} />
    </div>
  )
}

function ArchiveEntry({
  to,
  title,
  meta,
  icon,
  bordered,
}: {
  to: string
  title: string
  meta: string
  icon: ReactNode
  bordered?: boolean
}) {
  return (
    <Link
      className={`group flex items-center gap-3 px-4 py-3.5 outline-none transition-colors hover:bg-accent/40 focus-visible:bg-accent/40 ${bordered ? 'border-t' : ''}`}
      to={to}
    >
      <span className="text-muted-foreground [&_svg]:size-4.5">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-sm">{title}</span>
        <span className="block text-muted-foreground text-xs tabular-nums">{meta}</span>
      </span>
      <ChevronRightIcon
        aria-hidden="true"
        className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
      />
    </Link>
  )
}

function SessionCard({
  session,
  lookup,
  onOpen,
}: {
  session: VideoSession
  lookup: ReturnType<typeof createMediaTools>
  onOpen: () => void
}) {
  const poster = lookup.src(lookup.entryOf(session.posterUrl), 'w1600')
  const minutes = Math.max(1, Math.round(session.durationMs / 60000))

  return (
    <button
      className="group relative block w-full overflow-hidden rounded-xl bg-muted text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onClick={onOpen}
      type="button"
    >
      {poster ? (
        <img alt="" className="aspect-[9/16] w-full object-cover" decoding="async" loading="lazy" src={poster} />
      ) : (
        <span className="block aspect-[9/16]" />
      )}
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex size-9 items-center justify-center rounded-full bg-background/85 shadow-sm transition-transform group-hover:scale-105">
          <PlayIcon aria-hidden="true" className="translate-x-px" />
        </span>
      </span>
      <span className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-gradient-to-t from-black/60 to-transparent px-2 pt-8 pb-2 text-white">
        <span className="whitespace-nowrap font-medium text-xs tabular-nums">{dateShort(session.date)}</span>
        <span className="text-white/80 text-xs tabular-nums">{`${session.clips.length} 段 · ${minutes} 分`}</span>
      </span>
    </button>
  )
}

/** 原视频地址已过期，归档保留字幕；弹层展示整场记录。 */
function SessionDialog({
  session,
  lookup,
  onClose,
}: {
  session: VideoSession | null
  lookup: ReturnType<typeof createMediaTools>
  onClose: () => void
}) {
  const poster = lookup.src(lookup.entryOf(session?.posterUrl), 'w1600')
  const minutes = session ? Math.max(1, Math.round(session.durationMs / 60000)) : 0

  return (
    <Dialog onOpenChange={(open) => !open && onClose()} open={Boolean(session)}>
      <DialogPopup className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{session ? dateLabel(session.date) : ''}</DialogTitle>
          <DialogDescription>
            {session ? `${session.clips.length} 段 · ${minutes} 分 · 原视频已失效，这里是字幕记录` : ''}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel className="flex flex-col gap-4">
          {poster && (
            <img alt="" className="aspect-[9/16] w-32 rounded-lg bg-muted object-cover" decoding="async" src={poster} />
          )}
          <p className="whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]">{session?.text}</p>
        </DialogPanel>
      </DialogPopup>
    </Dialog>
  )
}
