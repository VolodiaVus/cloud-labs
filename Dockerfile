FROM node:22.14.0-alpine3.21
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --chown=node:node src ./src
ENV NODE_EXTRA_CA_CERTS=/app/src/rds-global-bundle.pem
USER node
EXPOSE 3000
CMD ["node", "src/index.js"]
