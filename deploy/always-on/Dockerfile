FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html metadata.json tsconfig.json vite.config.ts ./
COPY scripts/compressed-assets.ts scripts/toss-bundle-config.ts scripts/menu-ocr-assets.ts ./scripts/
COPY public ./public
COPY src ./src
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=5232 \
    DATA_DIR=/var/lib/travel-salon/data UPLOADS_DIR=/var/lib/travel-salon/uploads
RUN mkdir -p /var/lib/travel-salon/data /var/lib/travel-salon/uploads \
    && chown -R node:node /var/lib/travel-salon
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/src ./src
COPY package.json server.ts ./
COPY server ./server
COPY scripts/start.mjs ./scripts/
USER node
EXPOSE 5232
HEALTHCHECK --interval=30s --timeout=5s --start-period=25s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:5232/api/v2/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"]
CMD ["node", "scripts/start.mjs"]
