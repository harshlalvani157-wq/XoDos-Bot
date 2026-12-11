FROM node:20-slim

ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    NODE_ENV=production \
    PORT=7860

RUN corepack enable

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY tsconfig.json drizzle.config.ts ./
COPY src ./src
COPY data ./data
COPY drizzle ./drizzle

RUN pnpm run build && chown -R 1000:1000 /app

USER 1000

EXPOSE 7860

CMD ["node", "dist/index.js"]
