FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json ./
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN npm install --omit=dev && npx playwright install --with-deps chromium && chmod -R a+rX /ms-playwright
COPY --chown=node:node src/ ./src/
COPY --chown=node:node config/ ./config/
RUN mkdir -p /app/data && chown node:node /app/data
USER node
ENV DATA_DIR=/app/data
ENV LINKEDIN_HEADLESS=true
CMD ["node","--experimental-strip-types","src/index.ts"]
