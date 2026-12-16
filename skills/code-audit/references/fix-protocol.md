# "Fix the audit": remediation protocol

> **Trigger:** "fix the audit", "fix audit", "fix audit issues"
> **Optional scope:** "fix audit checks 1-5", "fix audit: lint + types", "fix audit except structural"

This is an execution protocol, not an analysis. It is the **only** mode of this skill that edits repo files.

## Before touching anything
1. Resolve `$REPO`, the profile and the report dir, exactly as in `recon.md` §1–4.
2. Read the repo's rules files: the profile's `rulesFiles`, or CLAUDE.md, `.claude/rules.md`, the architecture and coding-standards docs.
3. **Obey the repo's git rules.** If they say to work on a dev branch, confirm before commits, or run the full test suite before committing, follow them. **This protocol never commits on its own.** It leaves the changes uncommitted and reports them.
4. **Plan source:**
   - Use the newest `AUDIT-FIX-*.md` in the report dir. If an Agent 9 reconciliation ran, prefer the reconciled version: the same file, rewritten.
   - If there is none, use the newest `FULL-AUDIT-*.findings.json`, or the FAIL and WARN rows of the latest `AUDIT-*.md`.
   - Filter to the user's scope.
5. **Review first, patch only approved findings.** Before editing anything, show the in-scope findings as a short list: ID, severity, one line on what is wrong, and the phase it falls in. Ask which IDs to fix. "All of phase 1", "everything except S1C-04" and "all" are fine answers. Fix only the IDs the user approved, and report every other one as skipped. If the user already named IDs or a phase in the trigger ("fix audit S1A-01, SEQ-03"), treat that as the approval and don't ask again.

## Three phases (finish each one before starting the next)

### Phase 1: Mechanical (auto-fix approved IDs, no further confirmation)
- Unused or missing imports.
- Debug logging routed through the repo's logger, when one exists.
- Bare index keys replaced with keys that carry context.
- Missing barrels.
- Obvious `any` types.
- Dead re-exports.
- Hook-dependency suppressions, where adding the dependency is safe.
- Hooks and helpers moved out of `components/` (within a single domain).

After each file, run the repo's lint command on that file, and fix any new errors before moving on.

### Phase 2: Logical (auto-fix approved IDs unless ambiguous)
- `any` types whose correct type needs a check of the usage sites.
- Cross-domain imports, resolved through the shared layer.
- Logic-in-UI moved into the engine or controller.
- DRY extraction, once a pattern appears 3 or more times.

**When ambiguous**, for example "engine or controller?" or "orchestrator exception?", stop, explain the choice in plain words, and wait.

### Phase 3: Structural (always confirm first)
Covers:
- splitting oversized files;
- moving files between domains;
- renaming public APIs;
- creating new shared modules or domains;
- **any change to calculation logic in the engine or core layer**;
- anything that changes how other files import a module.

For each one, state the files involved, the new structure, how many imports change, and the risk to behavior. Then wait for approval.

## Safety
- **No new dependencies** without approval.
- **Don't remove defensive logic** unless you've verified it's dead.
- **Never guess business logic.** If a calculation looks wrong and you aren't sure, escalate it.
- **Leave calculations in `engineDirs` alone** unless the audit explicitly flagged them as broken. Any fix to one needs a test that proves the corrected number.
- **Anything that touches more than 2 files** counts as structural (Phase 3).

## Skip
- Documented exceptions.
- INFO metrics (`!important`, TODO counts, dead files), unless the user asks for them.
- Anything out of scope.

List every skipped item at the end.

## Completion
```
## Audit Fix Summary
- In scope: N · Approved: N · Fixed: N · Skipped (not approved/exception/INFO/scope): N · Awaiting structural approval: N
- New lint errors introduced: 0 (verified with <command>)
- Tests run: <command> → <result>
- Changes are UNCOMMITTED (per repo git rules)
```

Then say: "Fixes complete. Say 'run an audit' to verify." Don't start a new audit automatically, don't refactor beyond the findings, and don't mix in feature work.
