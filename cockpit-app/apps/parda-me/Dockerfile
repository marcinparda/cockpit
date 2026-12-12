FROM nginx:1.30-alpine

# The prerendered site (React Router writes the server bundle it renders with next to it; only the
# client output is served)
COPY dist/apps/parda-me/client /usr/share/nginx/html

COPY apps/parda-me/nginx/parda-me.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
