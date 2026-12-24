# Multi-stage build producing a Next.js standalone server.
# Kept lean deliberately — the target is an old server.

FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:20-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Next imports the DB/session modules while collecting dynamic page metadata.
# These values exist only in this build stage; Compose replaces them at runtime
# with the deployment's real DATABASE_URL and SESSION_SECRET.
ENV DATABASE_URL=postgres://atlas:build-only@127.0.0.1:5432/atlas
ENV SESSION_SECRET=build-only-secret-not-for-production
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 nextjs

# `output: 'standalone'` emits a self-contained server plus only the
# node_modules it actually uses.
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Migrations run on container start, so the schema is always current.
COPY --from=builder --chown=nextjs:nodejs /app/src/db/migrations ./drizzle
COPY --from=builder --chown=nextjs:nodejs /app/scripts ./scripts
COPY --from=builder /app/node_modules/drizzle-orm ./node_modules/drizzle-orm
COPY --from=builder /app/node_modules/postgres ./node_modules/postgres
# Used only by the operator-only in-container first-account/reset command.
COPY --from=builder /app/node_modules/bcryptjs ./node_modules/bcryptjs

USER nextjs
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

CMD ["node", "scripts/container-start.mjs"]
