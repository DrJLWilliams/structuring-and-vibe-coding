// Anti-spaghetti ESLint config for TypeScript + React (ESLint 9 flat config).
// Every rule below exists to stop a specific way AI-written code rots.
// Start with these as warnings if you are adding them to an existing repo,
// then promote to 'error' as the count reaches zero.
import js from '@eslint/js'
import globals from 'globals'
import importPlugin from 'eslint-plugin-import'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import react from 'eslint-plugin-react'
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

export default defineConfig([
  globalIgnores(['dist', 'build', 'coverage', 'node_modules', '*.config.js', '*.config.ts']),

  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      ...tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    plugins: { react, sonarjs, import: importPlugin, 'jsx-a11y': jsxA11y },
    languageOptions: {
      ecmaVersion: 'latest',
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true }, sourceType: 'module' },
    },
    settings: {
      react: { version: 'detect' },
      // Without a resolver that knows .ts/.tsx, eslint-plugin-import can't resolve TypeScript
      // imports and the boundary rule below silently checks NOTHING. If you use path aliases
      // (@shared/*), install eslint-import-resolver-typescript and use { typescript: true } here.
      'import/resolver': { node: { extensions: ['.js', '.jsx', '.ts', '.tsx'] } },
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
      'import/no-duplicates': 'error',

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
      'react/jsx-key': 'error',
      'react/no-array-index-key': 'warn',
      'react/jsx-no-target-blank': 'error',
      'react/jsx-no-constructed-context-values': 'warn',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],

      // -- Accessibility (as warnings so you can fix incrementally) -------------
      ...Object.fromEntries(
        Object.entries(jsxA11y.flatConfigs.recommended.rules).map(([rule, cfg]) => [
          rule,
          Array.isArray(cfg) ? ['warn', ...cfg.slice(1)] : 'warn',
        ])
      ),

      // -- Imports and architecture ----------------------------------------------
      'import/first': 'error',
      'import/newline-after-import': 'warn',
      'import/no-restricted-paths': ['error', { zones: domainZones }],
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
