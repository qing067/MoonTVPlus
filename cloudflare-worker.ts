// Cloudflare Workers custom entry (wrangler.toml main points here).
import type { DurableObjectNamespace, ExecutionContext } from './src/worker/cf-runtime';
export { WatchRoomHub } from './src/worker/watch-room-hub';

interface Env {
  WATCH_ROOM: DurableObjectNamespace;
  CRON_PASSWORD?: string;
  [key: string]: unknown;
}

async function loadOpenNext() {
  // @ts-ignore generated at build time by opennextjs-cloudflare
  const mod = await import('./.open-next/worker.js');
  return mod.default;
}

// 只读、结果对所有登录用户相同的接口才进边缘缓存。
// 这些接口本来就返回 Cache-Control: public, s-maxage=...，但 Worker 响应
// 默认不进 Cloudflare 缓存，每次都要回源跑一遍 Next + 上游接口，
// 首页/搜索反复切换时就表现为慢。这里用 Cache API 真正把它们缓存住。
const EDGE_CACHE_PREFIXES = [
  '/api/douban',
  '/api/search',
  '/api/tmdb',
  '/api/duanju/recommends',
  '/api/bangumi',
  '/api/image-proxy',
];

function isEdgeCacheable(request: Request, url: URL): boolean {
  if (request.method !== 'GET') return false;
  if (url.pathname.startsWith('/api/search/ws')) return false;
  if (!EDGE_CACHE_PREFIXES.some((p) => url.pathname === p || url.pathname.startsWith(p + '/'))) return false;
  // 必须带登录 cookie 才走缓存，避免未登录请求绕过 middleware 拿到缓存数据
  const cookie = request.headers.get('cookie') || '';
  return /(?:^|;\s*)auth=/.test(cookie);
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try {
      const url = new URL(request.url);
      if (url.pathname === '/__health') {
        return new Response('ok', { status: 200 });
      }
      if (url.pathname === '/socket.io' || url.pathname.startsWith('/socket.io/')) {
        const id = env.WATCH_ROOM.idFromName('hub');
        return await env.WATCH_ROOM.get(id).fetch(request);
      }

      const cacheable = isEdgeCacheable(request, url);
      // @ts-ignore caches.default 是 Cloudflare Workers 的 Cache API
      const cache: Cache | undefined = cacheable ? caches.default : undefined;
      // 缓存键只用 URL，不带 cookie，所有登录用户共享同一份
      const cacheKey = cacheable ? new Request(url.toString(), { method: 'GET' }) : undefined;

      if (cache && cacheKey) {
        const hit = await cache.match(cacheKey);
        if (hit) {
          const headers = new Headers(hit.headers);
          headers.set('x-edge-cache', 'HIT');
          return new Response(hit.body, { status: hit.status, headers });
        }
      }

      const openNextWorker = await loadOpenNext();
      const response: Response = await openNextWorker.fetch(request, env, ctx);

      if (cache && cacheKey && response.status === 200) {
        const cacheControl = response.headers.get('cache-control') || '';
        if (cacheControl.includes('public')) {
          const toStore = response.clone();
          const headers = new Headers(toStore.headers);
          headers.delete('set-cookie');
          const stored = new Response(toStore.body, { status: toStore.status, headers });
          ctx.waitUntil(cache.put(cacheKey, stored));
        }
      }
      return response;
    } catch (err) {
      console.error('Worker fetch error', err);
      const detail = err instanceof Error ? `${err.name}: ${err.message}\n${err.stack || ''}` : String(err);
      return new Response(`Worker error:\n${detail}`, { status: 500, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
  },
  async scheduled(_event: unknown, env: Env, ctx: ExecutionContext): Promise<void> {
    const password = env.CRON_PASSWORD || 'mtvpls';
    const url = new URL(`/api/cron/${password}`, 'https://internal.invalid');
    const openNextWorker = await loadOpenNext();
    await openNextWorker.fetch(new Request(url), env, ctx);
  },
};
