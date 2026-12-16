"""カードごとの「ファボ数」(likes) を、試験での出題頻度の目安から決めて cards.json に書き込む。

- 本文＋リプにキーワードがあるほど頻出とみなして加点（頻出テーマ > 準頻出 > マイナー）
- カテゴリごとの基礎点（脅威・管理は高め、ストラテジ・DB・ネットワークは低め）
- 点数の順位を 0〜1 に直し、対数スケールで 5〜約3万ファボに割り当てる（±25%の揺らぎ付き）
- 雑談はほぼ一桁〜数百だが、たまにバズる
"""
import json, sys, hashlib, math

path = sys.argv[1]
cards = json.load(open(path))

def rnd(key):  # 0〜1 の決定的な乱数
    return int(hashlib.md5(key.encode()).hexdigest()[:8], 16) / 0xFFFFFFFF

# 頻出（毎回のように出る・IPA が重視する）
HOT = {
    '標的型攻撃': 6, 'ランサムウェア': 6, 'フィッシング': 5, 'ビジネスメール詐欺': 6, 'BEC': 5, 'Emotet': 5,
    'ソーシャルエンジニアリング': 5, 'SQLインジェクション': 5, 'クロスサイトスクリプティング': 5, 'CSRF': 4,
    'DDoS': 4, 'パスワードリスト攻撃': 5, 'ブルートフォース': 4, '多要素認証': 5, 'ゼロデイ': 4,
    'ISMS': 6, '27001': 5, '27002': 5, 'リスクアセスメント': 6, 'リスク対応': 6, 'リスク移転': 5, 'リスク回避': 5,
    'リスク低減': 5, 'リスク保有': 5, 'リスク分析': 4, 'リスク評価': 4, '機密性': 4, '完全性': 4, '可用性': 4,
    'CSIRT': 6, 'インシデント': 4, 'BCP': 4, '情報セキュリティポリシー': 5, '基本方針': 3,
    '個人情報保護法': 6, '要配慮個人情報': 5, '個人情報': 3, '不正アクセス禁止法': 6, '不正競争防止法': 5,
    '営業秘密': 5, '著作権': 4, 'サイバーセキュリティ基本法': 4, 'サイバーセキュリティ経営ガイドライン': 6,
    '委託先': 5, '内部不正': 5, 'シャドーIT': 4, 'テレワーク': 4, 'BYOD': 3,
    '公開鍵': 4, '共通鍵': 4, '秘密鍵': 4, 'デジタル署名': 5, 'ハッシュ': 4, 'PKI': 4, '認証局': 4,
    'ファイアウォール': 4, 'WAF': 4, 'DMZ': 4, 'IDS': 3, 'IPS': 3, 'VPN': 3, 'TLS': 3,
    'バックアップ': 4, '脆弱性': 3, 'パッチ': 3, '最小権限': 4, 'アクセス制御': 3, 'ログ': 2,
    '10大脅威': 6, 'IPA': 3, '誤送信': 4, '紛失': 3, 'マルウェア': 3, 'ウイルス': 2, 'ボット': 3,
    'サプライチェーン': 4, '水飲み場': 4, 'APT': 3, 'ゼロトラスト': 4, 'EDR': 3, 'MDM': 3, 'NOTICE': 3,
}
# 準頻出
WARM = {
    'システム監査': 3, '内部統制': 3, 'SLA': 3, 'ITIL': 2, 'サービスマネジメント': 2, '情報セキュリティ監査': 3,
    '電子署名法': 3, '労働者派遣': 2, '請負': 2, 'プロバイダ': 2, '情報流通プラットフォーム': 2,
    'ISMAP': 3, 'CVSS': 3, 'JVN': 3, 'SECURITY ACTION': 3, '情報処理安全確保支援士': 2,
    'S/MIME': 0, 'SPF': 3, 'DKIM': 3, 'DMARC': 3, 'IoT': 2, 'クラウド': 2, '生体認証': 3, 'シングルサインオン': 3,
    '耐タンパ': 2, 'サンドボックス': 2, 'DLP': 2, 'SIEM': 2, 'UTM': 2, 'NAT': 1, 'プロキシ': 2,
}
# マイナー寄り（コアでめったに出ない）
COLD = {
    '損益分岐点': -3, 'ROE': -3, '財務諸表': -3, '貸借対照表': -3, '減価償却': -3, '正規化': -2, 'ロールフォワード': -3,
    'ロールバック': -2, '排他制御': -2, 'デッドロック': -3, 'ACID': -2, 'ABC分析': -3, 'SWOT': -2, 'PPM': -3,
    'バランススコアカード': -3, 'EVM': -3, 'アローダイアグラム': -3, 'ファンクションポイント': -3, 'RFM': -3,
    'アドホック': -3, '冗長化': -1, 'ポート番号': -2, 'サブネット': -3, 'IPv6': -2, 'チェックポイント': -3,
}
CAT_BASE = {
    '脅威': 3.0, '管理': 3.0, 'セキュリティ基礎': 2.5, '法務': 2.8, '認証': 2.8, '暗号': 2.0, '技術的対策': 2.0,
    'マネジメント': 0.8, 'ネットワーク': 0.4, 'ストラテジ': 0.0, 'データベース': -0.5,
}

def score(c):
    hay = c['text'] + ' ' + ' '.join(r['text'] for r in c.get('replies', []))
    s = CAT_BASE.get(c['category'], 1.0)
    # 本文に出てくる語を重視し、リプにしか出てこない語は控えめに数える
    hits = sorted(((w if k in c['text'] else w * 0.35) for k, w in HOT.items() if k in hay), reverse=True)
    s += sum(w * (0.6 ** i) for i, w in enumerate(hits))  # たくさん当たっても青天井にしない
    s += sum(w for k, w in WARM.items() if k in hay) * 0.5
    s += sum(w for k, w in COLD.items() if k in hay)
    return s

exam = [c for c in cards if c['category'] != '雑談']
ranked = sorted(exam, key=lambda c: (score(c), rnd('tie' + c['id'])))
for i, c in enumerate(ranked):
    p = i / (len(ranked) - 1)                    # 0 = 最もマイナー, 1 = 最頻出
    base = 10 ** (0.7 + 3.8 * p ** 1.3)          # 約5 〜 約3万
    c['likes'] = max(1, round(base * (0.75 + 0.5 * rnd('j' + c['id']))))

for c in cards:
    if c['category'] != '雑談':
        continue
    r = rnd('z' + c['id'])
    if r > 0.93:   c['likes'] = round(8000 + 40000 * rnd('v' + c['id']))  # なぜかバズる
    elif r > 0.7:  c['likes'] = round(50 + 400 * rnd('v' + c['id']))
    else:          c['likes'] = round(rnd('v' + c['id']) * 30)

json.dump(cards, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

def show(lst):
    for c in lst: print(f"{c['likes']:>6}  [{c['category']}] {c['text'][:40]}")
by = sorted(exam, key=lambda c: -c['likes'])
print('--- 多い'); show(by[:10])
print('--- 中くらい'); show(by[len(by)//2:len(by)//2+5])
print('--- 少ない'); show(by[-10:])
from statistics import median
for cat in CAT_BASE:
    v = [c['likes'] for c in exam if c['category'] == cat]
    print(f'{cat}: 中央値 {median(v):.0f}')
print('雑談バズ:', [c['text'][:15] for c in cards if c['category']=='雑談' and c['likes'] > 5000])
