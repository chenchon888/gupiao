#!/bin/bash
set -Eeuo pipefail

COZE_WORKSPACE_PATH="${COZE_WORKSPACE_PATH:-$(pwd)}"
PORT="${PORT:-3000}"
DEPLOY_RUN_PORT="${DEPLOY_RUN_PORT:-${PORT}}"

cd "${COZE_WORKSPACE_PATH}"
echo "Starting HTTP service on 0.0.0.0:${DEPLOY_RUN_PORT}..."
NODE_ENV="${NODE_ENV:-production}" PORT="${DEPLOY_RUN_PORT}" HOSTNAME="${HOSTNAME:-0.0.0.0}" node dist/server.js
