FROM oven/bun:1 AS base
WORKDIR /app

FROM base AS install
COPY package.json bun.lock* ./
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
RUN bun install --frozen-lockfile --production

FROM base AS build
COPY --from=install /app/node_modules ./node_modules
COPY --from=install /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=install /app/packages/shared/node_modules ./packages/shared/node_modules 2>/dev/null || true
COPY apps/api/ apps/api/
COPY packages/shared/ packages/shared/
RUN cd apps/api && bun build src/index.ts --outdir dist --target bun

FROM base AS runtime
COPY --from=build /app/apps/api/dist ./dist

EXPOSE 3001
CMD ["bun", "dist/index.js"]
