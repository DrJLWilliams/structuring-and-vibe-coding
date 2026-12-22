# Bad example: every file here must be rejected

**This code is wrong on purpose. Don't fix it, don't copy it, and don't import from it.**

A lint rule can look right in the config and never fire. So each file in `src/` breaks one guardrail, and
that guardrail **must** reject it. `npm run test:guardrails` checks every one. If a guardrail quietly
stops working, its bad file gets through and the self-test fails, on your machine and in CI.

| File in `src/` | What's wrong | What must reject it |
|---|---|---|
| `domains/bad-example-orders/cross-domain-import.ts.txt` | One feature imports another | ESLint `import-x/no-restricted-paths` |
| `shared/bad-example/shared-imports-domain.ts.txt` | Shared code imports a feature | ESLint `import-x/no-restricted-paths` |
| `domains/bad-example-billing/domain-imports-app.ts.txt` | A feature imports the app layer | ESLint `import-x/no-restricted-paths` |
| `bad-example/oversized-file.ts.txt` | 320 lines of code; the limit is 300 | ESLint `max-lines` |
| `bad-example/conditional-hook.tsx.txt` | React hook inside an `if` | ESLint `react-hooks/rules-of-hooks` |
| `bad-example/missing-key.tsx.txt` | List items without a `key` | ESLint `@eslint-react/no-missing-key` |
| `bad-example/unsafe-link.tsx.txt` | New-tab link without `rel` | ESLint `@eslint-react/dom-no-unsafe-target-blank` |
| `bad-example/image-without-alt.tsx.txt` | Image without alt text | ESLint `jsx-a11y-x/alt-text` (warning) |
| `bad-example/copy-pasted-function.ts.txt` | The same function twice | ESLint `sonarjs/no-identical-functions` (warning) |
| `bad-example/too-complex.ts.txt` | 17 paths through one function; the limit is 15 | ESLint `complexity` (warning) |
| `bad-example/type-error.ts.txt` | Text where a number belongs | Typecheck, and the end-of-turn hook |
| `bad-example/wrong-value.test.ts.txt` | A test that has to fail | Vitest |

"Warning" means the rule reports the problem but doesn't block a commit by default. The self-test
accepts those as a warning or an error. The others must be errors.

`tax-rate.ts.txt` and `app-value.ts.txt` aren't bad. The wrong imports need something real to import.

## Why the files end in `.txt`

So they can't break your project. ESLint, TypeScript, Vitest, Knip and your build all skip `.txt` files,
so your normal lint and CI stay green with this folder in place. The self-test copies each file
into a throwaway folder under `src/` without the `.txt`, checks that it's rejected, and deletes the copy.

## Adding one

Added a rule you care about? Add a file here that breaks it, add a line to the list at the top of
`scripts/test-guardrails.mjs`, and add a row above. A file with no check fails the self-test, and so
does a check with no file.
