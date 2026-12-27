ARG N8N_IMAGE
FROM alpine:3.23 AS sqlite-src
RUN apk add --no-cache sqlite

FROM ${N8N_IMAGE}
USER root
COPY --from=sqlite-src /usr/lib/libsqlite3.so* /usr/lib/
COPY --from=sqlite-src /usr/bin/sqlite3 /usr/bin/sqlite3
USER node
