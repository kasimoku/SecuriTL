# SecuriTL

情報セキュリティマネジメント試験（科目A）の暗記カードを、X風の縦スクロールタイムラインで流し読みするPWA。

- 上部の検索窓で本文・リプ・自分メモを検索（スペース区切りでAND）
- ハッシュタグ（カテゴリ）をタップすると、そのタグだけに絞り込み
- ☆でファボ（タイムラインには残る）、リスインでタイムラインから外してリストへ
- リプ欄のリプ（自分メモも含む）にも☆でファボでき、ファボ一覧にカードと一緒に並ぶ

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
- `likes` は任意。カードに表示するファボ数の初期値。IPA の過去問・公開問題での出題回数から `tools/assign_likes.py` で計算する（下記）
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

`replyFavs` のキーは、cards.json のリプなら `カードID:r番号`（0始まり）、自分メモなら `カードID:mメモID`。

```json
{ "views": { "c001": 3 }, "memos": { "c001": [{ "id": "…", "text": "…", "ts": 0 }] }, "listed": { "c001": 1765000000000 }, "favs": { "c001": 1765000000000 }, "replyFavs": { "c001:r0": 1765000000000 } }
```

## ファボ数の再計算（過去問の出題回数）

カードのファボ数は、IPA 公式サイトの情報セキュリティマネジメント試験の過去問・公開問題（科目A相当）に、
各カードの用語が何問出てきたかで決めています。macOS で次を実行すると、同じ手順で再計算できます。

```bash
python3 tools/fetch_ipa.py      # IPA から問題冊子を取得してテキスト化（画像PDFは Vision で OCR）
python3 tools/assign_likes.py   # 出題回数を数えて cards.json の likes を更新
```

| ファイル | 役割 |
|---|---|
| `tools/topic_terms.txt` | カードごとの数える用語・同義語・略語（ここを直すと数え方が変わる） |
| `tools/exam_counts.json` | 数えた結果（対象の年度、トピックごとの出題数と該当した問、OCR誤読の候補） |
| `tools/fetch_ipa.py` / `ocr.swift` / `pdftext.swift` | 問題の取得とテキスト化 |

- 対象：平成28年度春期〜令和元年度秋期の午前（各50問）と、令和5年度以降の公開問題の問1〜12
- 令和2〜4年度は IPA が問題を公開していないため含まれません
- ダウンロードした PDF とテキストは `tools/.cache/`（git 管理外）に置かれます
