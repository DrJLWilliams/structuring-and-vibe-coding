// Anti-spaghetti ESLint config for TypeScript + React (ESLint 10 flat config).
// Every rule below exists to stop a specific way AI-written code rots.
// Start with these as warnings if you are adding them to an existing repo,
// then promote to 'error' as the count reaches zero.
import js from '@eslint/js'
import globals from 'globals'
import { importX } from 'eslint-plugin-import-x'
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript'
import jsxA11y from 'eslint-plugin-jsx-a11y-x'
import eslintReact from '@eslint-react/eslint-plugin'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import sonarjs from 'eslint-plugin-sonarjs'
import tseslint from 'typescript-eslint'
import prettierConfig from 'eslint-config-prettier'
import { defineConfig, globalIgnores } from 'eslint/config'
import { existsSync, readdirSync } from 'node:fs'

// ---------------------------------------------------------------------------
// Architecture boundaries (bulletproof-react style: shared -> domains -> app).
// A domain may not import another domain; shared code may not import domains
// or app; domains may not import app. The domain list is read from the folders
// under src/domains/, so a new feature folder is covered the moment it exists:
// nobody has to remember to add it here. (Built from one list on purpose, not
// 12 copy-pasted blocks.) Using src/features/ instead? Change DOMAINS_DIR and
// the paths in the zones below.
// ---------------------------------------------------------------------------
const DOMAINS_DIR = 'src/domains'
const DOMAINS = existsSync(DOMAINS_DIR)
  ? readdirSync(DOMAINS_DIR, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
  : []

const domainZones = [
  ...DOMAINS.map((name) => ({
    target: `./src/domains/${name}/**/*`,
    from: `./src/domains/!(${name})/**/*`,
    message: `The ${name} domain cannot import from other domains. Move shared code to src/shared/.`,
  })),
  {
    target: './src/shared/**/*',
    from: ['./src/domains/**/*', './src/app/**/*'],
    message: 'Shared code cannot import from domains or app. Move the dependency into src/shared/.',
  },
  {
    target: './src/domains/**/*',
    from: './src/app/**/*',
    message: 'Domains cannot import from app. Imports flow shared -> domains -> app.',
  },
]

// ---------------------------------------------------------------------------
// Next.js: detected from next.config.*. Adds Next's own rules (core web vitals) and
// skips the Vite-only fast-refresh rule. Needs: npm i -D @next/eslint-plugin-next
// ---------------------------------------------------------------------------
const IS_NEXT = ['next.config.js', 'next.config.mjs', 'next.config.ts'].some((f) => existsSync(f))
const nextConfigs = IS_NEXT
  ? [(await import('@next/eslint-plugin-next')).default.configs['core-web-vitals']]
  : []

export default defineConfig([
  globalIgnores([
    'dist', 'build', 'coverage', 'node_modules', '*.config.js', '*.config.ts', '*.config.mjs',
    '.next', 'out', 'next-env.d.ts',
  ]),
  ...nextConfigs,

  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      ...tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      ...(IS_NEXT ? [] : [reactRefresh.configs.vite]),
    ],
    plugins: { '@eslint-react': eslintReact, sonarjs, 'import-x': importX, 'jsx-a11y-x': jsxA11y },
    languageOptions: {
      ecmaVersion: 'latest',
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true }, sourceType: 'module' },
    },
    settings: {
      // Without a resolver that understands TypeScript, the boundary rule below can't resolve
      // imports and silently checks NOTHING. This one also reads tsconfig path aliases (@shared/*).
      'import-x/resolver-next': [createTypeScriptImportResolver()],
    },
    rules: {
      // -- File and function size: the #1 spaghetti signal --------------------
      // A hard cap forces the AI to split code into named, testable pieces
      // instead of growing one 1,500-line "god file".
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['warn', { max: 150, skipBlankLines: true, skipComments: true }],

      // -- Complexity (KISS) ---------------------------------------------------
      complexity: ['warn', 15],
      'sonarjs/cognitive-complexity': ['warn', 15],
      'max-depth': ['warn', 4],
      'max-nested-callbacks': ['warn', 3],

      // -- Duplication (DRY) ---------------------------------------------------
      'sonarjs/no-identical-functions': 'warn',
      'sonarjs/no-duplicate-string': ['warn', { threshold: 5 }],
      'sonarjs/no-collapsible-if': 'warn',
      'sonarjs/prefer-immediate-return': 'warn',
      'import-x/no-duplicates': 'error',

      // -- Production readiness ------------------------------------------------
      'no-console': ['warn', { allow: ['error'] }],
      'no-debugger': 'error',
      'no-alert': 'warn',

      // -- Error prevention ----------------------------------------------------
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-var': 'error',
      'prefer-const': 'warn',
      'no-implicit-coercion': 'warn',
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-else-return': 'warn',
      'no-useless-return': 'warn',
      curly: ['warn', 'multi-line'],
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { varsIgnorePattern: '^_', argsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/consistent-type-imports': ['warn', { prefer: 'type-imports' }],

      // -- React ---------------------------------------------------------------
      '@eslint-react/no-missing-key': 'error',
      '@eslint-react/no-array-index-key': 'warn',
      '@eslint-react/dom-no-unsafe-target-blank': 'error',
      '@eslint-react/no-unstable-context-value': 'warn',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      ...(IS_NEXT ? {} : { 'react-refresh/only-export-components': ['warn', { allowConstantExport: true }] }),

      // -- Accessibility (as warnings so you can fix incrementally) -------------
      ...Object.fromEntries(
        Object.entries(jsxA11y.configs.recommended.rules).map(([rule, cfg]) => [
          rule,
          Array.isArray(cfg) ? ['warn', ...cfg.slice(1)] : 'warn',
        ])
      ),

      // -- Imports and architecture ----------------------------------------------
      'import-x/first': 'error',
      'import-x/newline-after-import': 'warn',
      'import-x/no-restricted-paths': ['error', { zones: domainZones }],
    },
  },

  // Tests may be longer and repeat strings; keep the other rules.
  {
    files: ['**/*.test.{ts,tsx}', '**/*.spec.{ts,tsx}'],
    rules: {
      'max-lines': 'off',
      'max-lines-per-function': 'off',
      'sonarjs/no-duplicate-string': 'off',
      'max-nested-callbacks': 'off',
    },
  },

  // Must be last: turns off style rules that Prettier owns.
  prettierConfig,
])
