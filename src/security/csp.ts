/**
 * Phase 4D (SEC-A1): Content-Security-Policy and security headers of the admin app.
 *
 * Pure TypeScript (no DOM): used by vite.config.ts at build time and by the tests.
 *
 * Delivery:
 * - The build injects the document policy below as <meta http-equiv="Content-Security-Policy">
 *   into index.html, built from VITE_API_URL, the same value the app calls. The API origin is
 *   therefore never guessed and preview / production builds each allow exactly their own API.
 * - vercel.json sends the directives a <meta> policy cannot carry (frame-ancestors) and the other
 *   security headers on every route. Both policies apply; the result is their intersection.
 *
 * Every external origin, and why it is needed:
 * - https://fonts.googleapis.com (style-src): the Inter / Playfair Display stylesheet in index.html.
 * - https://fonts.gstatic.com (font-src): the font files that stylesheet loads.
 * - https://res.cloudinary.com (img-src, media-src): product / banner images and videos; the
 *   backend uploads to Cloudinary and stores result.secure_url (rive-backend upload.service.ts).
 * - https://api.cloudinary.com (img-src): private transfer receipts are shown through
 *   cloudinary.utils.private_download_url, which points to api.cloudinary.com.
 * - the API origin (connect-src): VITE_API_URL; nothing else is called with fetch / XHR.
 * - VITE_CSP_EXTRA_IMG_ORIGINS (img-src, media-src; optional): exact https origins of images that
 *   are not on Cloudinary. The backend accepts any http(s) image URL, so check the stored image
 *   hosts before deploying and list any other host here (see docs/SECURITY_HEADERS.md).
 * Nothing else is allowed: no scripts from any other origin, no frames, no plugins.
 */

export const FONT_STYLES_ORIGIN = "https://fonts.googleapis.com";
export const FONT_FILES_ORIGIN = "https://fonts.gstatic.com";
export const CLOUDINARY_DELIVERY_ORIGIN = "https://res.cloudinary.com";
export const CLOUDINARY_API_ORIGIN = "https://api.cloudinary.com";

/** The origin of VITE_API_URL, or null when the API is on the same origin ('' or a path). */
export function apiOriginOf(apiUrl: string | undefined): string | null {
  const value = (apiUrl ?? "").trim();
  if (!value || value.startsWith("/")) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`VITE_API_URL is not a valid URL: ${value}`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error(`VITE_API_URL must be http(s): ${value}`);
  }
  return url.origin;
}

/**
 * Extra exact image / media origins (VITE_CSP_EXTRA_IMG_ORIGINS, comma separated), for images that
 * are hosted outside Cloudinary. Only https origins: no wildcard, no path, no query.
 */
export function extraImageOrigins(raw: string | undefined): string[] {
  const out: string[] = [];
  for (const item of (raw ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean)) {
    let url: URL | null;
    try {
      url = new URL(item);
    } catch {
      url = null;
    }
    if (!url || url.protocol !== "https:" || item.includes("*") || url.origin !== item.replace(/\/$/, "")) {
      throw new Error(
        `VITE_CSP_EXTRA_IMG_ORIGINS: "${item}" must be an exact https origin like https://images.example.com`,
      );
    }
    if (!out.includes(url.origin)) out.push(url.origin);
  }
  return out;
}

/** The document policy (delivered as <meta>): everything except frame-ancestors. */
export function buildDocumentCsp(apiUrl: string | undefined, extraImgOrigins?: string): string {
  const api = apiOriginOf(apiUrl);
  const extra = extraImageOrigins(extraImgOrigins);
  const directives: Array<[string, string[]]> = [
    ["default-src", ["'self'"]],
    ["script-src", ["'self'"]],
    ["style-src", ["'self'", FONT_STYLES_ORIGIN]],
    ["img-src", ["'self'", "data:", "blob:", CLOUDINARY_DELIVERY_ORIGIN, CLOUDINARY_API_ORIGIN, ...extra]],
    ["font-src", ["'self'", FONT_FILES_ORIGIN]],
    ["connect-src", ["'self'", ...(api ? [api] : [])]],
    ["media-src", ["'self'", "blob:", CLOUDINARY_DELIVERY_ORIGIN, ...extra]],
    ["worker-src", ["'self'"]],
    ["manifest-src", ["'self'"]],
    ["frame-src", ["'none'"]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'self'"]],
    ["form-action", ["'self'"]],
  ];
  return directives.map(([name, values]) => `${name} ${values.join(" ")}`).join("; ");
}

/** The header policy (vercel.json): what a <meta> policy cannot do, plus the plugin / base rules again. */
export const HEADER_CSP = "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'";

/**
 * Browser features the admin uses: the camera (barcode scanner on the stock page), clipboard
 * writes (copy order / codes), fullscreen (video controls). Everything else is switched off.
 */
export const PERMISSIONS_POLICY = [
  "camera=(self)",
  "clipboard-write=(self)",
  "fullscreen=(self)",
  "microphone=()",
  "geolocation=()",
  "payment=()",
  "usb=()",
  "serial=()",
  "hid=()",
  "bluetooth=()",
  "midi=()",
  "magnetometer=()",
  "gyroscope=()",
  "accelerometer=()",
  "display-capture=()",
  "screen-wake-lock=()",
  "xr-spatial-tracking=()",
  "browsing-topics=()",
  "interest-cohort=()",
].join(", ");

/** Every header vercel.json must send on every route (checked by the tests). */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "Content-Security-Policy": HEADER_CSP,
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": PERMISSIONS_POLICY,
  // Vercel serves only HTTPS (HTTP is redirected). No includeSubDomains / preload: the admin's
  // parent domain may host other services; that is a decision for the domain owner.
  "Strict-Transport-Security": "max-age=31536000",
  "Cross-Origin-Opener-Policy": "same-origin",
};
