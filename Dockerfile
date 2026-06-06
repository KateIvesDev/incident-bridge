FROM node:20-alpine AS builder

WORKDIR /usr/src/app

COPY package*.json ./
RUN npm install

COPY . .
RUN npm run build

FROM node:20-alpine

WORKDIR /usr/src/app

COPY package*.json ./
# Only install production dependencies
RUN npm install --only=production

# Copy compiled JS files from builder
COPY --from=builder /usr/src/app/dist ./dist
# Copy public directory for static files (dashboard)
COPY --from=builder /usr/src/app/public ./public

# Set Node environment
ENV NODE_ENV=production
ENV PORT=8080

EXPOSE 8080

CMD ["npm", "start"]
