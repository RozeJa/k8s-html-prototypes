# One image: the API, the built frontend and the prototypes. See deploy/RUNBOOK.md.
ARG NODE_IMAGE=node:24-alpine

FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY frontend/package.json frontend/
COPY backend/package.json backend/prisma.config.ts backend/
# The backend postinstall generates the Prisma client from the schema alone; the migrations come
# later, so a new one does not invalidate this layer.
COPY backend/prisma/schema.prisma backend/prisma/
RUN --mount=type=cache,target=/root/.npm npm ci
COPY frontend frontend
COPY backend backend
RUN npm run build -w frontend && npm run build -w backend

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY frontend/package.json frontend/
COPY backend/package.json backend/
# The client is already compiled into dist, the backend postinstall would only generate it again.
# The Prisma CLI for `migrate deploy` comes in as the optional peer of @prisma/client, pinned by the
# lockfile; the test fails the build if it ever stops. The rebuild fetches its schema engine.
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --ignore-scripts --workspace backend \
  && npm rebuild @prisma/engines \
  && test -f node_modules/prisma/build/index.js

FROM ${NODE_IMAGE}
# tini forwards SIGTERM, node as PID 1 would ignore it and the pod would wait for SIGKILL.
# The package managers are not needed at runtime and only widen what an attacker could run.
RUN apk add --no-cache tini \
  && rm -rf /usr/local/lib/node_modules /opt/yarn-* \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg
ENV NODE_ENV=production \
  PORT=3000 \
  FRONTEND_DIST_DIR=/app/frontend/dist \
  TMP_DIR=/tmp \
  NO_COLOR=1 \
  CHECKPOINT_DISABLE=1 \
  PRISMA_HIDE_UPDATE_MESSAGE=1
WORKDIR /app
COPY --from=deps /app ./
COPY backend/prisma.config.ts backend/
COPY backend/prisma backend/prisma
COPY --from=build /app/backend/dist backend/dist
COPY --from=build /app/frontend/dist frontend/dist
# Numeric, so Kubernetes can check runAsNonRoot; 1000 is the user `node` of the base image.
USER 1000:1000
EXPOSE 3000
ENTRYPOINT ["/sbin/tini", "--"]
WORKDIR /app/backend
CMD ["sh", "-c", "node ../node_modules/prisma/build/index.js migrate deploy && exec node dist/main"]
