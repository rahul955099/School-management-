/**
 * School Management System ESLint configuration (flat config, ESLint 9).
 *
 * Lives in tools/lint with its own node_modules because typescript-eslint needs the
 * TypeScript JavaScript API, which TypeScript 7 (used by the app for tsc/build) no longer
 * ships. This toolchain pins TypeScript 6.0 for parsing only. Type checking stays `tsc -b`.
 *
 * The repo-root eslint.config.js re-exports this file, so patterns below are relative to
 * the repo root.
 */
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import jsxA11y from "eslint-plugin-jsx-a11y";
import globals from "globals";
import prettier from "eslint-config-prettier";

export default tseslint.config(
  {
    // Phase 3: build output and generated clients anywhere in the workspace (apps/api/dist, src/generated).
    ignores: ["dist/**", "coverage/**", "node_modules/**", "tools/lint/node_modules/**", "playwright-report/**", "test-results/**", "**/dist/**", "**/generated/**", "**/node_modules/**", "**/coverage/**"],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // tsc (noUnusedLocals/noUnusedParameters) already enforces this; keep ESLint aligned with the "_" opt-out.
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none", ignoreRestSiblings: true }],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { ecmaVersion: 2023, globals: globals.browser },
    plugins: { "react-hooks": reactHooks, "react-refresh": reactRefresh },
    rules: {
      // Classic hook rules: real bugs, so errors.
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      // Fast refresh hint only; many modules intentionally export hooks next to components.
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
    },
  },
  // Accessibility review (jsx-a11y recommended).
  { files: ["src/**/*.tsx"], ...jsxA11y.flatConfigs.recommended },
  {
    files: ["src/**/*.tsx"],
    rules: {
      // Radix primitives and our <Label htmlFor> wrappers associate labels in ways the static rule can't see.
      "jsx-a11y/label-has-associated-control": "off",
      // Intentional: dialogs and search inputs focus their first field on open.
      "jsx-a11y/no-autofocus": ["warn", { ignoreNonDOM: true }],
    },
  },
  // Shared package (future packages/shared): framework-free and app-independent.
  {
    files: ["src/shared/**/*.ts"],
    // Tests may import the app: they check that app and shared stay in sync.
    ignores: ["src/shared/**/*.test.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/*", "react", "react-*", "react/*"],
              message: "src/shared must stay framework-free and must not import app code (it becomes packages/shared).",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["tests/**/*.ts", "e2e/**/*.ts", "src/**/*.test.{ts,tsx}", "*.config.{ts,js}", "tools/**/*.js", "apps/*/scripts/**/*.{js,mjs}", "infra/scripts/**/*.{js,mjs}"],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  prettier,
);
