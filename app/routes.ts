import type { RouteConfig } from '@react-router/dev/routes'
import { index, route } from '@react-router/dev/routes'

export default [
  index('routes/home.tsx'),
  route('about', 'routes/about.tsx'),
  route('oshi/:oshiId', 'routes/oshi.tsx'),
  route('oshi/:oshiId/schedule', 'routes/oshi-schedule.tsx'),
  route('r/:roomId', 'routes/room.tsx', [
    index('routes/room-timeline.tsx'),
    route('stats', 'routes/room-stats.tsx'),
    route('media', 'routes/room-media.tsx'),
  ]),
  route('*', 'routes/not-found.tsx'),
] satisfies RouteConfig
