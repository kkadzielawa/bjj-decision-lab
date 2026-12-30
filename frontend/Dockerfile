FROM node:22.18.0-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
EXPOSE 5173
CMD ["npm","run","dev"]
