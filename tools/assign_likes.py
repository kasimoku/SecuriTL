"""カードのファボ数（likes）を、IPA 過去問・公開問題での実際の出題回数から付け直す。

手順（同じ手順で再計算できる）
  1. python3 tools/fetch_ipa.py        # IPA から問題を取得して 1 問ずつに分ける（tools/.cache/ipa/questions.json）
  2. python3 tools/assign_likes.py     # 数えて cards.json の likes を書き換え、tools/exam_counts.json に内訳を保存
     python3 tools/assign_likes.py --dry-run   # 書き換えずに結果だけ表示

数え方
- 用語と同義語・略語は tools/topic_terms.txt（1行＝1トピック）
- 「問」単位で数える：そのトピックの用語のどれかが問題文・選択肢に出てくる問の数（同じ問に何回出ても1）
- 照合前に、問題文と用語の両方を同じ規則で正規化する
  （全角半角の統一・空白と改行の除去・OCR で取り違えやすい文字の同一視：小書き仮名/大きい仮名、力/カ、口/ロ、一/ー など）
  ※ パ/バ のような半濁点の取り違えは、実測で約1%と少なく、パッチ/バッチのような別語とぶつかるので同一視しない
- OCR の誤読（例:「脆弱性」が「魔弱性」）は推測で直さず、数えない。1文字違いの候補を一覧で出す

ファボ数
- 出題0回 … 3〜20（低め）
- 出題1回以上 … 回数の対数で 40〜約3万に割り当て（最多のトピックが約3万）
- 同じ値が並ばないよう ±20% の揺らぎ（カードIDから決まるので毎回同じ）
- 雑談カードと、cards.json に無い自分の投稿カードは変更しない
"""
import hashlib, json, math, re, sys, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CARDS = ROOT / 'cards.json'
TERMS = ROOT / 'tools' / 'topic_terms.txt'
QUESTIONS = ROOT / 'tools' / '.cache' / 'ipa' / 'questions.json'
COUNTS_OUT = ROOT / 'tools' / 'exam_counts.json'

ZERO_MIN, ZERO_MAX = 3, 20
LOW, HIGH = 40, 30000

# OCR で取り違えやすい文字を同一視（問題文・用語の両方に同じ変換をかける）
FUZZY = str.maketrans({
    'ァ': 'ア', 'ィ': 'イ', 'ゥ': 'ウ', 'ェ': 'エ', 'ォ': 'オ', 'ッ': 'ツ', 'ャ': 'ヤ', 'ュ': 'ユ', 'ョ': 'ヨ',
    '力': 'カ', '口': 'ロ', '工': 'エ', '二': 'ニ', '一': 'ー', 'ヘ': 'へ', 'ベ': 'べ',
    '―': 'ー', '‐': 'ー', '−': 'ー', '—': 'ー', '‑': 'ー',
    '“': '"', '”': '"',
})


def norm(s):
    s = unicodedata.normalize('NFKC', s)
    s = re.sub(r'\s+', '', s)
    return s.translate(FUZZY)


def rnd(key):
    return int(hashlib.md5(key.encode()).hexdigest()[:8], 16) / 0xFFFFFFFF


def load_topics():
    topics = []
    for line in TERMS.read_text().splitlines():
        if not line.strip() or line.startswith('#'):
            continue
        ids, terms = (x.strip() for x in line.split('|', 1))
        # 「re:」で始まる語は正規表現（行末まで）
        regex = None
        if 're:' in terms:
            terms, regex = terms.split('re:', 1)
        words = [t for t in terms.split('/') if t.strip()]
        pats = []
        for w in words:
            n = norm(w)
            if re.fullmatch(r'[A-Za-z0-9&.\-]+', n):  # 英字の略語は前後が英字でない所だけ
                pats.append(re.compile(rf'(?<![A-Za-z]){re.escape(n)}(?![A-Za-z])'))
            else:
                pats.append(re.compile(re.escape(n)))
        if regex:
            pats.append(re.compile(norm(regex)))
        topics.append({'ids': [i.strip() for i in ids.split(',')], 'terms': words + ([f're:{regex}'] if regex else []), 'pats': pats})
    return topics


KANA_HIRA = re.compile(r'[ぁ-ん、，。．,.]')


def near_misses(word, text, clean, rare):
    """word と1文字だけ違う並び（OCR誤読の候補）を text から探す。
    - 3文字以上の非英字語のみ。違う文字がひらがな・句読点のもの（「の管理」など普通の言い回し）は除く
    - その並びが、文字情報のある公開問題やカード本文（clean）に一度でも出てくるなら実在の語とみなして除く
    - 違う文字が OCR した全問題で数回しか出てこない珍しい文字（rare）のときだけ候補にする（「魔弱性」の「魔」など）"""
    n = norm(word)
    if len(n) < 3 or re.fullmatch(r'[A-Za-z0-9&.\-/]+', n):
        return []
    hits = []
    for i in range(len(text) - len(n) + 1):
        seg = text[i:i + len(n)]
        diff = [k for k, (a, b) in enumerate(zip(seg, n)) if a != b]
        if len(diff) != 1 or KANA_HIRA.match(seg[diff[0]]) or seg in clean or seg[diff[0]] not in rare:
            continue
        hits.append(seg)
    return hits


