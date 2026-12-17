import js from "@eslint/js";
import tsPlugin from "@typescript-eslint/eslint-plugin";
import tsParser from "@typescript-eslint/parser";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import prettierConfig from "eslint-config-prettier";

export default [
  {
    ignores: ["dist", "node_modules", "coverage"],
  },
  js.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: "latest",
        sourceType: "module",
        ecmaFeatures: {
          jsx: true,
        },
      },
      globals: {
        window: "readonly",
        document: "readonly",
        navigator: "readonly",
        localStorage: "readonly",
        sessionStorage: "readonly",
        console: "readonly",
        setTimeout: "readonly",
        clearTimeout: "readonly",
        setInterval: "readonly",
        clearInterval: "readonly",
        fetch: "readonly",
        URL: "readonly",
        Blob: "readonly",
        File: "readonly",
        FormData: "readonly",
        HTMLElement: "readonly",
        HTMLInputElement: "readonly",
        HTMLSelectElement: "readonly",
        HTMLTextAreaElement: "readonly",
        React: "readonly",
        import: "readonly",
        CustomEvent: "readonly",
        EventInit: "readonly",
        KeyboardEvent: "readonly",
        FileReader: "readonly",
        CanvasRenderingContext2D: "readonly",
        HTMLCanvasElement: "readonly",
        createImageBitmap: "readonly",
        Image: "readonly",
        process: "readonly",
        Notification: "readonly",
        NotificationPermission: "readonly",
        PushSubscription: "readonly",
        ServiceWorkerRegistration: "readonly",
        MessageEvent: "readonly",
        Navigator: "readonly",
        atob: "readonly",
        Event: "readonly",
        btoa: "readonly",
        crypto: "readonly",
        PublicKeyCredential: "readonly",
        Window: "readonly",
        MediaStream: "readonly",
        HTMLVideoElement: "readonly",
      },
    },
    plugins: {
      "@typescript-eslint": tsPlugin,
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...tsPlugin.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/preserve-manual-memoization": "off",
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
    },
  },
  {
    // Playwright specs run page code in the browser (page.evaluate) and Node tooling scripts
    files: ["e2e/**/*.ts", "e2e-live/**/*.{ts,cjs}", "scripts/**/*.cjs"],
    languageOptions: {
      globals: {
        HTMLOptionElement: "readonly",
        HTMLFormElement: "readonly",
        URLSearchParams: "readonly",
        __dirname: "readonly",
        process: "readonly",
        console: "readonly",
        require: "readonly",
        module: "readonly",
        Buffer: "readonly",
      },
    },
    rules: {
      "react-hooks/rules-of-hooks": "off",
      "@typescript-eslint/no-require-imports": "off",
    },
  },
  {
    // Service worker (plain JS, runs in the worker scope)
    files: ["public/sw.js"],
    languageOptions: {
      sourceType: "script",
      globals: {
        self: "readonly",
        caches: "readonly",
        fetch: "readonly",
        Response: "readonly",
        URL: "readonly",
        console: "readonly",
      },
    },
  },
  // Last: switches off any rule that would fight Prettier (formatting is Prettier's job).
  prettierConfig,
];
