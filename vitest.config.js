import { defineConfig } from "vitest/config";

export default defineConfig({
  // jsdom does not have a service worker. Keep the real entry point and
  // provide only Vite's generated PWA registration module as a test stub.
  plugins: [{
    name: "test-pwa-registration",
    resolveId(id) { return id === "virtual:pwa-register" ? "\0test-pwa-register" : null; },
    load(id) { return id === "\0test-pwa-register" ? "export const registerSW = () => () => Promise.resolve()" : null; },
  }],
  define: { __APP_VERSION__: JSON.stringify("test") },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.js"],
    include: ["tests/**/*.test.js"],
  },
});
