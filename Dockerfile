FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV GG_STANDALONE=1 NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY next.config.ts tsconfig.json ./
COPY public ./public
COPY src ./src

ARG GG_BACKEND_URL=http://host.docker.internal:3005
ARG GG_ADMIN_ORIGIN=http://localhost:3005
RUN npm run build

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=20003

COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --chown=node:node scripts/apply-runtime-origins.mjs ./apply-runtime-origins.mjs

USER node
EXPOSE 20003
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/health', {signal: AbortSignal.timeout(4000)}).then(res => process.exit(res.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "apply-runtime-origins.mjs", "--server"]
