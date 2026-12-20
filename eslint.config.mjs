// ESLint "flat config": an array of config objects, applied in order.
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier";

export default tseslint.config(
  {
    ignores: [
      "node_modules/",
      ".next/",
      "coverage/",
      "notes/",
      "next-env.d.ts",
      "src/generated/**",
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  // The engine must stay framework-independent: nothing in core/ may import
  // Next.js or React, so it could be moved behind Express (or a CLI) unchanged.
  {
    files: ["src/core/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["next", "next/*", "react", "react/*", "react-dom", "react-dom/*"],
              message:
                "core/ must not depend on Next.js or React. Keep the engine framework-independent.",
            },
          ],
        },
      ],
    },
  },

  // Last: turns off every ESLint rule that would conflict with Prettier,
  // so Prettier alone decides formatting.
  prettier,
);
