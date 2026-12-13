FROM node:22-bookworm-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

RUN chown node:node /app

COPY --chown=node:node package.json package-lock.json ./

USER node

COPY --chown=node:node . .

RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npm ci

RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npx prisma generate

RUN npm run build

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD [ "npm","run","start:prod" ]

