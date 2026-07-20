#!/usr/bin/env bash
# index.html と server/valtown/main.ts を val.town(msalpha/natsuyasumi) に反映する。
#
# 使い方（トークンは履歴に残さないよう、先頭に半角スペースを入れて実行推奨）:
#    VT_TOKEN=vtwn_xxx ./server/valtown/deploy.sh
#
# VT_TOKEN は val.town の「Vals: Write / Blob: Write」権限つきトークン。
# トークンはこのリポジトリには保存しないこと。
set -euo pipefail

DIR="$(cd "$(dirname "$0")/../.." && pwd)"
: "${VT_TOKEN:?環境変数 VT_TOKEN に val.town の書き込みトークンを設定してください}"

VAL_ID="12a3797f-8666-4b91-8c8c-0a1db0776fc7"
BLOB_HTML_KEY="natsuyasumi%2Findex.html"   # = natsuyasumi/index.html
AUTH="Authorization: Bearer ${VT_TOKEN}"
ENDPOINT="https://msalpha--53bad8be841f11f19cce1607ee4eb77e.web.val.run"

echo "1/2 main.ts を反映..."
PAYLOAD=$(python3 -c "import json,sys; print(json.dumps({'content':open('${DIR}/server/valtown/main.ts',encoding='utf-8').read(),'type':'http'}))")
curl -fsS -X PUT -H "${AUTH}" -H "Content-Type: application/json" \
  --data "${PAYLOAD}" \
  "https://api.val.town/v2/vals/${VAL_ID}/files?path=main.ts" >/dev/null
echo "   done"

echo "2/2 index.html を blob に反映..."
curl -fsS -X POST -H "${AUTH}" -H "Content-Type: text/html; charset=utf-8" \
  --data-binary @"${DIR}/index.html" \
  "https://api.val.town/v1/blob/${BLOB_HTML_KEY}" >/dev/null
echo "   done"

echo "反映完了: ${ENDPOINT}"
