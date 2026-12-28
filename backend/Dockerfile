FROM node:22-bookworm-slim
WORKDIR /app/backend
COPY backend/package.json ./
RUN npm install --omit=dev --ignore-scripts --no-audit --no-fund
COPY backend/server.mjs backend/frontend.mjs backend/client.js backend/schema.sql backend/migrate.mjs ./
COPY index.html /app/index.html
USER node
EXPOSE 3000
CMD ["node", "server.mjs"]
