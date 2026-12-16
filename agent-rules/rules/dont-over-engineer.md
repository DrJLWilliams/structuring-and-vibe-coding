# Don't over-engineer

AI assistants fail in two directions: copy-paste spaghetti, and cathedral-building. This file is the
guard against the second.

- **Only make the change that was asked for.** No drive-by "improvements", renames or refactors
  outside the task. Mention them instead.
- **Three similar lines beat a premature abstraction.** Extract when the duplication is real
  (a third copy, or logic that must stay in sync), not when it might happen someday.
- **No error handling for impossible states.** Validate at the boundaries (user input, network,
  files); trust your own types inside.
- **No configuration options nobody asked for.** Every option is a branch to test forever.
- **No new dependency for something a few lines can do.** Each dependency is code you didn't
  read, updates you must take, and attack surface.
- **Prefer boring.** The obvious solution a new teammate understands in a minute beats the clever one.
