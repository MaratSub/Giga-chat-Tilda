
FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production

COPY index.js server.js ./

EXPOSE 3000

CMD ["node", "index.js"]
