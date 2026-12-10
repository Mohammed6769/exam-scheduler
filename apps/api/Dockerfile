FROM node:22-alpine
WORKDIR /app
COPY package.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
RUN npm install -w apps/api --include-workspace-root
COPY apps/api apps/api
RUN npm run build -w apps/api
ENV PORT=3000
EXPOSE 3000
CMD ["node", "apps/api/dist/index.js"]
