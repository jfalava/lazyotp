import cloudflare from "@cloudflare/oxlint-config";
import { recommended } from "@effect/tsgo/oxlint-presets";
import { defineConfig } from "oxlint";
import type { DummyRule, DummyRuleMap, OxlintConfig } from "oxlint";

// @cloudflare/oxlint-config is the base. `options` is root-only, so it is added back below.
const { options: presetOptions, ...preset } = cloudflare;

// The anti-slop rules the preset does not carry (tools/oxlint/anti-slop/UPSTREAM.md). Absolute
// specifiers, as the preset uses, resolve the same from any config that spreads this one.
const antiSlop = new URL("./tools/oxlint/anti-slop/", import.meta.url).pathname;

const plugins: NonNullable<OxlintConfig["plugins"]> = [
  ...(preset.plugins ?? []),
  ...(recommended.plugins ?? []),
  "eslint",
  "typescript",
  "unicorn",
  "oxc",
  "import",
  "promise",
];

const ownRules: DummyRuleMap = {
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
  // Type imports stay separate, as consistent-type-specifier-style requires.
  "no-duplicate-imports": ["error", { allowSeparateTypeImports: true }],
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
};

const antiSlopRules: DummyRuleMap = {
  "anti-slop/no-module-mocking": "error",
  "anti-slop/no-runtime-typeof": "error",
  "anti-slop/no-shape-in-symbol-names": "error",
  "anti-slop/no-unknown-parameters": "error",
  "anti-slop/require-safety-comment-for-type-assertion": "error",
};

// Preset rules left as this repo had them, or turned off for good.
const policyRules: DummyRuleMap = {
  // Off as before the preset; not widened yet.
  "typescript/no-non-null-assertion": "off",
  "typescript/no-unsafe-type-assertion": "off",
  // Taste: `T[]` and `Array<T>` are both fine.
  "typescript/array-type": "off",
  // anti-slop/no-unknown-parameters only accepts an unparsed `cause`, so catch callbacks keep that
  // name.
  "unicorn/catch-error-name": "off",
};

const rules: DummyRuleMap = {
  ...preset.rules,
  ...recommended.rules,
  ...ownRules,
  ...antiSlopRules,
  ...policyRules,
};

// The preset relaxes these in test files; tests stay as strict as the rest of the code.
const testStrictRules = [
  "typescript/no-explicit-any",
  "typescript/no-non-null-assertion",
  "typescript/no-unsafe-argument",
  "typescript/no-unsafe-assignment",
  "typescript/no-unsafe-member-access",
].map((rule): [string, DummyRule] => [rule, rules[rule] ?? "off"]);

// Type-aware linting over @cloudflare/oxlint-config, the @effect/tsgo recommended preset, the
// anti-slop remainder and the project's own rules, which win where they overlap. `bun run lint`
// also passes `--type-aware --type-check`.
export default defineConfig({
  ...preset,
  plugins: plugins.filter((plugin, index) => plugins.indexOf(plugin) === index),
  jsPlugins: [...(preset.jsPlugins ?? []), { name: "anti-slop", specifier: `${antiSlop}index.ts` }],
  // The preset turns oxlint's correctness category off.
  categories: { correctness: "error" },
  options: {
    ...presetOptions,
    typeAware: true,
    typeCheck: true,
  },
  env: {
    node: true,
    browser: false,
    es2022: true,
  },
  // The anti-slop remainder is vendored; lint it where it comes from.
  ignorePatterns: [...preset.ignorePatterns, "tools/oxlint/anti-slop/**"],
  overrides: [
    ...(preset.overrides ?? []),
    {
      files: [
        "**/*.{test,spec,integration,e2e}.{ts,tsx,mts,cts}",
        "**/__tests__/**/*.{ts,tsx,mts,cts}",
      ],
      rules: {
        ...Object.fromEntries(testStrictRules),
        // A correctness rule, so it ran in tests before the preset turned it off there.
        "typescript/unbound-method": "error",
      },
    },
    // Test helpers build fixtures step by step, as in machine-memory's base.
    {
      files: ["*.test.ts"],
      rules: {
        "max-statements": "off",
      },
    },
  ],
  rules,
});
