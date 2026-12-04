import { Link } from 'react-router'
import { aboutLoader } from '~/lib/archive/loaders'
import { generateSEOMeta, siteConfig } from '~/lib/seo'
import type { Route } from './+types/about'

export function meta(_: Route.MetaArgs) {
  return generateSEOMeta({ title: '关于归档', noIndex: true })
}

export async function clientLoader(_: Route.ClientLoaderArgs) {
  return aboutLoader()
}

export default function About({ loaderData }: Route.ComponentProps) {
  const { dataset } = loaderData

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-6 px-5 py-12">
      <header className="flex flex-col gap-2">
        <h1 className="font-heading font-semibold text-2xl">关于这份归档</h1>
        <p className="text-muted-foreground text-sm">
          Replive 聊天记录与艺人资料的只读存档。数据在构建期固化成静态 JSON，运行时没有后端。
        </p>
      </header>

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
        <h2 className="font-medium">去标识</h2>
        <p className="text-muted-foreground">
          账号本人的消息与资料不进入数据集。艺人原文里出现的本人昵称替换为「○○さん」，原始记录只留在本地导出。
        </p>
      </section>

      <section className="flex flex-col gap-2 text-sm">
        <h2 className="font-medium">原始数据</h2>
        <p className="text-muted-foreground">全部文件是可公开读取的静态 JSON，没有鉴权限制。</p>
        {dataset ? (
          <p className="text-muted-foreground">
            入口是{' '}
            <a
              className="font-mono text-xs underline decoration-border underline-offset-2 hover:text-foreground"
              href={`${dataset}/manifest.json`}
              rel="noreferrer"
              target="_blank"
            >
              manifest.json
            </a>
            ，其中列出所有文件、大小与校验值；单个房间的消息可在该房间菜单的「原始 JSON」里打开。
          </p>
        ) : (
          <p className="text-muted-foreground">当前构建没有配置数据集地址，JSON 链接不可用。</p>
        )}
      </section>

      <section className="flex flex-col gap-2 text-sm">
        <h2 className="font-medium">版权</h2>
        <p className="text-muted-foreground">
          内容版权归原作者所有。本站仅作个人存档展示，不提供下载分发。如需下架相关内容，请通过站点仓库联系。
        </p>
      </section>

      <footer className="mt-auto flex flex-col gap-1 border-t pt-4">
        <Link className="w-fit text-sm underline underline-offset-2" to="/">
          返回首页
        </Link>
        <p className="text-muted-foreground text-xs">{siteConfig.name}</p>
      </footer>
    </main>
  )
}
