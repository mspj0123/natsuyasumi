# 共有ストレージ設計（サーバー保存で全員が同じデータを見る）

## 目的・背景

当初 `index.html` はデータを **localStorage（端末・ブラウザごと）** に保存していたため、
家族それぞれのスマホで内容がバラバラだった。
「全員が同じURLを開くと同じ内容を見られる」ようにするため、**共有データをサーバー側に保存**する構成へ変更した。

- 実行/公開・データ保存：**val.town の1つのHTTP val**（`msalpha/natsuyasumi`）で完結
- 既存の Google アカウントで val.town にログイン（新規サービスは val.town のみ、無料 tier）
- GitHub Pages は不要になった（GitHub はソース管理用に継続利用）

## 公開URL

```
https://msalpha--53bad8be841f11f19cce1607ee4eb77e.web.val.run
```

- URLは val の HTTP ファイル（main.ts）のIDに紐づく。**コードを更新してもIDは不変**なのでURLは変わらない。
- val.town の project 型 val には `user--valname` 形式のきれいなURLは付かないため、このID形式が正式なエンドポイント。

## アーキテクチャ

```mermaid
flowchart LR
  subgraph Phones[家族のスマホ（同じURLを開くだけ・ログイン不要）]
    A[お母さん] ; B[お父さん] ; C[善斗]
  end
  V[val.town HTTP val<br/>main.ts]
  BH[(blob: natsuyasumi/index.html<br/>ページ本体)]
  BD[(blob: natsuyasumi/data<br/>JSON rev,items)]
  A & B & C -->|GET /| V
  A & B & C -->|GET/POST /data| V
  V --> BH
  V --> BD
```

- val は同一オリジンで **ページ配信（GET /）とデータAPI（/data）** を兼ねる → CORS不要。
  - `index.html` 側の接続先は相対パス `REMOTE_URL = '/data'`。
- 保存単位：`{ "rev": <整数>, "items": [ {id,who,text,date,done}, ... ] }` を blob に1件。
- 同期方式：
  - 起動時に GET `/data` で取得（サーバーが空なら現在の内容で初期化）
  - 変更時に POST `/data` で全体を保存（400ms デバウンス）
  - 表示中は 6秒ごと＋タブ復帰時に GET でポーリングし、他端末の編集を取り込む
- 競合解決：**ドキュメント単位の Last-Write-Wins**（`rev` を単調増加、val 側で `Math.max` により必ず前進）。
  家族3人・数十件規模のため単純方式で十分。編集中（`editingId`）はリモート取り込みを抑止して入力を守る。
- バックエンドのコード：`server/valtown/main.ts`

## 検討記録（なぜ val.town か）

| 案 | 判定 | 理由 |
|---|---|---|
| GitHub Pages のみ | ✕ | 静的配信のみでサーバー保存ができず「全員同じデータ」にならない |
| Notion API 直/中継 | ✕/△ | ブラウザ直不可(CORS)＋トークン必須。中継サーバー用アカウントが別途必要 |
| Google Sheet＋Apps Script | △ | 実現可だが、スマホのみだとアプリ導入やデプロイ操作が必要で断念 |
| kvdb.io | △ | メール認証が必要になり、公開ホストも別途必要 |
| **val.town（採用）** | ◎ | 1サービスで配信＋保存＋公開URLが完結。ブラウザ登録のみ・無料 |

## 異常系設計

| シナリオ | 挙動 |
|---|---|
| ネットワーク断・オフライン | localStorage に一時保存し `オフライン` 表示。復帰後のポーリング/保存で自動再同期 |
| 共有先URL未設定（REMOTE_URL空） | `この端末のみに保存` 表示。ローカル保存で継続動作 |
| サーバーが空（初回） | 起動時に現在の内容で初期化（POST） |
| 不正なレスポンス | `JSON.parse` を握りつぶし、直前の状態を維持し `同期エラー` 表示（次のポーリングで自動回復） |
| 同時書き込み | val 側で `Math.max` により rev を前進。ドキュメント単位の LWW |
| 取りこぼし | JSON 書き出し/読み込み（フッター）でバックアップ可能 |

## セキュリティ・プライバシー上の注意

- val は **Public**（無料 tier の制約）だが、公開されるのは **main.ts のソースのみ**。秘密情報は含めない。
  - 実データは blob（オーナー msalpha のストレージ）に保存され、ソース公開では読めない。
- ただし公開URL（/data）は誰でも GET/POST できるため、**URLを知る第三者はデータを閲覧・編集できる**。機密は置かないこと。
- API トークンは**リポジトリに保存しない**。再デプロイ時に環境変数で渡す（`server/valtown/deploy.sh` 参照）。

## 更新・再デプロイ手順

`index.html` や `server/valtown/main.ts` を編集したら、val.town に反映する：

```bash
# val.town の「書き込み権限つき」トークンを環境変数で渡す（履歴に残さないよう先頭にスペース）
 VT_TOKEN=xxxxxxxx ./server/valtown/deploy.sh
```

- val ID：`12a3797f-8666-4b91-8c8c-0a1db0776fc7`
- blob キー：`natsuyasumi/index.html`（ページ）, `natsuyasumi/data`（データ）
