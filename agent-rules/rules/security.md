# Security baseline

Read this before touching auth, data access, payments, file uploads, webhooks, or anything that
handles user input. When a rule here conflicts with "make it work", the rule wins: ask the human.

## Who is asking, and are they allowed?

- **Every server route and server action checks auth first.** No "the UI hides the button" security:
  the API is public whether the button shows or not.
- **Check ownership, not just login.** Loading `/invoices/:id` must confirm the record belongs to the
  user (or their team/workspace). Filter queries by owner or workspace id; never trust an id from the
  client alone.
- **Never trust role, price, user id or workspace id sent by the client.** Read them from the session
  or the database.
- **Enable row-level security (RLS) on every table**, with a deny-all baseline until real policies
  exist. A new table without RLS is a bug.
- **Admin and service-role keys stay on the server.** Anything in the client bundle is public, including
  env vars with a public prefix (`VITE_`, `NEXT_PUBLIC_`).

## Input and output

- **Validate every input at the boundary** with a schema (for example Zod): type, length, range,
  allowed values. Reject; don't try to "clean up".
- **Parameterized queries only.** Never build SQL, shell commands or file paths by string
  concatenation with user input.
- **No `dangerouslySetInnerHTML`, `eval` or `new Function`** on anything a user can influence. If you
  must render HTML, sanitize it with a maintained library.
- **Error messages to the client are generic.** Details (stack traces, SQL, ids of other records) go
  to server logs only.
- **Never log secrets, tokens, passwords or full request bodies** that may contain them.

## Integrations

- **Verify webhook signatures** (Stripe, GitHub, etc.) before any write, using the raw body.
- **Protect cron and scheduled-job endpoints** with a secret bearer token checked on every call.
- **Encrypt third-party API keys that users give you** before storing them (for example AES-256-GCM
  with a key from the environment). Never return them to the client after saving.
- **Rate-limit** login, sign-up, password reset, and any endpoint that costs money (AI calls, email,
  SMS).

## Browser

- **Security headers in production:** HTTPS with HSTS, a Content-Security-Policy, `X-Content-Type-Options:
  nosniff`, and a frame-ancestors policy.
- **Cookies holding sessions:** `HttpOnly`, `Secure`, `SameSite=Lax` or stricter.
- **Links with `target="_blank"`** need `rel="noopener noreferrer"` (the lint config enforces this).

## File uploads

- Check type by content, not just extension, and cap the size.
- Store outside the web root or in object storage with private access; serve through signed URLs.
- Never use the uploaded filename as a path.

## AI features

- **Treat LLM output as untrusted input.** Validate it before using it in a query, a command, HTML or
  a tool call.
- **Never let the model decide authorization.** "The AI said the user is an admin" is not a check.
- **Assume prompt injection.** Text from documents, emails or web pages can carry instructions. Keep
  tools the model can call to the minimum, and scope them to the current user's data.
- **Don't send secrets or other users' data** into a prompt.

## Dependencies

- **Ask the human before adding a dependency.** Say what it does and why existing code or the standard
  library won't do.
- Prefer well-maintained packages with many users. Check the spelling: typosquats are common.
- **Run the repo-safety-audit skill** before installing an unfamiliar repo, skill, MCP server or GitHub
  Action.

## When you change security-relevant code

1. Update `docs/security-posture.md` (current posture and change log).
2. Add a test that proves the check works: the wrong user gets a 403/404, the bad input is rejected.
3. Mention the change in the commit message so a reviewer looks at it.
