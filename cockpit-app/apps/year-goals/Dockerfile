FROM nginx:1.30-alpine

# Copy built files for the year-goals app
COPY dist/apps/year-goals /usr/share/nginx/html

# Copy custom nginx config that will handle the year-goals app
COPY apps/year-goals/nginx/year-goals.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
