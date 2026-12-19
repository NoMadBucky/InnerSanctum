FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY store.mjs spaces.mjs starter.mjs ./
COPY movies/server.mjs movies/catalog.mjs movies/passes.mjs movies/streams.mjs ./movies/
COPY movies/public/ ./movies/public/
USER node
CMD ["node", "--env-file=/run/gateway.env", "movies/server.mjs"]
