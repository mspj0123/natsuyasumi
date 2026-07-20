/**
 * 夏休みやりたいことちょう — 共有データ保存バックエンド（Google Apps Script）
 *
 * 役割: 1枚のスプレッドシートを「みんなで共有する保存先」にする。
 *   - GET  /exec        → 現在のデータを JSON で返す  { rev, items:[...] }
 *   - POST /exec (JSON) → 受け取ったデータで丸ごと上書き保存し {ok, rev} を返す
 *
 * データはシート「data」に 1行=1項目 で入るので、人間もシート上で直接見られる。
 * 列: id | who | text | date | done
 * rev（版番号）はスクリプトプロパティに保存する。
 *
 * 導入手順:
 *   1. Googleスプレッドシートを新規作成
 *   2. 拡張機能 → Apps Script を開き、このコードを全部貼り付けて保存
 *   3. デプロイ → 新しいデプロイ → 種類「ウェブアプリ」
 *        - 次のユーザーとして実行: 自分
 *        - アクセスできるユーザー: 全員
 *   4. 発行された /exec で終わるURLを控える（これをアプリの REMOTE_URL に設定）
 *   ※ コードを直したら「デプロイを管理 → 編集(鉛筆) → バージョン:新規 → デプロイ」で反映
 */

var SHEET_NAME = 'data';
var HEADER = ['id', 'who', 'text', 'date', 'done'];

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.getRange(1, 1, 1, HEADER.length).setValues([HEADER]);
  }
  return sh;
}

function readDoc_() {
  var sh = sheet_();
  var last = sh.getLastRow();
  var items = [];
  if (last >= 2) {
    var rows = sh.getRange(2, 1, last - 1, HEADER.length).getValues();
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (!r[0] && !r[2]) continue; // 空行スキップ
      items.push({
        id: String(r[0] || ''),
        who: String(r[1] || ''),
        text: String(r[2] || ''),
        date: r[3] ? String(r[3]) : null,
        done: r[4] === true || String(r[4]).toLowerCase() === 'true' || r[4] === 1
      });
    }
  }
  var rev = Number(PropertiesService.getScriptProperties().getProperty('rev') || 0);
  return { rev: rev, items: items };
}

function writeDoc_(doc) {
  var sh = sheet_();
  var last = sh.getLastRow();
  if (last >= 2) sh.getRange(2, 1, last - 1, HEADER.length).clearContent();
  var items = (doc && doc.items && doc.items.length) ? doc.items : [];
  if (items.length) {
    var values = items.map(function (it) {
      return [it.id || '', it.who || '', it.text || '', it.date || '', it.done === true];
    });
    sh.getRange(2, 1, values.length, HEADER.length).setValues(values);
  }
  PropertiesService.getScriptProperties().setProperty('rev', String((doc && doc.rev) || 0));
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return json_(readDoc_());
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000); // 同時書き込みを直列化して壊さない
  try {
    var incoming = JSON.parse(e.postData.contents);
    var cur = readDoc_();
    // ドキュメント単位の Last-Write-Wins。rev は必ず現在値より大きくして前進させる。
    var rev = Math.max(Number(incoming.rev || 0), cur.rev + 1);
    var doc = { rev: rev, items: (incoming.items && incoming.items.length ? incoming.items : cur.items) };
    writeDoc_(doc);
    return json_({ ok: true, rev: doc.rev });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
