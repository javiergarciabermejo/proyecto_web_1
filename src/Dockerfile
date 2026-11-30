# Imagen de StudyRoom (Node.js LTS)
FROM node:22-slim

ENV NODE_ENV=production \
    TZ=Europe/Madrid \
    PORT=3000 \
    DB_FILE=/app/data/studyroom.sqlite

WORKDIR /app

# Primero solo package*.json: si no cambian las dependencias, Docker reutiliza esta capa
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY . .

# la BD y los logs se guardan en volúmenes para no perderlos al recrear el contenedor
RUN mkdir -p /app/data /app/logs && chown -R node:node /app
USER node
VOLUME ["/app/data", "/app/logs"]

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://localhost:3000/api/auth/me').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "bin/www"]
