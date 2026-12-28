FROM node:22-alpine AS builder
WORKDIR /app

RUN corepack enable

COPY package.json pnpm-workspace.yaml ./
RUN pnpm install

COPY . .
ARG VITE_API_BASE_URL=
ARG VITE_APP_COMMIT=
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_APP_COMMIT=$VITE_APP_COMMIT
RUN pnpm build

FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 5173
CMD ["nginx", "-g", "daemon off;"]
