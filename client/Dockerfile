# Recipe for the website image, in two stages.

# ---------- Stage 1: build the React app ----------
FROM node:22-alpine AS build
WORKDIR /app

# The API address is baked into the JavaScript at build time,
# so it must be given here (the host passes it as a build setting).
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---------- Stage 2: serve the built files with Nginx ----------
# Only the finished "dist" folder is copied; Node and node_modules
# stay behind in stage 1, so the final image is small.
FROM nginx:1.29-alpine

# Nginx fills ${PORT} in this template when the container starts.
# The host sets PORT; 80 is used when nobody sets it.
ENV PORT=80
COPY nginx.conf.template /etc/nginx/templates/default.conf.template

COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80