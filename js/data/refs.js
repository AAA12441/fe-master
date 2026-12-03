// 参考資料（公式情報と学習科学の文献）
export const REFS = [
  { title: 'IPA 公式（試験制度・出題範囲・公開問題）', items: [
    ['基本情報技術者試験（試験区分の説明）', 'https://www.ipa.go.jp/shiken/kubun/fe.html', '試験時間・出題数'],
    ['試験要綱・シラバス', 'https://www.ipa.go.jp/shiken/syllabus/gaiyou.html', 'シラバス Ver.9.2 ほか'],
    ['公開問題（2026年度）', 'https://www.ipa.go.jp/shiken/mondai-kaiotu/sg_fe/koukai/2026r08.html', '問題冊子・解答例のPDF'],
    ['過去問題（使用上の留意点の案内）', 'https://www.ipa.go.jp/shiken/mondai-kaiotu/index.html', '許諾・使用料は原則不要。留意点はFAQ「その他」'],
    ['試験制度の見直し', 'https://www.ipa.go.jp/shiken/minaoshi/index.html', '2027年度移行予定の案']
  ] },
  { title: '学習科学（本アプリの学習方法の根拠）', items: [
    ['Dunlosky ほか (2013) 効果的な学習技法のレビュー', 'https://pubmed.ncbi.nlm.nih.gov/26173288/', '練習テスト（想起練習）と分散学習を高く評価。交互練習・自己説明・精緻化質問は中程度'],
    ['Frontiers in Education (2021) 掲載論文', 'https://www.frontiersin.org/journals/education/articles/10.3389/feduc.2021.581216/full', '開発指示書で指定された参考文献'],
    ['Anki FAQ: 間隔反復アルゴリズム', 'https://faqs.ankiweb.net/what-spaced-repetition-algorithm.html', 'SM-2 と FSRS の説明'],
    ['FSRS（Free Spaced Repetition Scheduler）', 'https://github.com/open-spaced-repetition/fsrs4anki', '本アプリは ts-fsrs（MIT）を同梱'],
    ['FSRS のアルゴリズム解説', 'https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm', '安定性・難易度・想起確率の定義']
  ] }
];
