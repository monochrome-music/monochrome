# Node Alpine -- multi-arch (amd64 + arm64)
FROM oven/bun:1.3.11-alpine AS builder

WORKDIR /app

# Accept public build arguments (secrets belong at runtime, never in image layers)
ARG AUTH_ENABLED
ARG AUTH_URL
ARG APPWRITE_ENDPOINT
ARG APPWRITE_PROJECT_ID
ARG POCKETBASE_URL
ARG SESSION_MAX_AGE

# Copy package files first for caching
COPY package.json bun.lock ./

# Install dependencies (Node)
RUN bun install --frozen-lockfile

# Copy the rest of the project
COPY . .

# Build the project, and write the headers that match its inline scripts
RUN NGINX_HEADERS_FILE=/app/security-headers.conf bun run build

# Serve with unprivileged nginx runtime
FROM nginx:1.28.3-alpine

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/security-headers.conf /etc/nginx/security-headers.conf

RUN sed -i 's|/run/nginx.pid|/tmp/nginx.pid|' /etc/nginx/nginx.conf \
    && chown -R nginx:nginx /var/cache/nginx /var/log/nginx

USER nginx

EXPOSE 4173

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:4173/health || exit 1

CMD ["nginx", "-g", "daemon off;"]
