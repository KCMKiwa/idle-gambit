import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Electron shell and Steam release scripts: plain CommonJS without a build step (SPEC §11).
  {
    files: ["desktop/**/*.cjs", "steam/**/*.cjs"],
    languageOptions: { sourceType: "commonjs" },
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Unpacked desktop builds (electron-builder).
    "release/**",
    // Agent worktrees (other checkouts of this repository).
    ".claude/**",
  ]),
]);

export default eslintConfig;
