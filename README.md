# SecuriTL

情報セキュリティマネジメント試験（科目A）の暗記カードを、X風の縦スクロールタイムラインで流し読みするPWA。

- 上部の検索窓で本文・リプ・自分メモを検索（スペース区切りでAND）
- ハッシュタグ（カテゴリ）をタップすると、そのタグだけに絞り込み
- ☆でファボ（タイムラインには残る）、リスインでタイムラインから外してリストへ

## ファイル

| ファイル | 役割 |
| --- | --- |
| `index.html` / `style.css` / `app.js` | 本体（ビルド不要の素のJS） |
| `cards.json` | カードデータ |
| `sw.js` / `manifest.webmanifest` / `icons/` | PWA（オフライン対応・ホーム画面追加） |

## カードの形式

```json
{
  "id": "c051",
  "category": "脅威",
  "text": "140文字以内の本文",
  "isQuestion": false,
  "image": "ismpic/padlock.jpg",
  "replies": [
    { "tone": "teacher", "text": "回答" },
    { "tone": "gal", "text": "同じ答えを別の語調で" }
  ]
}
```

- `image` は任意。`ismpic/` などの画像パスを入れるとカードに画像が付く（横長 1.91:1 で切り抜き表示）
- `author` は任意。`app.js` の `EXTRA_AUTHORS` のキー（`kusonemui` など）か、元の12アカウントのハンドル（`juken_a` など）を書くと、そのアカウントの投稿になる
- `likes` は任意。カードに表示するファボ数の初期値（試験での出題頻度の目安。頻出ほど大きい）
- `id` は一意にする（view数・メモ・リストは id で保存されるので、後から変えない）
- `tone` に使える値: `teacher` `gal` `cynic` `hotblood` `kansai` `butler` `chuuni` `granny` `robot`
  （増やすときは `app.js` の `TONES` に追加。未登録の tone は「名無し」で表示される）

## ローカルで開く

`cards.json` を fetch するので、ファイルを直接開くのではなくサーバー経由で開く。

```bash
python3 -m http.server 8765
```

→ http://localhost:8765

## スマホで使う

Service Worker は HTTPS が必要。GitHub Pages などに置いて、Safari の「共有 → ホーム画面に追加」でアプリ化する。

## 保存データ

localStorage の `secutl:v1` に保存（端末・ブラウザごと）。

```json
{ "views": { "c001": 3 }, "memos": { "c001": [{ "id": "…", "text": "…", "ts": 0 }] }, "listed": { "c001": 1765000000000 }, "favs": { "c001": 1765000000000 } }
```
