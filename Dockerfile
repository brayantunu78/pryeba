FROM node:20-slim
WORKDIR /app

COPY package.json package-lock.json* ./
RUN apt-get update && apt-get install -y python3 build-essential && rm -rf /var/lib/apt/lists/*
RUN npm install --production

COPY . .

ENV NODE_ENV=production
CMD ["node", "src/index.js"]
