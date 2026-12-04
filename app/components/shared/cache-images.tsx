import { DownloadIcon } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Button } from '~/components/ui/button'
import { Meter, MeterIndicator, MeterTrack } from '~/components/ui/meter'
import { toastManager } from '~/components/ui/toast'
import type { MediaLookup } from '~/lib/archive/context'
import type { CacheProgress } from '~/lib/archive/media-cache'
import { cachedImageCount, cacheImages, clearMediaCache, imageUrls } from '~/lib/archive/media-cache'
import type { MediaManifest } from '~/lib/archive/schema'

/** 把图片请求落到 Cache Storage，离线时仍可查看。视频不在缓存范围内。 */
export function CacheImagesCard({ manifest, lookup }: { manifest: MediaManifest | null; lookup: MediaLookup }) {
  const urls = useMemo(() => (manifest ? imageUrls(manifest, lookup.pathSrc) : []), [manifest, lookup])
  const [cached, setCached] = useState<number | null>(null)
  const [progress, setProgress] = useState<CacheProgress | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!urls.length) return
    let alive = true
    cachedImageCount(urls).then((count) => {
      if (alive) setCached(count)
    })
    return () => {
      alive = false
    }
  }, [urls])

  const done = cached === urls.length && urls.length > 0
  const totalBytes = progress?.bytes ?? 0

  async function run() {
    if (!urls.length || busy) return
    setBusy(true)
    try {
      const summary = await cacheImages(urls, setProgress)
      setCached(summary.done - summary.failed)
      if (summary.failed)
        toastManager.add({
          title: `${summary.failed} 张图片缓存失败`,
          type: 'warning',
          timeout: 4000,
        })
      else
        toastManager.add({
          title: '图片已缓存，可离线查看',
          type: 'success',
          timeout: 2600,
        })
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  async function clear() {
    await clearMediaCache()
    setCached(0)
    toastManager.add({
      title: '已清除已缓存的图片',
      type: 'info',
      timeout: 2400,
    })
  }

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex items-center gap-1.5">
        {done && (
          <Button onClick={clear} size="sm" variant="ghost">
            清除缓存
          </Button>
        )}
        <Button disabled={!urls.length} loading={busy} onClick={run} size="sm" variant="outline">
          <DownloadIcon aria-hidden="true" />
          {done ? '已缓存全部图片' : '缓存全部图片'}
        </Button>
      </div>

      {progress && (
        <div className="w-56">
          <Meter max={progress.total} value={progress.done}>
            <MeterTrack className="h-1.5">
              <MeterIndicator />
            </MeterTrack>
          </Meter>
          <p className="mt-1 text-right text-muted-foreground text-xs tabular-nums">
            {progress.done} / {progress.total}
            {totalBytes > 0 && ` · ${formatBytes(totalBytes)}`}
          </p>
        </div>
      )}
      {!progress && cached !== null && !done && (
        <p className="text-muted-foreground text-xs tabular-nums">
          {cached ? `已缓存 ${cached} / ${urls.length} 张` : `共 ${urls.length} 张图片`}
        </p>
      )}
    </div>
  )
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
