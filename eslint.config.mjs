import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "node_modules/**",
    "next-env.d.ts",
    "coverage/**",
    // Vendored skill assets are not application code (ADR 0016).
    ".opencode/**",
    "design-system/**",
  ]),
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      // Closing an inline editor after a successful server action is a
      // legitimate effect; the rule cannot see the action result.
      "react-hooks/set-state-in-effect": "off",
    },
  },
]);
