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
      const openNextWorker = await loadOpenNext();
      return await openNextWorker.fetch(request, env, ctx);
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
