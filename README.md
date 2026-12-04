# NguonC/KKPhim Addon

Unified Stremio & Nuvio addon combining **KKPhim** (`phimapi.com`) and **NguonC** (`phim.nguonc.com`) built with Next.js (`output: 'standalone'`).

## Endpoints

- `GET /manifest.json` — Addon manifest (`NguonC/KKPhim`)
- `GET /catalog/:type/:id.json` & `/catalog/:type/:id/:extra.json` — Catalog & search for KKPhim and NguonC
- `GET /meta/:type/:id.json` — Movie/series metadata & episode list
- `GET /stream/:type/:id.json` — Parallel stream lookup from both KKPhim and NguonC (including AES-GCM StreamC decrypt & HLS proxy)
- `GET /proxy/hls.m3u8` & `/proxy/ts` — Optional HLS proxy for NguonC streams

## Optional Environment Variables

- `TMDB_API_KEY` — Optional TMDB key for resolving `tt...` / `tmdb:...` titles (falls back to Cinemeta + KKPhim `/tmdb` endpoint if unset)

## Run Locally

```bash
npm install
npm run build
npm start
```

## Deploy

- **VibeGit:** `vgit deploy`
- **Vercel / Node platforms:** Standard Next.js (`npm run build` + `npm start` or `.next/standalone/server.js`)
