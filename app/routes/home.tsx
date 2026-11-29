import type { Route } from './+types/home'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { LoadError } from '~/components/shared/states'
import { UserAvatar } from '~/components/shared/media'
import { Button } from '~/components/ui/button'
import { coreLoader } from '~/lib/archive/loaders'
import { createMediaTools } from '~/lib/archive/media'
import { generateSEOMeta } from '~/lib/seo'
import { dateLabel } from '~/lib/time'

export function meta(_: Route.MetaArgs) {
  return generateSEOMeta({
    title: '聊天记录归档',
    description: '声优 Replive 付费聊天记录的只读归档。',
  })
}

export async function clientLoader(_: Route.ClientLoaderArgs) {
  return coreLoader()
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { core, media, error } = loaderData

  if (error || !core)
    return <LoadError message={error ?? '未知错误'} />

  const room = core.rooms[0]
  if (!room)
    return <LoadError message="归档数据中没有房间。" />

  const lookup = createMediaTools(media)

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col justify-center gap-8 px-5 py-12">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading font-semibold text-2xl">
          {`${room.owner?.displayName ?? 'Replive'}的聊天记录`}
        </h1>
        <p className="text-muted-foreground">
          {room.firstMessageDate
            ? `${room.messageCount.toLocaleString('zh-CN')} 条消息，${dateLabel(room.firstMessageDate)} 起`
            : `${room.messageCount.toLocaleString('zh-CN')} 条消息`}
        </p>
      </div>

      <div className="flex items-center gap-3">
        <UserAvatar className="size-12" lookup={lookup} user={room.owner} />
        <Button render={<Link to={`/r/${room.id}`} />} size="lg">
          打开时间线
          <ArrowRight aria-hidden="true" />
        </Button>
      </div>

      <p className="text-muted-foreground text-xs">
        非官方存档，内容版权归原作者所有。
        <Link className="ms-1 underline underline-offset-2 hover:text-foreground" to="/about">关于归档</Link>
      </p>
    </main>
  )
}

