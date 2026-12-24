# awRAG.io — App-Image fuer den Self-Host-Stack (compose.selfhost.yaml).
#
# Multi-Stage: gebaut wird mit allen devDependencies, ausgeliefert wird nur der
# Next.js-Standalone-Server (`output: 'standalone'` in next.config.js) plus
# statische Assets. Kein Root-Prozess, kein npm im Laufzeit-Image.
#
# Wichtig: NEXT_PUBLIC_* wird zur BUILD-Zeit in das Client-Bundle einkompiliert.
# Wer die URLs im Betrieb aendert, muss das Image neu bauen (siehe README.selfhost.md).

# ---------------------------------------------------------------- build stage
FROM node:22-bookworm-slim AS build

WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1

# Bewusst KEIN NODE_ENV=production in der Build-Stufe: npm ci wuerde sonst die
# devDependencies (tailwindcss, typescript) auslassen und der Build bricht.

# Build-Argumente: nur die Werte, die im Browser-Bundle landen.
ARG NEXT_PUBLIC_SUPABASE_URL=http://localhost:8000
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY=build-placeholder-anon-key
ARG NEXT_PUBLIC_APP_URL=http://localhost:3000

ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY \
    NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_USE_STRIPE=false

# Dummy-Werte, damit der Build nicht an fehlenden Secrets scheitert. Sie werden
# nicht in den Server-Code einkompiliert (nur NEXT_PUBLIC_* wird das).
ENV FASTSPRING_API_USERNAME=build \
    FASTSPRING_API_PASSWORD=build \
    FASTSPRING_WEBHOOK_SECRET=build \
    SUPABASE_SERVICE_ROLE_KEY=build-placeholder-service-key \
    STRIPE_SECRET_KEY=build-placeholder \
    STRIPE_WEBHOOK_SECRET=build-placeholder

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

# --------------------------------------------------------------- worker stage
# Embedding-Worker: pollt die Job-Queue und schreibt die Vektoren. Braucht
# node_modules (tsx) und scripts/, also kein Standalone-Image, sondern die
# Build-Stufe direkt. Startet mit `npx tsx scripts/embedding-worker-cpu.ts`.
FROM build AS worker

ENV NODE_ENV=production

RUN chown -R node:node /app
USER node

CMD ["npx", "tsx", "scripts/embedding-worker-cpu.ts"]

# -------------------------------------------------------------- runtime stage
FROM node:22-bookworm-slim AS runtime

WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# Standalone bringt seine eigenen (getracten) node_modules mit.
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
