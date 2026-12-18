FROM node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8

RUN mkdir /data /identity && chown node:node /data /identity
USER node
WORKDIR /home/node
RUN npm install --no-save --omit=dev --no-audit --no-fund --ignore-scripts \
    @atproto/pds@0.7.2 @atproto/lex-schema@0.4.2 @atproto/lex-space@0.1.3 \
    better-sqlite3@12.11.1
RUN npm rebuild better-sqlite3
COPY pds.mjs reader.mjs ./
CMD ["node", "pds.mjs"]
