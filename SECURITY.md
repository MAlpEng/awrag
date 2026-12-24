# Security Policy

## Reporting a vulnerability

Report security issues **privately by e-mail** to:

```
alp@1grain.tech
```

Please do not open a public issue, a public pull request or a discussion for a
vulnerability, and do not post proof-of-concept code publicly before a fix is
available.

Helpful in the report:

- affected version or commit, and how you run the instance (self-hosted, with
  which parts: app only, or the full stack including Supabase services),
- what an attacker can do with the bug (read other users' documents, escalate to
  another role, execute code, exfiltrate keys),
- steps to reproduce, request/response pairs or a log excerpt with secrets
  removed.

If you want to encrypt the report, say so in a first short mail and a key can be
arranged.

## What to expect

- Acknowledgement of the report as soon as it is read, usually within a few days.
- An assessment whether it is a vulnerability in this code or a misconfiguration
  of a deployment. Self-hosting problems are documented, not always fixable here.
- A fix, or a decision not to fix, with a reason. If a fix lands, credit is given
  in the commit or release note unless you ask otherwise.

**No bug bounty.** There is no reward program and no payment for reports. This is
a project maintained next to other work; time is best effort and there is no SLA
and no guaranteed response time.

## Scope

In scope: this repository's own code, meaning the Next.js app (`src/`), the
browser extension (`chrome-extension/`) and the SQL policies and functions in
`supabase/migrations/`.

Not in scope here:

- upstream dependencies (report them upstream; a note here is still welcome),
- the Supabase services themselves (`supabase/auth`, `rest`, `storage`, `realtime`),
- a hosted service you do not run yourself, and any deployment's own
  configuration, open ports or key handling.

## Handling secrets in your own deployment

The self-hosted stack requires secrets to be set locally (`.env` files, JWT
secrets, service keys). These are never part of the repository. If you believe a
secret of **this** project has leaked into the public tree or its history, report
it through the private address above; for your own instance, rotate the value.
