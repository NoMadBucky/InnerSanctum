FROM node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8
RUN install -d -m 700 -o node -g node /data
COPY server.mjs /app/server.mjs
USER node
CMD ["node", "/app/server.mjs"]
