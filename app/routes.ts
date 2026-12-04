import type { RouteConfig } from '@react-router/dev/routes'
import { index, route } from '@react-router/dev/routes'

export default [
  index('routes/home.tsx'),
  route('about', 'routes/about.tsx'),
  route('oshi/:slug', 'routes/oshi.tsx'),
  route('oshi/:slug/schedule', 'routes/oshi-schedule.tsx'),
  route('r/:slug', 'routes/room.tsx', [
    index('routes/room-timeline.tsx'),
    route('stats', 'routes/room-stats.tsx'),
    route('media', 'routes/room-media.tsx'),
  ]),
  route('*', 'routes/not-found.tsx'),
] satisfies RouteConfig
