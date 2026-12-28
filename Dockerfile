# TinyCodeCamp editor: builds the fork, then serves it as static files on port 80.
FROM node:26-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /src
# The lock file pins the TurboWarp packages to exact commits by ssh address; fetch them over https.
RUN git config --global url."https://github.com/".insteadOf "ssh://git@github.com/"
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ARG ACADEMY_HOSTS=https://tinycodecamp.com
ARG ACADEMY_REPOSITORY=https://github.com/SabyOrgs/tinyeditor-export
ARG ACADEMY_COMMIT=
# Coolify passes SOURCE_COMMIT.
ARG SOURCE_COMMIT=
RUN CI=1 NODE_ENV=production ACADEMY_COMMIT="${ACADEMY_COMMIT:-${SOURCE_COMMIT:-unknown}}" npx webpack --bail

FROM nginx:1.29-alpine
# Which site may show the editor inside a page. Only the editor's own address by default.
ENV ACADEMY_HOST="'self'"
COPY deploy/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /src/build /usr/share/nginx/html
COPY LICENSE TRADEMARK ASSETS.md /usr/share/nginx/html/
EXPOSE 80
