# Security

This repository contains configuration, documentation and audit tooling, not a running service.

If you find a problem, such as a config here that weakens security, or a secret that slipped into the
history, please open a GitHub issue **without** the sensitive detail and ask for a private contact,
or use GitHub's private vulnerability reporting if it is enabled on this repo.

## Looking for the security guidance?

This file is only about reporting problems **in this repo**. The guidance for securing **your** app
is in [`docs/security.md`](docs/security.md): eight layers from agent permissions and secret scanning
to supply-chain policy, an app-security baseline your AI reads
([`agent-rules/rules/security.md`](agent-rules/rules/security.md)), and a periodic deep audit.

Want a template for your own project's security posture file? See
[`docs/security-posture-template.md`](docs/security-posture-template.md).
