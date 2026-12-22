# The Utopia Citizenship Office: Express (Better Auth, the kit's DIDComm agent, the office's API) in front of Next.js.
#
#   docker build --build-context kit=../utopia-didcomm-kit -t utopia-citizenship .
#
# @utopia/didcomm-kit is the sibling repo ../utopia-didcomm-kit, given to the build as a context of its own.
FROM node:22-bookworm-slim AS kit-build
WORKDIR /utopia-didcomm-kit
COPY --from=kit package.json package-lock.json tsconfig.json tsconfig.build.json ./
COPY --from=kit src ./src
COPY --from=kit bin ./bin
RUN npm ci --ignore-scripts && npm run build && npm prune --omit=dev --ignore-scripts

FROM node:22-bookworm-slim AS build
COPY --from=kit-build /utopia-didcomm-kit /utopia-didcomm-kit
WORKDIR /app
COPY package.json package-lock.json ./
# Without the scripts: npm would build the kit again, and its build tools are gone
RUN npm ci --ignore-scripts
COPY . .
RUN npx next build && npm prune --omit=dev --ignore-scripts

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080 NEXT_TELEMETRY_DISABLED=1
COPY --from=kit-build /utopia-didcomm-kit /utopia-didcomm-kit
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/package.json /app/next.config.ts /app/server.ts /app/tsconfig.json ./
COPY --from=build /app/lib ./lib
COPY --from=build /app/public ./public
COPY --from=build /app/vocab ./vocab
USER node
EXPOSE 8080
CMD ["node_modules/.bin/tsx", "server.ts"]
