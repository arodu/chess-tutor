# syntax=docker/dockerfile:1

FROM node:26-slim AS assets
RUN apt-get update \
    && apt-get install -y --no-install-recommends git \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ARG VITE_BASE_PATH=/
ENV VITE_BASE_PATH=${VITE_BASE_PATH}
COPY package.json package-lock.json ./
RUN npm ci
COPY vite.config.js index.html ./
COPY resources ./resources
COPY .git ./.git
RUN npm run build

FROM node:26-slim AS runtime
ENV NODE_ENV=production
# Debian slim is already used by other homelab Node apps and includes Stockfish in apt.
RUN apt-get update \
    && apt-get install -y --no-install-recommends stockfish unzip \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY server ./server
COPY bin/catalog-import.js ./bin/catalog-import.js
COPY public ./public
COPY --from=assets /app/dist ./dist

RUN mkdir -p /var/lib/chess-tutor

ENV PORT=3000 \
    DB_DATABASE=/var/lib/chess-tutor/database.sqlite \
    STOCKFISH_PATH=/usr/games/stockfish

EXPOSE 3000
CMD ["node", "server/index.js"]
