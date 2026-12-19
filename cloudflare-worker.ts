// Cloudflare Workers custom entry (wrangler.toml main points here).
// @ts-ignore generated at build time by opennextjs-cloudflare
import openNextWorker from './.open-next/worker.js';
import type { DurableObjectNamespace, ExecutionContext } from './src/worker/cf-runtime';
// @ts-ignore generated at build time by opennextjs-cloudflare
export * from './.open-next/worker.js';
export { WatchRoomHub } from './src/worker/watch-room-hub';

interface Env {
  WATCH_ROOM: DurableObjectNamespace;
  CRON_PASSWORD?: string;
  [key: string]: unknown;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try {
      const url = new URL(request.url);
      if (url.pathname === '/socket.io' || url.pathname.startsWith('/socket.io/')) {
        const id = env.WATCH_ROOM.idFromName('hub');
        return await env.WATCH_ROOM.get(id).fetch(request);
      }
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
    await openNextWorker.fetch(new Request(url), env, ctx);
  },
};
