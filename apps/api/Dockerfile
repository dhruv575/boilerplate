FROM oven/bun:1 AS base
WORKDIR /app

FROM base AS install
COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile --production

FROM base AS build
COPY --from=install /app/node_modules ./node_modules
COPY . .
RUN bun build src/index.ts --outdir dist --target bun

FROM base AS runtime
COPY --from=build /app/dist ./dist
COPY --from=install /app/node_modules ./node_modules

EXPOSE 3001
CMD ["bun", "dist/index.js"]
