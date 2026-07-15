# ---------- Build stage ----------
FROM node:22-bookworm-slim AS builder
WORKDIR /app

# Install build tooling for native deps (argon2)
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ openssl \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci
COPY prisma ./prisma
RUN npx prisma generate
COPY . .
RUN npm run build

# ---------- Runtime stage ----------
FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN apt-get update && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma

# Seeding uses the compiled prisma/seed.js (no ts-node needed in production):
#   docker compose ... exec api npm run prisma:seed:prod

EXPOSE 4000
# Apply migrations, then start. Seeding is run separately (see docs).
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/src/main.js"]
