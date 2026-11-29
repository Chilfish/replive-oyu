import type { Route } from './+types/root'
import { AlertTriangle, Loader2 } from 'lucide-react'
import {
  isRouteErrorResponse,
  Link,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from 'react-router'
import { ThemeProvider } from '~/components/shared/ThemeProvider'
import { AnchoredToastProvider, ToastProvider } from '~/components/ui/toast'
import stylesheet from './app.css?url'
import { ProgressBar } from './components/shared/progress-bar'
import { Button } from './components/ui/button'
import { useNonce } from './hooks/use-nonce'
import { generateSEOMeta, siteConfig } from './lib/seo'

export const meta: Route.MetaFunction = () => generateSEOMeta({ noIndex: true })

export const links: Route.LinksFunction = () => [
  { rel: 'icon', href: '/favicon.ico', sizes: 'any' },
  { rel: 'apple-touch-icon', href: '/favicon.ico' },
  { rel: 'manifest', href: '/manifest.webmanifest' },
]

export function Layout({ children }: { children: React.ReactNode }) {
  const nonce = useNonce()

  return (
    <html
      lang="zh-CN"
      className="touch-manipulation overflow-x-hidden"
      suppressHydrationWarning
    >
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content={siteConfig.themeColor} />
        <meta name="color-scheme" content="light dark" />
        <Meta />
        <Links />
        <link rel="stylesheet" href={stylesheet} precedence="high" />
      </head>
      <body>
        <div className="isolate relative flex min-h-svh flex-col">
          <ProgressBar />
          <ToastProvider>
            <AnchoredToastProvider>
              {children}
            </AnchoredToastProvider>
          </ToastProvider>
        </div>
        <ScrollRestoration getKey={location => location.pathname} />
        <Scripts nonce={nonce} />
      </body>
    </html>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <Outlet />
    </ThemeProvider>
  )
}

export function HydrateFallback() {
  return (
    <div className="flex h-svh flex-col items-center justify-center bg-background text-foreground">
      <Loader2 className="size-8 animate-spin text-primary" />
      <p className="mt-4 text-muted-foreground">加载归档数据…</p>
    </div>
  )
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let message = '出错了'
  let details = '发生了意外错误，请稍后重试。'
  let stack: string | undefined

  if (isRouteErrorResponse(error)) {
    message = error.status === 404 ? '页面未找到' : '发生错误'
    details = error.status === 404 ? '你访问的页面不存在。' : (error.data?.message ?? error.statusText)
  }
  else if (error instanceof Error) {
    message = error.message
    stack = error.stack
  }

  return (
    <div className="mx-auto flex min-h-svh max-w-xl flex-col items-center justify-center gap-4 px-4 text-center">
      <AlertTriangle className="size-12 text-destructive" />
      <h1 className="text-2xl font-bold text-destructive">{message}</h1>
      <p className="text-muted-foreground">{details}</p>
      {stack && (
        <pre className="w-full overflow-x-auto rounded-lg bg-muted p-4 text-left text-sm text-muted-foreground">
          <code>{stack}</code>
        </pre>
      )}
      <div className="mt-4 flex items-center gap-4">
        <Button variant="link" render={<Link to="/" />}>返回首页</Button>
        <Button onClick={() => window.location.reload()}>刷新重试</Button>
      </div>
    </div>
  )
}
