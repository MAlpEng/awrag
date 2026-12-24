# Contributing to awRAG

Thanks for taking the time to look at this. Bug reports, documentation fixes and
pull requests are welcome. Please read the short rules below before you start.

## What this repository is

This is the public source of awRAG, a self-hostable document search and retrieval
tool (see `README.md`). There is no hosted instance attached to this repository
and no service you can sign up for through it. Nobody here runs your deployment.

## License of contributions: inbound = outbound

The project is licensed under **AGPL-3.0-only** (see `LICENSE`). By submitting a
contribution you license it to the project under the same terms. There is **no
CLA** (Contributor License Agreement) and nothing to sign.

## Developer Certificate of Origin (DCO)

Every commit must carry a `Signed-off-by` line. That line is your statement that
you have the right to submit the code under the project license. The sign-off is
the Developer Certificate of Origin 1.1, https://developercertificate.org. The
part that matters here:

> By making a contribution to this project, I certify that:
>
> (a) The contribution was created in whole or in part by me and I have the right
> to submit it under the open source license indicated in the file; or
>
> (b) The contribution is based upon previous work that, to the best of my
> knowledge, is covered under an appropriate open source license and I have the
> right under that license to submit that work with modifications, whether
> created in whole or in part by me, under the same open source license (unless
> I am permitted to submit under a different license), as indicated in the file;
> or
>
> (c) The contribution was provided directly to me by some other person who
> certified (a), (b) or (c) and I have not modified it.
>
> (d) I understand and agree that this project and the contribution are public
> and that a record of the contribution (including all personal information I
> submit with it, including my sign-off) is maintained indefinitely and may be
> redistributed consistent with this project or the open source license(s)
> involved.

Add it with:

```bash
git commit -s -m "fix: describe the change"
```

`-s` appends `Signed-off-by: Your Name <your@email>`, using the identity from your
git config. Use your real name and a reachable address. If a commit is missing
the line, amend it (`git commit --amend -s`) or add it in a follow-up commit.

## Practical workflow

1. Open an issue first for anything larger than a typo or a small bug fix, so we
   do not both build the same thing.
2. Keep changes small and single-purpose. Conventional commit prefixes
   (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`) are expected.
3. TypeScript is strict: no `any`, no `@ts-ignore`, no disabling of lint rules to
   get a build through.
4. Database migrations belong in `supabase/migrations/` and must be additive and
   re-runnable. Never rewrite an existing migration.
5. Security-relevant changes: read `SECURITY.md` first. Do not open a public
   issue for a vulnerability.

## Code of conduct

Participation is covered by `CODE_OF_CONDUCT.md` (Contributor Covenant 2.1).
Report unacceptable behavior to alp@1grain.tech.

## Trademark

The AGPL covers the code, not the name. Do not ship a fork under the name
"awRAG" or "awRAG.io", and do not use the logo. See `TRADEMARK.md`.

## Support: none promised

There is **no SLA, no support contract and no guaranteed response time**. This is
a side project maintained next to other work. Issues and pull requests are
answered when time allows, best effort, and a pull request may stay open for a
while. If you need a supported deployment, run it yourself and read the
documentation; do not expect enterprise support here.

## Self-hosting questions

Documentation for running your own instance lives in `docs/self-host/`
(start with `docs/self-host/README.md`). Questions that are truly about
your own deployment are usually answered faster by the documentation than by an
issue.
