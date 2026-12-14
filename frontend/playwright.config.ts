import { defineConfig, devices } from "@playwright/test";

// Accessibility tests (axe) against the static export.
// Build first: NEXT_EXPORT=1 npm run build  (needs the NEXT_PUBLIC_* vars, see .env.example)
// Then:        npm run test:a11y
// OUT_DIR lets you point the server at another export (for before/after comparisons).
const PORT = Number(process.env.PORT || 4173);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices["Desktop Chrome"],
  },
  projects: [
    { name: "en", use: { locale: "en-US" } },
    { name: "es", use: { locale: "es-AR" } },
    { name: "es-ES", use: { locale: "es-ES" } },
  ],
  webServer: {
    command: `node e2e/serve.mjs ${process.env.OUT_DIR || "out"} ${PORT}`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
  },
});
