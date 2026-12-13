FROM node:20-alpine AS base
WORKDIR /app

# Install sharp/prisma native deps on Alpine
RUN apk add --no-cache openssl libc6-compat

COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci --omit=dev && npx prisma generate

COPY . .
RUN mkdir -p uploads/products uploads/categories uploads/subcategories uploads/brands uploads/users

ENV NODE_ENV=production
ENV PORT=8000
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://localhost:8000/health || exit 1

CMD ["sh", "-c", "npx prisma db push && node server.js"]
