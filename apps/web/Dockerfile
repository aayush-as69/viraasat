# syntax=docker/dockerfile:1
# Viraasat web client (Next.js). Build with apps/web as the context:
#   docker build -t viraasat-web --build-arg VIRAASAT_API_URL=http://api:8000 apps/web
# VIRAASAT_API_URL is where the server proxies /v1/*; Next.js fixes rewrites at build time, so pass it as a build argument.

FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-bookworm-slim AS build
WORKDIR /app
ARG VIRAASAT_API_URL=http://api:8000
ENV VIRAASAT_API_URL=${VIRAASAT_API_URL} \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
WORKDIR /app
ARG VIRAASAT_API_URL=http://api:8000
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    VIRAASAT_API_URL=${VIRAASAT_API_URL}
COPY --from=build --chown=node:node /app/package.json /app/next.config.mjs ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/.next ./.next
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node_modules/.bin/next", "start", "-p", "3000"]
