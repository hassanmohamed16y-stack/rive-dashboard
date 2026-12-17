# Admin security headers and Content-Security-Policy (Phase 4D)

The policy and the headers are defined once in `src/security/csp.ts` and checked by
`src/security/csp.test.ts` (unit) and `e2e/security-headers.spec.ts` (against a production build).

## How they are delivered

| What | Where | Why there |
|---|---|---|
| Document CSP (`script-src`, `connect-src`, `img-src`, ...) | `<meta http-equiv="Content-Security-Policy">`, injected by `vite.config.ts` at **build** time as the first element of `<head>` | It needs the API origin, which is the build-time `VITE_API_URL`. Each build (preview / production) allows exactly the API it calls. The dev server (HMR) has no CSP. |
| `frame-ancestors 'none'`, `object-src`, `base-uri`, `form-action` | `Content-Security-Policy` header in `vercel.json` | A `<meta>` policy cannot carry `frame-ancestors`. Both policies apply; the result is their intersection. |
| `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`, `Cross-Origin-Opener-Policy` | `vercel.json`, source `/(.*)` (every path, SPA deep links included) | Static, the same for every environment. |
| `Cache-Control: no-cache` | `vercel.json` for `/index.html` and `/sw.js` | A new deployment's policy is picked up at once; assets under `/assets/` keep Vercel's immutable caching. |

## Allowed external origins

| Origin | Directive | Evidence |
|---|---|---|
| `https://fonts.googleapis.com` | `style-src` | The font stylesheet in `index.html` |
| `https://fonts.gstatic.com` | `font-src` | The font files that stylesheet loads |
| `https://res.cloudinary.com` | `img-src`, `media-src` | Product / banner images and videos: the backend uploads to Cloudinary and stores `secure_url` (`rive-backend/src/upload/upload.service.ts`) |
| `https://api.cloudinary.com` | `img-src` | Private transfer receipts: `cloudinary.utils.private_download_url` points to `api.cloudinary.com` |
| `VITE_API_URL`'s origin | `connect-src` | The only host the app calls (axios `apiClient`, refresh, logout) |
| `VITE_CSP_EXTRA_IMG_ORIGINS` (optional) | `img-src`, `media-src` | Only exact `https://host` origins; the build fails on a wildcard, a path or http |

No `'unsafe-inline'`, no `'unsafe-eval'`, no wildcard. `data:` and `blob:` are allowed only for images and media
(QR codes, upload previews, compressed images). `frame-src 'none'`, `object-src 'none'`.

## Before deploying to production (not done in Phase 4D)

1. **Image hosts.** The backend accepts any http(s) image URL, so images stored before Phase 4D may be hosted
   elsewhere. Run this read-only query on production and add every host that is not `res.cloudinary.com` to
   `VITE_CSP_EXTRA_IMG_ORIGINS` (or re-upload those images), otherwise they will not show in the admin:

   ```sql
   -- Every stored image / video host (column names from rive-backend prisma/schema.prisma).
   SELECT host, count(*) FROM (
     SELECT substring(url              from '^https?://[^/]+') AS host FROM "ProductImage"
     UNION ALL SELECT substring("imageUrl"           from '^https?://[^/]+') FROM "Collection"
     UNION ALL SELECT substring("imageUrl"           from '^https?://[^/]+') FROM "Banner"
     UNION ALL SELECT substring("videoUrl"           from '^https?://[^/]+') FROM "Banner"
     UNION ALL SELECT substring("mobileVideoUrl"     from '^https?://[^/]+') FROM "Banner"
     UNION ALL SELECT substring("logoUrl"            from '^https?://[^/]+') FROM "SiteSettings"
     UNION ALL SELECT substring("brandStoryImageUrl" from '^https?://[^/]+') FROM "SiteSettings"
   ) t WHERE host IS NOT NULL GROUP BY host ORDER BY 2 DESC;
   ```
2. **`VITE_API_URL`** must be set in the Vercel project (Production and Preview) to the backend's URL; the build
   fails if it is not a valid http(s) URL. An empty value means "same origin".
3. **HSTS** (`max-age=31536000`) is sent by Vercel, which serves only HTTPS. `includeSubDomains` / `preload`
   are deliberately not set: that is a decision for the owner of the parent domain.
4. Vercel adds its own `server: Vercel` and `x-vercel-*` response headers; they cannot be removed from
   `vercel.json`.

## Where the headers come from on each host (A4)

| Host | Source of the response headers |
|---|---|
| Vercel | `vercel.json` (`headers` block) |
| The VPS (`admin.<domain>`) | Caddy, `deploy/Caddyfile.web` in the backend repository: the `(common)` snippet (HSTS, nosniff, referrer policy) and the `(admin_security)` snippet (the directives a `<meta>` policy cannot carry: `frame-ancestors`, plus `X-Frame-Options`, `Permissions-Policy` and `Cross-Origin-Opener-Policy`, with the same values as `vercel.json`). The nginx inside the admin container sets only cache headers. |

The document policy (`Content-Security-Policy` `<meta>` built from `VITE_API_URL`) is part of the app
build, so it applies on both hosts. Keep `vercel.json` and the `(admin_security)` snippet identical.
The Caddy file is applied on the server by recreating the caddy container; nothing here changes the live server.

## Testing locally

```bash
VITE_API_URL=https://api.rive-e2e.invalid npx vite build --outDir /tmp/dist-e2e
node scripts/serve-dist.mjs --dir /tmp/dist-e2e --port 4173      # vercel.json headers + rewrites
E2E_PROD_BUILD=1 E2E_API_ORIGIN=https://api.rive-e2e.invalid \
  PLAYWRIGHT_TEST_BASE_URL=http://127.0.0.1:4173 npx playwright test e2e/security-headers.spec.ts
```

## Rollback

Remove the `headers` block from `vercel.json` and the `contentSecurityPolicy(...)` plugin from
`vite.config.ts`, then redeploy. Nothing else depends on them.
