# Knight Travels

Plan trips with friends and family: day-by-day itinerary, a shared map, guests with rooms and beds, ideas based on your plan, budget splitting, polls and packing lists. Works on a phone (add it to your home screen), tablet and computer, and changes show up for everyone right away.

## Stack

- React + TypeScript, built with Vite
- Supabase: database, email sign-in codes, live updates
- Leaflet map with free OpenStreetMap / CARTO tiles, Photon place search
- Cloudflare Workers for hosting: the built site in `dist/` is served as static assets, and `worker/` handles `/api/ideas`, which asks Claude for ideas

## Cloudflare

The Worker `knight-travels` builds from this repo on every push to `main`. `wrangler.jsonc` runs `npm run build` before deploying, so the dashboard's default deploy command (`npx wrangler deploy`) is enough.

- Live: https://knight-travels.liet-brandon.workers.dev
- Optional secret that turns on the Discover tab: `ANTHROPIC_API_KEY` (Worker → Settings → Variables and Secrets)

## Supabase settings

- Authentication → URL Configuration: set Site URL to `https://knight-travels.liet-brandon.workers.dev` and add `https://knight-travels.liet-brandon.workers.dev/**` and `https://*-knight-travels.liet-brandon.workers.dev/**` to Redirect URLs.
- Authentication → Emails → Magic Link template: include `{{ .Token }}` so the email shows a code. Typing the code keeps the sign-in inside the home-screen app on iPhone.

## Develop

```
npm install
npm run dev
```
