#!/usr/bin/env bash
# Maintainer check (not part of adopting the guide): install the starter kit into a brand-new Vite (default) or Next.js app,
# exactly as SETUP-FOR-AI.md describes, and run the guardrail self-test.
# Run it after changing anything in starter/, and CI runs it weekly so upstream releases
# (Vite, ESLint, TypeScript, npm) can't silently break the guide.
# Usage: tools/try-starter.sh [work-dir]   (default: a new temp dir)
#        TEMPLATE=next tools/try-starter.sh [work-dir]
set -euo pipefail
GUIDE=$(cd "$(dirname "$0")/.." && pwd)
WORK=${1:-$(mktemp -d)}
TEMPLATE=${TEMPLATE:-vite}
APP="$WORK/sample-app"
echo "Guide: $GUIDE"; echo "App:   $APP ($TEMPLATE)"; echo "node $(node -v), npm $(npm -v)"
commit() { git -c user.email=ci@example.com -c user.name=ci commit -qm "$1"; }

cd "$WORK"
# @latest on purpose: this check exists to catch new template releases breaking the guide.
if [ "$TEMPLATE" = next ]; then
  npx --yes create-next-app@latest sample-app --ts --app --src-dir --eslint --tailwind \
    --use-npm --import-alias '@/*' --skip-install --yes >/dev/null
else
  npm create vite@latest sample-app -- --template react-ts --no-interactive >/dev/null
fi
cd "$APP"
git init -q && git add -A && { git diff --cached --quiet || commit "template"; }

