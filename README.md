# Knight Travels

Plan trips with friends and family: day-by-day itinerary, a shared map, guests with rooms and beds, ideas based on your plan, budget splitting, polls and packing lists. Works on a phone (add it to your home screen), tablet and computer, and changes show up for everyone right away.

## Stack

- React + TypeScript, built with Vite
- Supabase: database, email sign-in codes, live updates
- Leaflet map with free OpenStreetMap / CARTO tiles, Photon place search
- Cloudflare Pages for hosting, plus one Pages Function (`functions/api/ideas.ts`) that asks Claude for ideas

## Cloudflare Pages settings

- Framework preset: None (or Vite)
- Build command: `npm run build`
- Build output directory: `dist`
- Environment variable (optional, turns on the Discover tab): `ANTHROPIC_API_KEY`

## Supabase settings

- Authentication → URL Configuration: set Site URL to the Cloudflare address and add `https://<your-site>/**` to Redirect URLs.
- Authentication → Emails → Magic Link template: include `{{ .Token }}` so the email shows a code. Typing the code keeps the sign-in inside the home-screen app on iPhone.

## Develop

```
npm install
npm run dev
```
