FROM docker.io/oven/bun:1.3-alpine AS build
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile

COPY . .
RUN bun run build

FROM docker.io/oven/bun:1.3-alpine AS runtime
WORKDIR /app

COPY --from=build /app/package.json ./package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/drizzle ./drizzle

VOLUME /var/lib/bot
ENV DB_FILENAME=/var/lib/bot/messages.db
ENTRYPOINT ["bun", "run", "-b", "dist/index.js"]
