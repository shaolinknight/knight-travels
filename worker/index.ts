import { ideas, type Env } from './ideas'

// Everything is served from the built site in dist/, except /api/* which runs here.
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === '/api/ideas' && request.method === 'POST') return ideas(request, env)
    if (url.pathname.startsWith('/api/')) return new Response('Not found', { status: 404 })
    return env.ASSETS.fetch(request)
  },
}
