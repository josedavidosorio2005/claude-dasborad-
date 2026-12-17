#
# Imagen de produccion para el backend de InConexion Platform.
#
# IMPORTANTE: el contexto de build debe ser la RAIZ del repo (no server/),
# porque la imagen necesita tanto server/ como public/. Construir con:
#
#   docker build -f server/Dockerfile -t inconexion .
#
# docker-compose.yml ya lo hace asi.

# ── Etapa 1: dependencias ───────────────────────────────────
# node:24 (imagen completa) trae las herramientas para compilar better-sqlite3.
# Revision D12 (17/12/2026): su binario nativo se COMPILA aqui desde el codigo del
# paquete de npm (con huella en package-lock.json). Antes, prebuild-install bajaba
# uno ya hecho de GitHub sin comprobar su huella. Las cabeceras de Node salen de la
# misma imagen (nodedir), asi que la compilacion no descarga nada.
# Fase 192: Node 24 LTS (Node 22 deja de tener soporte el 30/04/2027; el
# AWS SDK v3 pide >=22, ver AWS_DEPLOY_REPORT.md).
# Imagen bajada del espejo publico de Amazon (public.ecr.aws), no de Docker
# Hub directo: mismo contenido oficial, pero sin el limite de descargas
# anonimas de Docker Hub que empezo a dar 429 desde los runners de GitHub
# (9-oct-2026).
# Fase 139 (los 429 llegaron tambien a ECR Public, que limita las descargas
# anonimas por IP y los runners comparten IP): el registro de la imagen
# base es un ARG. Por defecto sigue siendo ECR Public (nada cambia si no
# se pasa nada); ci.yml/deploy.yml pasan docker.io/library SOLO cuando
# iniciaron sesion en Docker Hub con DOCKERHUB_USERNAME/DOCKERHUB_TOKEN
# (limite por cuenta, no por IP compartida). Misma imagen oficial de node.
# Revision D5 (14/12/2026): las 2 imagenes base van fijadas a version y digest
# (el mismo en los 3 registros: el digest es el contenido). Ya no cambian en
# silencio entre builds: actualizar es cambiar version y digest A PROPOSITO
# (docker buildx imagetools inspect node:<version>-bookworm[-slim]), y CI lo
# prueba. ci.yml y deploy.yml leen estas 2 lineas FROM para bajar las bases.
# Por defecto, mirror.gcr.io: ECR Public no entregaba node:24.24.0-bookworm el
# 14/12 (CI y deploy prueban los 3 registros y usan el primero que responde).
ARG NODE_REGISTRY=mirror.gcr.io/library
FROM ${NODE_REGISTRY}/node:24.24.0-bookworm@sha256:2eff7bfe375e165896a9398f15ec98647a1882909c9fb31fca16dd3e1dfe3624 AS deps
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
ENV npm_config_build_from_source=true npm_config_nodedir=/usr/local JOBS=max
# config.gypi solo existe si compilo (un binario bajado no lo trae): sin el, el build falla.
RUN npm ci --omit=dev && npm cache clean --force \
  && test -f node_modules/better-sqlite3/build/config.gypi \
  && node -e "new (require('better-sqlite3'))(':memory:').prepare('select 1').get()" \
  && mv node_modules/better-sqlite3/build/Release/better_sqlite3.node /tmp/ \
  && rm -rf node_modules/better-sqlite3/build node_modules/better-sqlite3/deps \
  && mkdir -p node_modules/better-sqlite3/build/Release \
  && mv /tmp/better_sqlite3.node node_modules/better-sqlite3/build/Release/

# ── Etapa 2: runtime ────────────────────────────────────────
FROM ${NODE_REGISTRY}/node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS runtime
ENV NODE_ENV=production
# Revision D16 (14/12/2026): la imagen final no trae npm, npx, corepack ni yarn
# (la app arranca con `node`, y los workflows corren `node scripts/...`), ni
# curl (el HEALTHCHECK usa node). Menos herramientas para una intrusion.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx \
      /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*

WORKDIR /app
# node_modules ya compilado contra el mismo ABI de Node 24
COPY --from=deps /app/server/node_modules ./server/node_modules
COPY server/ ./server/
COPY public/ ./public/

# Revision D16 (14/12/2026): el codigo queda de root (el usuario `node` solo lo
# lee); `node` solo es dueno de la carpeta de datos, donde se monta el volumen.
# La app escribe unicamente ahi (base, WAL y respaldos) y en /tmp.
RUN mkdir -p /app/server/data && chown node:node /app/server/data
USER node

WORKDIR /app/server
EXPOSE 3000

# Revision D16: sin curl. 127.0.0.1 (no localhost, que puede ir a ::1).
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health',{signal:AbortSignal.timeout(2500)}).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]

# bootstrap.js hidrata los secretos desde AWS SSM (si SSM_PARAM_PREFIX esta
# definido) y luego arranca server.js. Sin SSM_PARAM_PREFIX se comporta igual.
CMD ["node", "bootstrap.js"]
