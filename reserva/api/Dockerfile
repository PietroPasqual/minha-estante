FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev 2>/dev/null || npm install --omit=dev
COPY src ./src
COPY jobs.json ./
# O volume nasce com este dono; sem isto o usuário `node` não consegue gravar
RUN mkdir -p /dados/arquivos && chown -R node:node /dados
USER node
EXPOSE 8080
CMD ["node", "src/servidor.mjs"]
