FROM node:26.14.0-alpine3.23
# The publisher uses Node's standard library; package managers are unnecessary runtime dependencies.
# Require Alpine's patched libc even when the Node base image still carries r23.
RUN apk add --upgrade --no-cache flock 'musl>=1.2.5-r24' 'musl-utils>=1.2.5-r24' \
    'busybox>=1.37.0-r31' 'busybox-binsh>=1.37.0-r31' 'ssl_client>=1.37.0-r31' \
    'libcrypto3>=3.5.10-r0' 'libssl3>=3.5.10-r0' \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /opt/yarn-* \
    && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
        /usr/local/bin/yarn /usr/local/bin/yarnpkg /usr/local/bin/pnpm /usr/local/bin/pnpx \
    && node --version
WORKDIR /opt/demo-publisher
COPY --chown=node:node server.mjs ./server.mjs
RUN mkdir /data && chown node:node /data
USER node
ENV DEMO_PUBLISHER_DATA_DIR=/data DEMO_PUBLISHER_PORT=8081 DEMO_PUBLISHER_HOST=0.0.0.0
EXPOSE 8081
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 CMD node -e 'const http=require("node:http");const req=http.get({host:"127.0.0.1",port:process.env.DEMO_PUBLISHER_PORT, path:"/health",headers:{Host:process.env.DEMO_PUBLISHER_ADMIN_HOST}},r=>{r.resume();process.exitCode=r.statusCode===200?0:1});req.setTimeout(2000,()=>req.destroy());req.on("error",()=>{process.exitCode=1})'
CMD ["node", "server.mjs"]
