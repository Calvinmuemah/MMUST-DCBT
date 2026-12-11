#!/usr/bin/env bash
set -euo pipefail

# Bootstrap Let's Encrypt SSL certificates for MOST DCBT Research Portal
# Usage: ./nginx/init-letsencrypt.sh mustdisability.com admin@mustdisability.com

DOMAIN="${1:-${APP_DOMAIN:-mustdisability.com}}"
EMAIL="${2:-}"

if [ -z "$EMAIL" ]; then
  echo "Usage: $0 <domain> <admin-email>"
  exit 1
fi

echo "Requesting Let's Encrypt certificate for ${DOMAIN}..."

mkdir -p ./certbot/conf ./certbot/www

# Temporary HTTP-only nginx server for ACME HTTP-01 challenge
docker run --rm -d --name most_dcbt_acme_nginx \
  -p 80:80 \
  -v "$(pwd)/certbot/www:/var/www/certbot" \
  nginx:1.27-alpine \
  sh -c 'printf "server { listen 80; location /.well-known/acme-challenge/ { root /var/www/certbot; } location / { return 200 ok; } }" > /etc/nginx/conf.d/default.conf && nginx -g "daemon off;"'

trap 'docker stop most_dcbt_acme_nginx >/dev/null 2>&1 || true' EXIT

docker run --rm \
  -v "$(pwd)/certbot/conf:/etc/letsencrypt" \
  -v "$(pwd)/certbot/www:/var/www/certbot" \
  certbot/certbot certonly --webroot \
  -w /var/www/certbot \
  -d "${DOMAIN}" \
  --email "${EMAIL}" \
  --agree-tos \
  --no-eff-email

echo "SSL certificates generated under ./certbot/conf/live/${DOMAIN}/"
