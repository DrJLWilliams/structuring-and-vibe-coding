# Secrets

Anything printed in an AI session lands in the transcript. Treat a printed secret as leaked.

- **Never `cat`, `grep`, `echo` or print `.env` files, tokens or credential files.**
- To check configuration, test whether a value is **set**, never what it is:

  ```bash
  [ -n "$OPENAI_API_KEY" ] && echo "set" || echo "missing"
  ```

- **Don't trust masking regexes.** One once failed on a new key prefix and printed two full API keys.
  Not reading the secret beats reading it through a mask.
- **Never go hunting through `.env` files for a key to test with.** Ask the human to provide it.
- **Never commit secrets.** Keep `.env*` in `.gitignore` (except a `.env.example` with fake values),
  and let Gitleaks in CI catch mistakes.
- **Server-only keys stay on the server.** Anything bundled into the browser is public.

## If a secret is exposed

1. Tell the human immediately and treat it as compromised.
2. **Rotate it**: revoke and reissue at the provider, then update `.env` and every deployment.
3. Check the provider's usage logs for abuse. Redacting a transcript is containment, not a fix.
