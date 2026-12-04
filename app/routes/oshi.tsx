import { ArrowLeftIcon, CalendarDaysIcon, MessageCircleIcon, PlayIcon, UsersIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { UserAvatar } from '~/components/shared/media'
import { LoadError } from '~/components/shared/states'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { Dialog, DialogPopup } from '~/components/ui/dialog'
import type { OshiLoaderData } from '~/lib/archive/loaders'
import { oshiLoader } from '~/lib/archive/loaders'
import { createMediaTools } from '~/lib/archive/media'
import type { Video } from '~/lib/archive/schema'
import { generateSEOMeta } from '~/lib/seo'
import { dateShort } from '~/lib/time'
import type { Route } from './+types/oshi'

export function meta({ matches }: Route.MetaArgs) {
  // clientLoader 的数据不进 meta 参数，从父级匹配里取。
  const data = matches.at(-1)?.loaderData as OshiLoaderData | undefined
  const name = data?.oshi?.name ?? '艺人'
  return generateSEOMeta({ title: name, canonical: data?.oshi ? `/oshi/${data.oshi.id}` : undefined })
}

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  return oshiLoader(params.oshiId ?? '')
}

export default function OshiPage({ loaderData }: Route.ComponentProps) {
  const { oshi, detail, media, error } = loaderData as OshiLoaderData
  const [playing, setPlaying] = useState<Video | null>(null)

  const lookup = useMemo(() => createMediaTools(media), [media])

  if (error || !oshi || !detail) return <LoadError message={error ?? '艺人不存在'} />

  const user = detail.summary.user
  const name = user?.displayName ?? oshi.name ?? '艺人'
  const room = detail.roomId ? `/r/${detail.roomId}` : null
  const primeMessage = detail.prime?.messages.at(-1)
  const primeText = primeMessage?.text
  const primeDate = primeMessage?.date

  return (
    <div className="min-h-svh bg-canvas">
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-5 py-6 sm:py-10">
        <Link className="inline-flex items-center gap-1.5 text-muted-foreground text-sm hover:text-foreground" to="/">
          <ArrowLeftIcon aria-hidden="true" className="size-4" />
          返回归档
        </Link>

        {user?.background && (
          <div className="relative -mx-1 overflow-hidden rounded-2xl">
            <img
              alt=""
              className="h-32 w-full object-cover sm:h-40"
              decoding="async"
              src={lookup.src(lookup.entryOf(user.background), 'w1600') ?? user.background}
            />
          </div>
        )}

        <header className="-mt-12 flex items-end gap-4 px-1">
          <UserAvatar className="size-20 ring-4 ring-canvas" lookup={lookup} user={user} />
          <div className="flex min-w-0 flex-col gap-0.5 pb-1">
            <h1 className="truncate font-heading font-semibold text-xl">{name}</h1>
            {user?.username && <p className="truncate text-muted-foreground text-sm">{`@${user.username}`}</p>}
          </div>
        </header>

        {user?.bio && (
          <p className="whitespace-pre-wrap px-1 text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
            {user.bio}
          </p>
        )}

        <dl className="flex flex-wrap items-center gap-x-5 gap-y-2 px-1 text-sm">
          {typeof user?.followerCount === 'number' && (
            <div className="flex items-center gap-1.5">
              <UsersIcon aria-hidden="true" className="size-4 text-muted-foreground" />
              <dt className="sr-only">粉丝数</dt>
              <dd className="tabular-nums">{`${user.followerCount.toLocaleString('zh-CN')} 位粉丝`}</dd>
            </div>
          )}
          {detail.summary.counts.scheduleDays > 0 && (
            <div className="flex items-center gap-1.5">
              <CalendarDaysIcon aria-hidden="true" className="size-4 text-muted-foreground" />
              <dt className="sr-only">日程</dt>
              <dd className="tabular-nums">{`${detail.summary.counts.schedules} 条日程`}</dd>
            </div>
          )}
        </dl>

        <div className="flex flex-wrap gap-2">
          {room && (
            <Button render={<Link to={room} />}>
              <MessageCircleIcon aria-hidden="true" />
              打开聊天记录
            </Button>
          )}
          {detail.summary.counts.schedules > 0 && (
            <Button render={<Link to={`/oshi/${oshi.id}/schedule`} />} variant="outline">
              <CalendarDaysIcon aria-hidden="true" />
              查看活动
            </Button>
          )}
        </div>

        {primeText && (
          <section className="flex flex-col gap-2">
            <h2 className="font-medium text-sm">第一条私信</h2>
            <div className="flex flex-col gap-2 rounded-xl border bg-card p-4">
              <p className="whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]">{primeText}</p>
              <p className="text-muted-foreground text-xs tabular-nums">{primeDate ? dateShort(primeDate) : ''}</p>
            </div>
          </section>
        )}

        {detail.videos.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="font-medium text-sm">{`直播回顾 ${detail.videos.length}`}</h2>
            <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {detail.videos.map((video) => (
                <li key={video.id}>
                  <VideoCard lookup={lookup} onOpen={() => setPlaying(video)} video={video} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      <VideoDialog lookup={lookup} onClose={() => setPlaying(null)} video={playing} />
    </div>
  )
}

function VideoCard({
  video,
  lookup,
  onOpen,
}: {
  video: Video
  lookup: ReturnType<typeof createMediaTools>
  onOpen: () => void
}) {
  const poster = lookup.src(lookup.entryOf(video.posterUrl), 'w1600')
  return (
    <button
      className="group relative block w-full overflow-hidden rounded-xl bg-muted text-left"
      onClick={onOpen}
      type="button"
    >
      {poster ? (
        <img alt="" className="aspect-video w-full object-cover" decoding="async" loading="lazy" src={poster} />
      ) : (
        <span className="block aspect-video" />
      )}
      <span className="absolute inset-0 flex items-center justify-center bg-black/10">
        <span className="flex size-9 items-center justify-center rounded-full bg-background/90 shadow-sm">
          <PlayIcon aria-hidden="true" className="translate-x-px" />
        </span>
      </span>
      <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/55 to-transparent px-2 pt-6 pb-1.5 text-white text-xs">
        <span className="tabular-nums">{video.publishedAt ? dateShort(video.publishedAt.slice(0, 10)) : ''}</span>
        {video.durationMs && <span className="tabular-nums">{`${Math.round(video.durationMs / 60000)} 分`}</span>}
      </span>
    </button>
  )
}

/** 播放地址已失效，这里只展示海报与字幕文本，说明来源可点击。 */
function VideoDialog({
  video,
  lookup,
  onClose,
}: {
  video: Video | null
  lookup: ReturnType<typeof createMediaTools>
  onClose: () => void
}) {
  const poster = lookup.src(lookup.entryOf(video?.posterUrl), 'w1600')
  return (
    <Dialog onOpenChange={(open) => !open && onClose()} open={Boolean(video)}>
      <DialogPopup className="max-w-xl" showCloseButton>
        <div className="flex flex-col gap-3">
          {poster && <img alt="" className="w-full rounded-lg bg-muted object-contain" decoding="async" src={poster} />}
          <div className="flex flex-wrap items-center gap-2">
            <Badge size="sm" variant="outline">
              {video?.publishedAt ? dateShort(video.publishedAt.slice(0, 10)) : '—'}
            </Badge>
            {video?.durationMs && (
              <Badge size="sm" variant="outline">{`${Math.round(video.durationMs / 60000)} 分`}</Badge>
            )}
            <p className="w-full text-muted-foreground text-xs">原视频播放地址已失效，归档保留了海报与字幕。</p>
          </div>
          {video?.subtitleText && (
            <div className="max-h-64 overflow-y-auto rounded-lg border bg-muted/40 p-3">
              <p className="whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]">
                {video.subtitleText}
              </p>
            </div>
          )}
          {video?.shareUrl && (
            <a
              className="text-primary text-xs underline underline-offset-2"
              href={video.shareUrl}
              rel="noopener noreferrer"
              target="_blank"
            >
              原页面
            </a>
          )}
        </div>
      </DialogPopup>
    </Dialog>
  )
}
