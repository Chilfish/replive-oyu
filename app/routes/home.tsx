import { ArrowRight, CalendarDaysIcon, ImagesIcon } from 'lucide-react'
import { Link } from 'react-router'
import { UserAvatar } from '~/components/shared/media'
import { LoadError } from '~/components/shared/states'
import { coreLoader } from '~/lib/archive/loaders'
import type { MediaTools } from '~/lib/archive/media'
import { createMediaTools } from '~/lib/archive/media'
import type { Oshi, Room } from '~/lib/archive/schema'
import { createArchiveSlugs, roomSlug } from '~/lib/archive/slug'
import { generateSEOMeta, siteConfig } from '~/lib/seo'
import { dateLabel } from '~/lib/time'
import type { Route } from './+types/home'

export function meta(_: Route.MetaArgs) {
  return generateSEOMeta({
    title: '聊天记录归档',
    description: siteConfig.description,
  })
}

export async function clientLoader(_: Route.ClientLoaderArgs) {
  return coreLoader()
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { core, media, error } = loaderData

  if (error || !core) return <LoadError message={error ?? '未知错误'} />

  const lookup = createMediaTools(media)
  const slugs = createArchiveSlugs(core)
  const rooms = core.rooms.filter((room) => room.messageCount > 0)
  const roomsWithOshi = new Set(rooms.map((room) => room.owner?.oshiId).filter(Boolean))
  // 没有聊天房间但仍有日程或视频的艺人，也单独列出。
  const extraOshis = core.oshis.filter((oshi) => !roomsWithOshi.has(oshi.id))

  if (!rooms.length && !core.oshis.length) return <LoadError message="归档数据中没有房间。" />

  return (
    <div className="min-h-svh bg-canvas">
      <main className="mx-auto flex min-h-svh w-full max-w-2xl flex-col gap-8 px-5 py-8 sm:py-12">
        <header className="flex flex-col gap-1.5">
          <h1 className="font-heading font-semibold text-2xl tracking-tight">聊天记录归档</h1>
          <p className="text-muted-foreground">
            {`${core.manifest.counts.messages.toLocaleString('zh-CN')} 条消息，${core.manifest.stats.daysWithMessages} 天`}
          </p>
        </header>

        <ul className="flex flex-col gap-3">
          {rooms.map((room) => (
            <li key={room.id}>
              <RoomCard lookup={lookup} room={room} />
            </li>
          ))}
        </ul>

        {extraOshis.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="font-medium text-sm">其他艺人</h2>
            <ul className="flex flex-col gap-3">
              {extraOshis.map((oshi) => (
                <li key={oshi.id}>
                  <OshiCard lookup={lookup} oshi={oshi} slug={slugs.oshi(oshi)} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <footer className="mt-auto flex items-center justify-between gap-3 border-t pt-4 text-muted-foreground text-xs">
          <p>非官方存档，内容版权归原作者所有。</p>
          <Link className="shrink-0 underline underline-offset-2 hover:text-foreground" to="/about">
            关于归档
          </Link>
        </footer>
      </main>
    </div>
  )
}

function RoomCard({ room, lookup }: { room: Room; lookup: MediaTools }) {
  const name = room.owner?.displayName ?? 'Replive'
  return (
    <Link
      className="group flex flex-col gap-4 rounded-2xl border bg-card p-4 outline-none transition-colors hover:border-foreground/20 focus-visible:ring-2 focus-visible:ring-ring sm:p-5"
      to={`/r/${roomSlug(room)}`}
    >
      <div className="flex items-center gap-3">
        <UserAvatar className="size-12" lookup={lookup} user={room.owner} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{name}</p>
          <p className="text-muted-foreground text-sm">
            {room.owner?.username ? `@${room.owner.username}` : '只读归档'}
          </p>
        </div>
        <ArrowRight
          aria-hidden="true"
          className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
        />
      </div>

      {room.owner?.bio && (
        <p className="text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
          {room.owner.bio.split('\n').filter(Boolean).slice(0, 3).join(' ')}
        </p>
      )}

      <dl className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <dt className="sr-only">消息数</dt>
          <dd className="tabular-nums">{room.messageCount.toLocaleString('zh-CN')} 条消息</dd>
        </div>
        {room.firstMessageDate && room.lastMessageDate && (
          <div className="flex items-center gap-1.5">
            <CalendarDaysIcon aria-hidden="true" className="size-3.5" />
            <dt className="sr-only">时间范围</dt>
            <dd>{`${dateLabel(room.firstMessageDate)} 起`}</dd>
          </div>
        )}
        {room.mediaCount && (
          <div className="flex items-center gap-1.5">
            <ImagesIcon aria-hidden="true" className="size-3.5" />
            <dt className="sr-only">媒体</dt>
            <dd className="tabular-nums">{room.mediaCount.images + room.mediaCount.videos} 个媒体</dd>
          </div>
        )}
      </dl>
    </Link>
  )
}

function OshiCard({ oshi, lookup, slug }: { oshi: Oshi; lookup: MediaTools; slug: string }) {
  return (
    <Link
      className="group flex items-center gap-3 rounded-2xl border bg-card p-4 outline-none transition-colors hover:border-foreground/20 focus-visible:ring-2 focus-visible:ring-ring"
      to={`/oshi/${slug}`}
    >
      <UserAvatar className="size-12" lookup={lookup} user={{ ...oshi, avatar: oshi.avatar ?? undefined }} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{oshi.name ?? '艺人'}</p>
        <p className="text-muted-foreground text-sm">日程与直播回顾</p>
      </div>
      <ArrowRight
        aria-hidden="true"
        className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
      />
    </Link>
  )
}
