#!/usr/bin/env bash
# Maintainer check: install the starter kit into a brand-new Vite + React + TypeScript app,
# exactly as SETUP-FOR-AI.md describes, and run the guardrail self-test.
# Run it after changing anything in starter/, and CI runs it weekly so upstream releases
# (Vite, ESLint, TypeScript, npm) can't silently break the guide.
# Usage: tools/try-starter.sh [work-dir]   (default: a new temp dir)
set -euo pipefail
GUIDE=$(cd "$(dirname "$0")/.." && pwd)
WORK=${1:-$(mktemp -d)}
APP="$WORK/sample-app"
echo "Guide: $GUIDE"; echo "App:   $APP"; echo "node $(node -v), npm $(npm -v)"

cd "$WORK"
npm create vite@latest sample-app -- --template react-ts --no-interactive >/dev/null
cd "$APP"
git init -q && git add -A && git -c user.email=ci@example.com -c user.name=ci commit -qm "template"

# Step 1: agent rules
mkdir -p .claude/rules .github
cp "$GUIDE"/agent-rules/rules/*.md .claude/rules/
cp "$GUIDE"/agent-rules/CLAUDE.md "$GUIDE"/agent-rules/AGENTS.md .
cp "$GUIDE"/agent-rules/CODING_CHECKLIST.md .github/
for f in $(grep -o '`[^`]*\.md`' CLAUDE.md | tr -d '`' | sort -u); do
  [ -e "$f" ] || { echo "CLAUDE.md points to a missing file: $f"; exit 1; }
done

# Step 2: lock the template's packages, then the supply-chain policy, then the tools
npm install --silent
cp "$GUIDE"/starter/.npmrc .
if [ -f .oxlintrc.json ]; then npm uninstall --silent oxlint; rm .oxlintrc.json; fi
TS_PIN=""
if node -e 'process.exit(/^[~^]?7\./.test(require("./package.json").devDependencies.typescript||"")?0:1)'; then
  TS_PIN="typescript@~5.9"   # new project: use the guide's tested stack (see SETUP-FOR-AI.md Step 2)
fi
npm install -D --silent $TS_PIN eslint@10 @eslint/js@10 globals typescript-eslint \
  eslint-plugin-import-x eslint-import-resolver-typescript @eslint-react/eslint-plugin \
  eslint-plugin-jsx-a11y-x eslint-plugin-react-hooks eslint-plugin-react-refresh \
  eslint-plugin-sonarjs eslint-config-prettier prettier vitest husky lint-staged knip

# Step 3: config files
for f in .husky/pre-commit eslint.config.js .prettierrc knip.json .github/workflows/ci.yml \
  .github/workflows/gitleaks.yml .github/workflows/knip.yml .github/dependabot.yml \
  .claude/settings.json .claude/hooks/end-of-turn-check.sh scripts/test-guardrails.mjs scripts/audit-gate.mjs; do
  mkdir -p "$(dirname "$f")"; cp "$GUIDE/starter/$f" "$f"
done
node -e '
const fs=require("fs");const p=JSON.parse(fs.readFileSync("package.json"));
const f=JSON.parse(fs.readFileSync(process.argv[1]));
for (const [k,v] of Object.entries(f.scripts)) p.scripts[k]=v;
p["lint-staged"]=f["lint-staged"];fs.writeFileSync("package.json",JSON.stringify(p,null,2)+"\n")' "$GUIDE/starter/package.fragment.json"
sed -i.bak '/^# >>> SUPABASE/,/^# <<< SUPABASE/d' .husky/pre-commit && rm .husky/pre-commit.bak
chmod +x .husky/pre-commit .claude/hooks/end-of-turn-check.sh

# Step 4: hook
npm run --silent prepare

# Step 5: first run. The template's own links lack rel="noreferrer"; fix them as Step 5 allows.
sed -i.bak 's/rel="noopener"/rel="noreferrer"/g; s/target="_blank"\([[:space:]]*\)>/target="_blank" rel="noreferrer">/g' src/App.tsx && rm src/App.tsx.bak
npx eslint . --fix >/dev/null || true
npx eslint . --quiet
npm run --silent typecheck
npx knip

# Step 6: prove it
npm run --silent test:guardrails
node scripts/audit-gate.mjs
git add -A && git -c user.email=ci@example.com -c user.name=ci commit -qm "guardrails"
echo 'export const bad: number = "x"' > src/bad.ts && git add src/bad.ts
if git -c user.email=ci@example.com -c user.name=ci commit -qm "should fail" >/dev/null 2>&1; then
  echo "FAIL: the pre-commit hook let a type error through"; exit 1
fi
git reset -q && rm src/bad.ts
echo ""
echo "Starter OK: installed into a fresh app, every guardrail fired, the hook blocked a bad commit."
