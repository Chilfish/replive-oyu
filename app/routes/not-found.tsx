import { Link } from 'react-router'
import { Button } from '~/components/ui/button'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '~/components/ui/empty'
import { generateSEOMeta } from '~/lib/seo'
import type { Route } from './+types/not-found'

export function meta(_: Route.MetaArgs) {
  return generateSEOMeta({ title: '页面不存在', noIndex: true })
}

export default function NotFound(_: Route.ComponentProps) {
  return (
    <Empty className="min-h-svh">
      <EmptyHeader>
        <EmptyTitle>页面不存在</EmptyTitle>
        <EmptyDescription>链接可能已失效。</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button render={<Link to="/" />} variant="outline">
          返回首页
        </Button>
      </EmptyContent>
    </Empty>
  )
}
