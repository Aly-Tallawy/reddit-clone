# Recipe for the API server image.
# Node 22 on Alpine Linux: a small, official base image.
FROM node:22-alpine

# Run in production mode (Express skips some debug work).
ENV NODE_ENV=production

# All app files live here inside the container.
WORKDIR /app

# 1. Copy only the package files first. Docker caches this layer,
#    so "npm ci" re-runs only when the dependencies change.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# 2. Then copy the code itself.
COPY src ./src

# 3. Chat media is saved in /app/uploads. Create it and hand the whole
#    folder to the built-in "node" user, so we do not run as root.
RUN mkdir -p uploads/chat && chown -R node:node /app
USER node

# The server listens on PORT (the host sets it; 5000 when run locally).
EXPOSE 5000

CMD ["node", "src/server.js"]