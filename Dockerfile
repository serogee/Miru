# Multi-stage Cloud Run container for Miru's Fastify API server.
# Pairs with Vercel serving client/dist/ (proxying /api/v1/* and /media/* here).

FROM node:24-slim AS builder
WORKDIR /app

COPY package.json package-lock.json ./
COPY server/package.json server/package-lock.json ./server/
RUN npm ci && npm ci --prefix server

COPY shared ./shared
COPY server ./server
RUN npm run s:build

FROM node:24-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV MIRU_BACKEND_MODE=live
ENV PORT=8080

COPY package.json package-lock.json ./
COPY server/package.json server/package-lock.json ./server/
RUN npm ci --omit=dev && npm ci --prefix server --omit=dev

COPY --from=builder /app/server/dist ./server/dist
COPY server/config ./server/config
COPY server/media ./server/media
COPY supabase/migrations ./supabase/migrations

RUN mkdir -p /app/server/.data && chown -R node:node /app/server/.data

WORKDIR /app/server
USER node
EXPOSE 8080

CMD ["node", "dist/main.js"]
