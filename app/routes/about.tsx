import { Link } from 'react-router'
import { generateSEOMeta, siteConfig } from '~/lib/seo'
import type { Route } from './+types/about'

export function meta(_: Route.MetaArgs) {
  return generateSEOMeta({ title: '关于归档', noIndex: true })
}

export default function About(_: Route.ComponentProps) {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-6 px-5 py-12">
      <h1 className="font-heading font-semibold text-2xl">关于这份归档</h1>

      <section className="flex flex-col gap-2 text-sm">
        <h2 className="font-medium">来源</h2>
        <p className="text-muted-foreground">
          内容来自 Replive（声优付费聊天 App），由本人在服务关停前导出。原服务已停止维护。
        </p>
      </section>

      <section className="flex flex-col gap-2 text-sm">
        <h2 className="font-medium">只读</h2>
        <p className="text-muted-foreground">
          归档没有登录与发送功能。粉丝回复仅艺人可见，接口未下发，因此这里只有艺人的单向发言。
        </p>
      </section>

      <section className="flex flex-col gap-2 text-sm">
        <h2 className="font-medium">版权</h2>
        <p className="text-muted-foreground">
          内容版权归原作者所有。本站仅作个人存档展示，不提供下载分发。如需下架相关内容，请通过站点仓库联系。
        </p>
      </section>

      <Link className="text-sm underline underline-offset-2" to="/">
        返回首页
      </Link>
      <p className="mt-auto text-muted-foreground text-xs">{siteConfig.name}</p>
    </main>
  )
}
