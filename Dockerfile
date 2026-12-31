# syntax=docker/dockerfile:1
# The Utopia Citizenship Office: Express (Better Auth, the kit's DIDComm agent, the office's API) in front of Next.js.
FROM node:22-bookworm-slim AS build
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npx next build && npm prune --omit=dev

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080 NEXT_TELEMETRY_DISABLED=1
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/package.json /app/next.config.ts /app/server.ts /app/tsconfig.json ./
COPY --from=build /app/lib ./lib
COPY --from=build /app/public ./public
COPY --from=build /app/vocab ./vocab
USER node
EXPOSE 8080
CMD ["node_modules/.bin/tsx", "server.ts"]
