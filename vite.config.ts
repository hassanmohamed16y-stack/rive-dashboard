import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { buildDocumentCsp } from "./src/security/csp.ts";

/**
 * Phase 4D (SEC-A1): production builds carry a Content-Security-Policy <meta> built from
 * VITE_API_URL (the API the app calls). It is the first element of <head>, before any resource.
 * The dev server (HMR) is not affected. Headers that a <meta> cannot set are in vercel.json.
 */
function contentSecurityPolicy(apiUrl: string | undefined, extraImgOrigins: string | undefined): Plugin {
  const policy = buildDocumentCsp(apiUrl, extraImgOrigins);
  return {
    name: "rive-admin-csp",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler: () => [
        { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: policy }, injectTo: "head-prepend" },
      ],
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  return {
    plugins: [
      react(),
      tailwindcss(),
      contentSecurityPolicy(
        process.env.VITE_API_URL ?? env.VITE_API_URL,
        process.env.VITE_CSP_EXTRA_IMG_ORIGINS ?? env.VITE_CSP_EXTRA_IMG_ORIGINS,
      ),
    ],
  };
});
