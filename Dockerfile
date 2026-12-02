# syntax=docker/dockerfile:1

FROM node:22-alpine AS builder
WORKDIR /app

# Prisma requires OpenSSL on Alpine Linux
RUN apk add --no-cache openssl

# Copy root and workspace manifests so npm ci resolves the lockfile cleanly
COPY package.json package-lock.json ./
COPY packages/shared-types/package.json ./packages/shared-types/
COPY packages/database/package.json ./packages/database/
COPY apps/api/package.json ./apps/api/
COPY apps/customer-web/package.json ./apps/customer-web/
COPY apps/owner-web/package.json ./apps/owner-web/
COPY apps/admin-web/package.json ./apps/admin-web/
COPY apps/staff-mobile/package.json ./apps/staff-mobile/

# Install dependencies for API, database, and shared-types
RUN npm ci \
  --workspace=@tavolo/api \
  --workspace=@tavolo/database \
  --workspace=@tavolo/shared-types \
  --include-workspace-root \
  --ignore-scripts

# Copy source code for shared packages and API
COPY packages/shared-types ./packages/shared-types
COPY packages/database ./packages/database
COPY apps/api ./apps/api

# Generate Prisma Client and compile TypeScript workspaces
RUN npx prisma generate --schema=packages/database/prisma/schema.prisma
RUN npm --workspace=@tavolo/shared-types run build
RUN npm --workspace=@tavolo/database run build
RUN npm --workspace=@tavolo/api run build

# Prune devDependencies before creating the runtime image
RUN npm prune --omit=dev --workspace=@tavolo/api --workspace=@tavolo/database --workspace=@tavolo/shared-types --include-workspace-root || true

FROM node:22-alpine AS runner
WORKDIR /app

RUN apk add --no-cache openssl

ENV NODE_ENV=production
ENV PORT=8080

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared-types/package.json ./packages/shared-types/package.json
COPY --from=builder /app/packages/shared-types/dist ./packages/shared-types/dist
COPY --from=builder /app/packages/database/package.json ./packages/database/package.json
COPY --from=builder /app/packages/database/dist ./packages/database/dist
COPY --from=builder /app/packages/database/prisma ./packages/database/prisma
COPY --from=builder /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder /app/apps/api/dist ./apps/api/dist

EXPOSE 8080

CMD ["node", "apps/api/dist/main.js"]
