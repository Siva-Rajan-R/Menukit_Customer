#!/bin/sh
set -e

cat <<EOF > /usr/share/nginx/html/config.js
window.APP_CONFIG = {
  API_URL: "${VITE_API_URL:-${API_URL:-}}",
  STORE_APP_URL: "${VITE_STORE_APP_URL:-${STORE_APP_URL:-}}",
  GOOGLE_ADSENSE_CLIENT_ID: "${VITE_GOOGLE_ADSENSE_CLIENT_ID:-${GOOGLE_ADSENSE_CLIENT_ID:-ca-pub-3222424909905554}}"
};
EOF

exec "$@"
