/**
 * 夏休みやりたいことちょう — val.town バックエンド（ページ配信＋共有データ保存）
 *
 * 1つのHTTP valで完結:
 *   GET  /        → blob に置いた index.html を返す（アプリ本体）
 *   GET  /data    → 現在の共有データ { rev, items } を返す
 *   POST /data    → 受け取ったデータで丸ごと保存し {ok, rev} を返す
 *   GET  /health  → "ok"
 *
 * データは val.town の blob（オーナー msalpha のストレージ）に保存。
 *   blob key "natsuyasumi/index.html" … ページHTML
 *   blob key "natsuyasumi/data"       … JSON {rev, items}
 *
 * デプロイ: val 名 msalpha/natsuyasumi の main.ts をこの内容にし、HTTPトリガーで公開。
 * 公開URL: https://msalpha--natsuyasumi.web.val.run
 */
import { blob } from "https://esm.town/v/std/blob";

const HTML_KEY = "natsuyasumi/index.html";
const DATA_KEY = "natsuyasumi/data";

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

async function readDoc(): Promise<{ rev: number; items: any[] }> {
  try {
    const d = await blob.getJSON(DATA_KEY);
    if (d && Array.isArray(d.items)) return { rev: Number(d.rev || 0), items: d.items };
  } catch (_) { /* 未作成 */ }
  return { rev: 0, items: [] };
}

export default async function (req: Request): Promise<Response> {
  const url = new URL(req.url);

  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });

  if (url.pathname === "/data") {
    if (req.method === "GET") {
      const doc = await readDoc();
      return Response.json(doc, { headers: { ...CORS, "Cache-Control": "no-store" } });
    }
    if (req.method === "POST") {
      let incoming: any = {};
      try { incoming = await req.json(); } catch (_) { incoming = {}; }
      const cur = await readDoc();
      // ドキュメント単位の Last-Write-Wins。rev は必ず前進させる。
      const rev = Math.max(Number(incoming.rev || 0), (cur.rev || 0) + 1);
      const items = Array.isArray(incoming.items) ? incoming.items : cur.items;
      const doc = { rev, items };
      await blob.setJSON(DATA_KEY, doc);
      return Response.json({ ok: true, rev }, { headers: CORS });
    }
    return new Response("Method Not Allowed", { status: 405, headers: CORS });
  }

  if (url.pathname === "/health") return new Response("ok", { headers: CORS });

  // それ以外はアプリ本体（index.html）を返す
  try {
    const r = await blob.get(HTML_KEY);
    const html = await r.text();
    return new Response(html, {
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch (_) {
    return new Response(
      "<!doctype html><meta charset=utf-8><p>準備中です（ページ未設定）。</p>",
      { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  }
}
