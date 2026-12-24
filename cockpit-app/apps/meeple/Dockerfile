FROM nginx:1.30-alpine

# Copy built files for the meeple app
COPY dist/apps/meeple /usr/share/nginx/html

# Copy custom nginx config that will handle the meeple app
COPY apps/meeple/nginx/meeple.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
