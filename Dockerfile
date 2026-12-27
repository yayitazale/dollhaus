# The web is built once and works on any processor (PC, NAS, Raspberry Pi)
FROM --platform=$BUILDPLATFORM node:24-alpine AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json vite.config.ts index.html ./
COPY server server
COPY scripts scripts
COPY src src
# The web has no data and is the same for every house: the server gives each person only theirs
RUN npx vite build --mode image && mkdir /data

FROM node:24-alpine
ENV NODE_ENV=production PORT=8080 WEB=/app/dist DATA=/data HOUSES=/app/houses LIBRARY=/app/library LOCALES=/app/locales
# The server starts as root and switches to the user `node` straight away: see dropRoot in server.mjs
ENV DROP_ROOT=1
# "Use Tailscale" in Unraid keeps the identity of the machine here, in .tailscale_state
ENV DATA_DIR=/data
WORKDIR /app
# The number of the version is in package.json
COPY LICENSE THIRD-PARTY-NOTICES.md package.json ./
COPY houses houses
COPY library library
COPY locales locales
COPY server server
COPY --from=web /app/dist dist
COPY --from=web --chown=node:node /data /data
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s CMD wget -qO /dev/null http://127.0.0.1:8080/health || exit 1
CMD ["node", "server/server.mjs"]