def main():
    dry = '--dry-run' in sys.argv
    data = json.loads(QUESTIONS.read_text())
    qs = data['questions']
    qtext = [norm(q['text']) for q in qs]
    topics = load_topics()
    cards = json.loads(CARDS.read_text())
    by_id = {c['id']: c for c in cards}

    # すべての試験カードがどれかのトピックに入っているか確認
    covered = {i for t in topics for i in t['ids']}
    exam_ids = [c['id'] for c in cards if c['category'] != '雑談' and c.get('author') != 'me']
    missing = [i for i in exam_ids if i not in covered]
    unknown = [i for i in covered if i not in by_id]
    if missing or unknown:
        sys.exit(f'topic_terms.txt の対応漏れ: カードに無いID {unknown[:10]} / 用語未設定のカード {missing[:10]}')

    for t in topics:
        hit = [k for k, tx in enumerate(qtext) if any(p.search(tx) for p in t['pats'])]
        t['count'] = len(hit)
        t['hits'] = [f"{qs[k]['exam']}-問{qs[k]['no']}" for k in hit]
        t['per_term'] = {w: sum(1 for tx in qtext if p.search(tx)) for w, p in zip(t['terms'], t['pats'])}

    # OCR 誤読の候補（OCR した問で、用語と1文字違いの並びがあり、その問には正しい用語が無いもの）
    clean = '\n'.join([qtext[k] for k, q in enumerate(qs) if q['source'] != 'ocr']
                      + [norm(c['text'] + ''.join(r['text'] for r in c.get('replies', []))) for c in cards])
    from collections import Counter
    freq = Counter(''.join(qtext[k] for k, q in enumerate(qs) if q['source'] == 'ocr'))
    rare = {ch for ch, n in freq.items() if n <= 3}
    ocr_suspects = {}
    for t in topics:
        for w, p in zip(t['terms'], t['pats']):
            if w.startswith('re:'):
                continue
            for k, q in enumerate(qs):
                if q['source'] != 'ocr' or any(pp.search(qtext[k]) for pp in t['pats']):
                    continue  # このトピックは数えられている問なので関係ない
                for seg in near_misses(w, qtext[k], clean, rare):
                    ocr_suspects.setdefault((q['exam'], q['no'], seg), norm(w))

    cmax = max(t['count'] for t in topics)
    old = {c['id']: c.get('likes', 0) for c in cards}
    for t in topics:
        for cid in t['ids']:
            j = 0.8 + 0.4 * rnd('j' + cid)
            if t['count'] == 0:
                likes = ZERO_MIN + (ZERO_MAX - ZERO_MIN) * rnd('z' + cid)
            else:
                x = math.log1p(t['count']) / math.log1p(cmax)
                likes = 10 ** (math.log10(LOW) + (math.log10(HIGH) - math.log10(LOW)) * x) * j
            by_id[cid]['likes'] = max(1, round(likes))

    exams = data['sources']
    out = {
        'note': '科目A相当の問題で、各トピックの用語が出てきた「問」の数。tools/assign_likes.py が生成',
        'exams': [{'exam': e['exam'], 'questions': e['questions'], 'url': e['url']} for e in exams],
        'total_questions': len(qs),
        'topics': [{'ids': t['ids'], 'terms': t['terms'], 'count': t['count'], 'per_term': t['per_term'], 'hits': t['hits']} for t in topics],
        'ocr_suspects': [{'exam': e, 'no': n, 'read_as': s, 'maybe': w} for (e, n, s), w in sorted(ocr_suspects.items())],
    }
    if not dry:
        CARDS.write_text(json.dumps(cards, ensure_ascii=False, indent=1))
        COUNTS_OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1))

    # ---- 結果表示 ----
    print(f'過去問 {len(exams)} 回分・科目A相当 {len(qs)} 問 / トピック {len(topics)} / 最多 {cmax} 問')
    zero = [t for t in topics if t['count'] == 0]
    print(f'出題0回のトピック: {len(zero)}')
    def label(cid):
        c = by_id[cid]
        return f"{cid} [{c['category']}] {c['text'][:38]}"
    moves = []
    for cid in exam_ids:
        a, b = old[cid] or 1, by_id[cid]['likes']
        moves.append((math.log10(b / a), cid, a, b))
    moves.sort()
    print('--- 大きく上がった'); [print(f'  {a:>6} → {b:>6}  {label(cid)}') for _, cid, a, b in moves[::-1][:10]]
    print('--- 大きく下がった'); [print(f'  {a:>6} → {b:>6}  {label(cid)}') for _, cid, a, b in moves[:10]]
    print('--- OCR 誤読の候補（数えていない）')
    for (e, n, s), w in sorted(ocr_suspects.items()):
        print(f'  {e} 問{n}: 「{s}」（「{w}」の誤読？）')


if __name__ == '__main__':
    main()
