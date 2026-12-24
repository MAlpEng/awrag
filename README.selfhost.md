# awRAG.io self-hosting

Run awRAG on your own machine: one Linux box, one command, your documents stay there.
Everything in this stack is open source under AGPL-3.0-only (see [`LICENSE`](LICENSE)).

```bash
git clone https://github.com/MAlpEng/awrag.git awrag && cd awrag

./scripts/selfhost-init-env.sh          # writes .env, generates all secrets
$EDITOR .env                            # set AI_SERVICE_URL / AI_SERVICE_KEY / AI_MODEL_ID

docker compose -f compose.selfhost.yaml up -d --build
```

Then open <http://localhost:3000>, sign up (no e-mail confirmation by default) and upload
a PDF. Migrations run automatically as a one-shot container before the app starts.

The full guide is **[`docs/self-host/README.md`](docs/self-host/README.md)**: requirements,
what the first build costs, health checks, the BYO model key, the local-vs-cloud embedding
trade-off, updating, backup and restore with `pg_dump`, and the known limits. The five
failures that actually happen on a first start are in
[`docs/self-host/TROUBLESHOOTING.md`](docs/self-host/TROUBLESHOOTING.md).

Two facts worth having before you start:

- Requirements are a Linux x86_64 host (not Docker Desktop on macOS/Windows, because app
  and worker use `network_mode: host`), 8 GB RAM, 25 GB disk.
- There is no billing, no teams, no SLA and no support contract on this path. Every
  published port binds `127.0.0.1`; exposure is your reverse proxy's job.

Source code offer under AGPL section 13: <https://github.com/MAlpEng/awrag>.
