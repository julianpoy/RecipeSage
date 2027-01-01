FROM node:26.15-alpine

WORKDIR /app

# prisma
RUN apk add --no-cache openssl

# mdbtools
RUN apk add --no-cache mdbtools mdbtools-utils

# pdftotext
RUN apk add --no-cache poppler-utils

# pandoc (rtf/odt/docx text extraction)
RUN apk add --no-cache pandoc

# heif-convert (heic/heif decoding, which sharp's prebuilt libvips cannot do)
RUN apk add --no-cache libheif-tools

# dev watch script
RUN apk add --no-cache inotify-tools

RUN apk add --no-cache curl
COPY scripts/download-fonts.sh scripts/fonts.sha256 scripts/
RUN sh scripts/download-fonts.sh fonts

COPY pnpm-workspace.yaml pnpm-workspace.yaml
COPY pnpm-lock.yaml pnpm-lock.yaml
COPY package.json package.json

ENV COREPACK_HOME=/usr/local/share/corepack
RUN npm install -g corepack@0.37.0 && corepack enable && corepack install
RUN --mount=type=cache,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile

COPY .prettierignore .prettierignore
COPY .prettierrc.json .prettierrc.json
COPY .nvmrc .nvmrc
COPY tsconfig.base.json tsconfig.base.json
COPY nx.json nx.json
COPY .nxignore .nxignore
COPY prisma.config.ts prisma.config.ts
COPY packages packages
COPY scripts scripts
COPY LICENSE.md LICENSE.md

# Prisma must be regenerated since schema is not present during install stage
RUN pnpm exec prisma generate

ENV HOME=/home/node
RUN mkdir -p node_modules/.cache packages/frontend/.angular packages/www/.astro
RUN chmod 777 . node_modules node_modules/.cache packages/frontend/.angular packages/www/.astro $HOME
RUN chmod -R a+rX scripts && find . -maxdepth 1 -type f -exec chmod a+r {} +

ARG VERSION
ENV VERSION=$VERSION
ENV NX_SKIP_NX_CACHE=true
ENV NX_NO_CLOUD=true
ENV FONTS_PATH=/app/fonts
ENV EXPRESS_VIEWS_PATH=/app/dist/apps/backend/views
ENV FRONTEND_I18N_PATH=/app/packages/frontend/src/assets/i18n
ENV JOB_QUEUE_WORKER_PATH=/app/dist/apps/queue-worker/worker.cjs

