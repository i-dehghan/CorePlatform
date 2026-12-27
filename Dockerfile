FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json ./
COPY packages ./packages
COPY services ./services
COPY scripts ./scripts
COPY apps/admin-portal ./apps/admin-portal
COPY docs/openapi ./docs/openapi
RUN npm run build && npm run build:portal && npm prune --omit=dev --ignore-scripts --no-audit --no-fund
FROM node:24-bookworm-slim
WORKDIR /app
ENV HOST=0.0.0.0 PORT=8090 NODE_ENV=development
COPY --from=build --chown=node:node /app/package*.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/apps/admin-portal/dist ./apps/admin-portal/dist
COPY --from=build --chown=node:node /app/docs/openapi ./docs/openapi
RUN mkdir -p /app/.data && chown node:node /app/.data
USER node
EXPOSE 8090
HEALTHCHECK --interval=30s --timeout=5s --start-period=25s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","dist/scripts/start.js"]
