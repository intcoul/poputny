#!/bin/sh
set -eu

cd "$(dirname "$0")"
if [ -x work/offline-bin/node ] && [ -x work/offline-bin/npm ]; then
  export PATH="$PWD/work/offline-bin:$PATH"
fi

if ! command -v npm >/dev/null 2>&1; then
  echo 'Для запуска нужен Node.js с npm. Установите его до поездки.' >&2
  exit 1
fi

export npm_config_offline=true
export npm_config_update_notifier=false
exec npm run serve
