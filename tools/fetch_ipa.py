"""IPA 公式サイトから情報セキュリティマネジメント試験（SG）の過去問・公開問題を取得し、
科目A相当の問題を1問ずつに分けて tools/.cache/ipa/questions.json に保存する。

  python3 tools/fetch_ipa.py

対象（取れる範囲すべて）
- 筆記試験時代（平成28年度春期〜令和元年度秋期）の「午前」問題冊子 … 科目Aに相当（各50問）
  これらの PDF は文字情報を持たない画像なので、macOS の Vision で日本語 OCR する（tools/ocr.swift）
- CBT 化後の公開問題（令和5年度〜）… 公開された15問のうち、短い四択の 問1〜問12 を科目Aとして扱う
  （問13〜15 は長文の事例問題＝科目B。PDF に問ごとの科目表示はないため、形式から判断している）
- 令和2〜4年度は IPA が「問題は非公開のため掲載していません」としているため取得できない

必要なもの: macOS（swift コマンド。PDFKit / Vision を使う）
"""
import json, re, subprocess, sys, unicodedata, urllib.request
from pathlib import Path

BASE = 'https://www.ipa.go.jp'
INDEX = BASE + '/shiken/mondai-kaiotu/index.html'
KOUKAI = BASE + '/shiken/mondai-kaiotu/sg_fe/koukai/index.html'
TOOLS = Path(__file__).resolve().parent
CACHE = TOOLS / '.cache' / 'ipa'
UA = {'User-Agent': 'Mozilla/5.0 (study-app fetch script)'}

# 表紙・注意事項・表記ルール・メモ用紙のページは問題文ではないので除く
NON_QUESTION_PAGE = re.compile(r'答案用紙|表記ルール|メモ用紙|注意事項|試験時間|問題番号')
Z = str.maketrans('０１２３４５６７８９', '0123456789')


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return r.read()


def links(html, pattern):
    return sorted(set(re.findall(r'href="([^"]*%s)"' % pattern, html)))


def discover():
    """(ラベル, PDF の URL, 種類) のリストを返す。種類: 'am'（午前・画像）/ 'koukai'（公開問題・文字あり）"""
    out = []
    index = get(INDEX).decode('utf-8', 'replace')
    for page in links(index, r'/shiken/mondai-kaiotu/\d{4}[hr]\d\d\.html'):
        html = get(BASE + page).decode('utf-8', 'replace')
        for pdf in links(html, r'_sg_am_qs\.pdf'):
            out.append((Path(pdf).stem.replace('_sg_am_qs', ''), BASE + pdf, 'am'))
    koukai = get(KOUKAI).decode('utf-8', 'replace')
    for page in links(koukai, r'/shiken/mondai-kaiotu/sg_fe/koukai/\d{4}r\d\d\.html'):
        html = get(BASE + page).decode('utf-8', 'replace')
        for pdf in links(html, r'_sg_qs\.pdf'):
            out.append((Path(pdf).stem.replace('_sg_qs', ''), BASE + pdf, 'koukai'))
    return sorted(out)


def to_text(pdf, txt, kind):
    if txt.exists():
        return txt.read_text()
    tool = 'ocr.swift' if kind == 'am' else 'pdftext.swift'
    subprocess.run(['swift', str(TOOLS / tool), str(pdf), str(txt)], check=True)
    return txt.read_text()


def split_questions(text, last):
    """問1〜問last を順番に探して切り分ける。OCR で「問」が「間」になったり落ちたりしても拾う"""
    pages = [p for p in text.split('\f') if not NON_QUESTION_PAGE.search(p)]
    t = '\n'.join(pages).translate(Z)
    starts = []
    pos = 0
    for n in range(1, last + 1):
        m = (re.compile(rf'^\s*[問間]\s*{n}(?!\d)', re.M).search(t, pos)
             or re.compile(rf'^\s*{n}(?!\d)\s*\S', re.M).search(t, pos))
        if not m:
            starts.append(None)
            continue
        starts.append(m.start())
        pos = m.end()
    # 最後の問の終わり＝次の問（公開問題なら科目Bの問13）の始まり
    nxt = re.compile(rf'^\s*[問間]\s*{last + 1}(?!\d)', re.M).search(t, pos)
    end = nxt.start() if nxt else len(t)
    qs = {}
    found = [(n, s) for n, s in zip(range(1, last + 1), starts) if s is not None]
    for i, (n, s) in enumerate(found):
        e = found[i + 1][1] if i + 1 < len(found) else end
        qs[n] = t[s:e].strip()
    missing = [n for n, s in zip(range(1, last + 1), starts) if s is None]
    return qs, missing


def main():
    (CACHE / 'pdf').mkdir(parents=True, exist_ok=True)
    (CACHE / 'txt').mkdir(parents=True, exist_ok=True)
    items = discover()
    questions, report = [], []
    for label, url, kind in items:
        pdf = CACHE / 'pdf' / Path(url).name
        if not pdf.exists():
            pdf.write_bytes(get(url))
        text = to_text(pdf, CACHE / 'txt' / (pdf.stem + '.txt'), kind)
        last = 50 if kind == 'am' else 12  # 公開問題は 問1〜12 が科目A
        qs, missing = split_questions(text, last)
        for n, body in qs.items():
            questions.append({'exam': label, 'no': n, 'source': 'ocr' if kind == 'am' else 'text', 'text': body})
        report.append({'exam': label, 'url': url, 'kind': kind, 'questions': len(qs), 'missing': missing})
        print(f'{label:10s} {kind:6s} {len(qs):2d}問' + (f'  見つからない問: {missing}' if missing else ''))
    (CACHE / 'questions.json').write_text(json.dumps({'sources': report, 'questions': questions}, ensure_ascii=False, indent=1))
    print(f'合計 {len(questions)} 問 → {CACHE / "questions.json"}')


if __name__ == '__main__':
    main()
