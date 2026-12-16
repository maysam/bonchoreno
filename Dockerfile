# Build the static site, then serve it with nginx. Used by Coolify.
FROM node:22-alpine AS build
WORKDIR /site
COPY . .
RUN node build/build.mjs

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /site/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
