import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./i18n/i18n.ts";
import "./index.css";
import App from "./App.tsx";
import { registerServiceWorker } from "./pwa/serviceWorker";
import { initInstallPrompt } from "./pwa/install";
import { applyFontSize } from "./utils/fontSize";

applyFontSize();
initInstallPrompt();
registerServiceWorker();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
