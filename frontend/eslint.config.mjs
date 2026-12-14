import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";
import pluginReact from "eslint-plugin-react";
import jsxA11y from "eslint-plugin-jsx-a11y";
import { defineConfig } from "eslint/config";


export default defineConfig([
  { ignores: [".next/**", "out/**", "node_modules/**", "public/sw.js", "public/workbox-*.js", "playwright-report/**", "test-results/**"] },
  { files: ["**/*.{js,mjs,cjs,ts,mts,cts,jsx,tsx}"], plugins: { js }, extends: ["js/recommended"] },
  { files: ["**/*.{js,mjs,cjs,ts,mts,cts,jsx,tsx}"], languageOptions: { globals: globals.browser } },
  { files: ["e2e/**", "*.config.{js,mjs,ts}", "postcss.config.js", "tailwind.config.js"], languageOptions: { globals: globals.node } },
  tseslint.configs.recommended,
  pluginReact.configs.flat.recommended,
  { settings: { react: { version: "detect" } } },
  // Accessibility rules for JSX (strict set). Catches invalid ARIA, controls nested
  // in links, images without alt, click handlers on non-interactive elements, etc.
  jsxA11y.flatConfigs.strict,
]);
