FROM node:22.14.0-alpine3.21
WORKDIR /app
COPY --chown=node:node package.json emulator.js ./
USER node
CMD ["node", "emulator.js"]
