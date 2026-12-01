FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends clamav clamav-freshclam ca-certificates && rm -rf /var/lib/apt/lists/* && chown -R node:node /var/lib/clamav /var/log/clamav
WORKDIR /app
COPY builds.mjs zip-validation.mjs zip-structure.mjs worker-adapters.mjs multipart.mjs ./
COPY scanner/ ./scanner/
USER node
ENV FG_BIND_HOST=0.0.0.0 PORT=8790
EXPOSE 8790
CMD ["sh","-c","freshclam --stdout --user=node || true; node scanner/server.mjs"]
