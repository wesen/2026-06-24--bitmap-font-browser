/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In dev, the Vite server (default :5173) proxies the API and font assets to the
// Go backend on :8080, so the browser sees a single origin. Production builds are
// embedded into the Go binary (see ../Makefile build-web), so no proxy is needed.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": "http://localhost:8080",
      "/assets": "http://localhost:8080",
    },
  },
  test: {
    globals: true,
    environment: "jsdom",
  },
});