# Step 1: agent rules
mkdir -p .claude/rules .github
cp "$GUIDE"/agent-rules/rules/*.md .claude/rules/
cp "$GUIDE"/agent-rules/CLAUDE.md .
if [ -f AGENTS.md ]; then   # Next.js ships its own: keep it and link the two (SETUP Step 1)
  printf '\n@AGENTS.md\n' >> CLAUDE.md
  printf '\nAlso follow the project rules in `CLAUDE.md` and `.claude/rules/`.\n' >> AGENTS.md
else
  cp "$GUIDE"/agent-rules/AGENTS.md .
fi
cp "$GUIDE"/agent-rules/CODING_CHECKLIST.md .github/
for f in $(grep -o '`[^`]*\.md`' CLAUDE.md | tr -d '`' | sort -u); do
  [ -e "$f" ] || { echo "CLAUDE.md points to a missing file: $f"; exit 1; }
done

# Step 2: lock the template's packages, then the supply-chain policy, then the tools
cp "$GUIDE"/starter/.npmrc .
[ -f package-lock.json ] || npm install --silent --min-release-age=0   # SETUP Step 2.3
if [ -f .oxlintrc.json ]; then npm uninstall --silent oxlint; rm .oxlintrc.json; fi
TS_PIN=""
if node -e 'process.exit(/^[~^]?7\./.test(require("./package.json").devDependencies.typescript||"")?0:1)'; then
  TS_PIN="typescript@5.9.3"   # new project: use the guide's tested stack (see SETUP-FOR-AI.md Step 2)
fi
EXTRA=""
if [ "$TEMPLATE" = next ]; then   # SETUP Step 2, Next.js notes
  npm uninstall --silent eslint-config-next
  EXTRA="@next/eslint-plugin-next@16.5.1 @types/node@24.19.4"
fi
# Run the exact install command from SETUP-FOR-AI.md, so the documented versions are the tested ones.
INSTALL=$(awk '/^npm install -D --save-exact/{f=1} f{print} f&&!/\\$/{exit}' "$GUIDE/SETUP-FOR-AI.md" | tr -d '\\\n')
[ -n "$INSTALL" ] || { echo "Could not find the install command in SETUP-FOR-AI.md"; exit 1; }
read -ra CMD <<< "$INSTALL $TS_PIN $EXTRA"   # split into words; no eval
"${CMD[@]}" --silent

# Step 3: config files
for f in .husky/pre-commit .gitattributes eslint.config.mjs .prettierrc knip.json .github/workflows/ci.yml \
  .github/workflows/gitleaks.yml .github/workflows/knip.yml .github/dependabot.yml \
  .claude/settings.json .claude/hooks/end-of-turn-check.sh scripts/test-guardrails.mjs scripts/audit-gate.mjs; do
  mkdir -p "$(dirname "$f")"; cp "$GUIDE/starter/$f" "$f"
done
node -e '
const fs=require("fs");const p=JSON.parse(fs.readFileSync("package.json"));
const f=JSON.parse(fs.readFileSync(process.argv[1]));
for (const [k,v] of Object.entries(f.scripts)) p.scripts[k]=v;
if (p.dependencies?.next) p.scripts.typecheck="next typegen && "+p.scripts.typecheck;
p["lint-staged"]=f["lint-staged"];fs.writeFileSync("package.json",JSON.stringify(p,null,2)+"\n")' "$GUIDE/starter/package.fragment.json"
sed -i.bak '/^# >>> SUPABASE/,/^# <<< SUPABASE/d' .husky/pre-commit && rm .husky/pre-commit.bak
if [ "$TEMPLATE" = next ]; then   # Next's plugin finds the routes; Tailwind lives in .css
  sed -i.bak -e '/"entry"/d' -e '/ignoreDependencies/d' -e 's/{ts,tsx}/{ts,tsx,css}/' knip.json && rm knip.json.bak
fi
chmod +x .husky/pre-commit .claude/hooks/end-of-turn-check.sh

mkdir -p examples && cp -R "$GUIDE/starter/examples/bad" examples/

# Step 4: hook
npm run --silent prepare

# Step 5: first run. The template's own links lack rel="noreferrer"; fix them as Step 5 allows.
if [ -f src/App.tsx ]; then
  sed -i.bak 's/rel="noopener"/rel="noreferrer"/g; s/target="_blank"\([[:space:]]*\)>/target="_blank" rel="noreferrer">/g' src/App.tsx && rm src/App.tsx.bak
fi
npx eslint . --fix >/dev/null || true
npx eslint . --quiet
npm run --silent typecheck
npx knip

# Step 6: prove it
npm run --silent test:guardrails

# Prove the self-test itself: switch a guardrail off and it must fail on that guardrail's line.
must_notice() {   # must_notice <file> <sed edit that breaks a guardrail> <line that must say FAIL>
  cp "$1" "$1.keep"
  sed -i.bak "$2" "$1" && rm "$1.bak"
  if cmp -s "$1" "$1.keep"; then echo "FAIL: the edit '$2' changed nothing in $1"; exit 1; fi
  OUT=$(npm run --silent test:guardrails 2>&1) && { echo "FAIL: the self-test passed with '$3' switched off"; exit 1; }
  grep -q "^FAIL  $3" <<< "$OUT" || { echo "FAIL: the self-test didn't name '$3':"; echo "$OUT"; exit 1; }
  mv "$1.keep" "$1"
  echo "OK    self-test notices when this stops firing: $3"
}
must_notice eslint.config.mjs "s/'max-lines': \\['error'/'max-lines': ['off'/" 'File over 300 lines is blocked'
must_notice eslint.config.mjs '/import-x\/resolver-next/d' 'Cross-domain import is blocked'   # rule still on, checks nothing
must_notice package.json 's/tsc -b --noEmit/tsc --version/' 'Typecheck catches a type error'
[ -z "$(git status --porcelain src/ | grep __guardrail_test__ || true)" ] || { echo "FAIL: the self-test left files in src/"; exit 1; }

node scripts/audit-gate.mjs
git add -A && commit "guardrails"
echo 'export const bad: number = "x"' > src/bad.ts && git add src/bad.ts
if commit "should fail" >/dev/null 2>&1; then
  echo "FAIL: the pre-commit hook let a type error through"; exit 1
fi
git reset -q && rm src/bad.ts
echo ""
echo "Starter OK: installed into a fresh app, every guardrail fired, the hook blocked a bad commit."
