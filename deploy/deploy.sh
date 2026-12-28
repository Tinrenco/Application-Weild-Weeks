#!/usr/bin/env bash
# Deploys the latest code on the ViaRézo VM. Run it from anywhere in the repo:
#   bash deploy/deploy.sh
# 1. fetches the latest code from Git
# 2. rebuilds and restarts the API + database (migrations run automatically)
# 3. builds the web version of the app and publishes it in /var/www/weildweeks
# Prerequisites: Docker, ./.env filled in, nginx configured (see deploy/nginx-weildweeks.conf).
set -euo pipefail

SITE_URL="https://weildweeks.cs-campus.fr"
WEB_ROOT="/var/www/weildweeks"

cd "$(dirname "$0")/.."

echo "==> Fetching the latest code"
git pull --ff-only

echo "==> API + database"
docker compose -f docker-compose.prod.yml up -d --build

echo "==> Building the website (web version of the app)"
# Built in a throwaway Node container, so Node does not need to be installed on the VM.
# --user: the files belong to you, not root. HOME: npm needs a writable folder.
docker run --rm \
  --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e EXPO_PUBLIC_API_URL="$SITE_URL/api" \
  -v "$PWD/app:/app" -w /app \
  node:24-slim \
  sh -c "npm ci && npx expo export --platform web --output-dir dist/web"

echo "==> Publishing in $WEB_ROOT"
sudo mkdir -p "$WEB_ROOT"
sudo rm -rf "${WEB_ROOT:?}"/*
sudo cp -r app/dist/web/. "$WEB_ROOT"/

echo "==> Checking"
curl -fsS http://127.0.0.1:3000/api/health && echo
echo "Done: $SITE_URL"
