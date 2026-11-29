import { recommended } from "@effect/tsgo/oxlint-presets";
import { defineConfig } from "oxlint";

// Type-aware linting over the built-in plugins, the @effect/tsgo recommended
// preset and the vendored anti-slop rules. `bun run lint` also passes
// `--type-aware --type-check`.
export default defineConfig({
  plugins: [
    ...(recommended.plugins ?? []),
    "eslint",
    "typescript",
    "unicorn",
    "oxc",
    "import",
    "promise",
  ],
  jsPlugins: [
    {
      name: "anti-slop",
      specifier: "./tools/oxlint/anti-slop/index.ts",
    },
  ],
  options: {
    typeAware: true,
    typeCheck: true,
  },
  env: {
    node: true,
    browser: false,
    es2022: true,
  },
  // The anti-slop rules are vendored; lint them where they come from.
  ignorePatterns: ["tools/oxlint/anti-slop/**"],
  // Test helpers build fixtures step by step, as in machine-memory's base.
  overrides: [
    {
      files: ["*.test.ts"],
      rules: {
        "max-statements": "off",
      },
    },
  ],
  rules: {
    ...recommended.rules,
    "typescript/no-explicit-any": "error",
    "typescript/no-unsafe-assignment": "error",
    "typescript/no-unsafe-call": "error",
    "typescript/no-unsafe-member-access": "error",
    "typescript/no-unsafe-return": "error",
    "no-unused-vars": [
      "error",
      {
        vars: "all",
        args: "after-used",
        caughtErrors: "all",
        ignoreRestSiblings: false,
        varsIgnorePattern: "^_",
        argsIgnorePattern: "^_",
        caughtErrorsIgnorePattern: "^_",
      },
    ],
    "no-undef": "error",
    "no-unreachable": "error",
    "no-dupe-keys": "error",
    "no-dupe-class-members": "error",
    "no-fallthrough": "error",
    "no-duplicate-imports": "error",
    "no-implied-eval": "error",
    "no-eval": "error",
    "no-debugger": "error",
    "no-console": [
      "error",
      {
        allow: ["warn", "error"],
      },
    ],
    "no-with": "error",
    "no-proto": "error",
    "no-new-wrappers": "error",
    "no-iterator": "error",
    "no-labels": "error",
    "no-var": "error",
    "no-shadow": ["error"],
    "no-param-reassign": "error",
    "no-extend-native": "error",
    "no-func-assign": "error",
    "no-empty-function": "error",
    "no-extra-bind": "error",
    "no-useless-constructor": "error",
    "no-unused-expressions": "error",
    eqeqeq: [
      "error",
      "always",
      {
        null: "ignore",
      },
    ],
    curly: ["error", "all"],
    "no-implicit-coercion": [
      "error",
      {
        boolean: true,
        number: true,
        string: true,
        disallowTemplateShorthand: true,
      },
    ],
    "prefer-const": [
      "error",
      {
        destructuring: "all",
      },
    ],
    "prefer-arrow-callback": "error",
    complexity: ["error", 10],
    "max-depth": ["error", 4],
    "max-params": ["error", 5],
    "max-statements": ["error", 10],
    "import/no-duplicates": "error",
    "import/no-mutable-exports": "error",
    "anti-slop/no-chained-type-assertions": "error",
    "anti-slop/no-conditional-empty-object-spread": "error",
    "anti-slop/no-known-value-widening": "error",
    "anti-slop/no-object-parameters": "error",
    "anti-slop/no-runtime-typeof": "error",
    "anti-slop/no-shape-in-symbol-names": "error",
    "anti-slop/no-unknown-parameters": "error",
    "anti-slop/no-unknown-type-aliases": "error",
    "anti-slop/no-unsafe-dictionary-type": "error",
    "anti-slop/no-widen-then-assert": "error",
  },
});
