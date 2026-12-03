// 試験制度・アプリ設定。制度変更はこのファイルのデータ追加だけで対応できる。
export const APP_VERSION = '0.1.0';
export const SCHEMA_VERSION = 2; // 保存データの版。変更時は store.js の migrate に移行処理を追加する

export const EXAM_CONFIGS = {
  'fe-2026': {
    id: 'fe-2026', label: '基本情報技術者試験 2026年度（現行制度）', status: 'current',
    syllabus: 'シラバス Ver.9.2（2026年1月8日掲載）', outline: '試験要綱 Ver.5.6（2026年7月6日掲載）',
    checkedAt: '2026-12-03',
    sources: ['https://www.ipa.go.jp/shiken/kubun/fe.html', 'https://www.ipa.go.jp/shiken/syllabus/gaiyou.html'],
    subjects: {
      A: { name: '科目A', minutes: 90, questions: 60, format: '多肢選択式（四肢択一）' },
      B: { name: '科目B', minutes: 100, questions: 20, format: '多肢選択式' }
    },
    // 本アプリの模擬試験は「正答率」のみを表示する。IPAの評価点（IRTに基づく方式）とは別物。
    scoringNote: '本試験の評価点はIPAの方式で算出されます。本アプリの正答率は評価点ではありません。'
  },
  'fe-2027-draft': {
    id: 'fe-2027-draft', label: '2027年度 新試験制度（案・未確定）', status: 'draft',
    syllabus: '2026年3月31日時点の案', checkedAt: '2026-12-03',
    sources: ['https://www.ipa.go.jp/shiken/minaoshi/index.html'],
    subjects: null, // 確定情報がないため模擬試験には使用しない
    scoringNote: '制度案の段階です。確定後に設定を追加してください。'
  }
};
export const DEFAULT_SETTINGS = {
  examConfig: 'fe-2026', examDate: null, level: 'beginner', weekdayMin: 60, holidayMin: 120,
  experience: '', weakFields: [], goal: 'pass', theme: 'auto', fontScale: 1, retention: 0.9, onboarded: false
};
// 60分セッションの基準配分（分）。状況に応じて planner が調整する。
export const SESSION_RATIO = { review: 10, learn: 20, practice: 10, quiz: 15, reflect: 5 };
export const RATINGS = [
  { v: 1, label: '全く覚えていない' }, { v: 2, label: '難しかった' }, { v: 3, label: '普通に思い出せた' }, { v: 4, label: '簡単だった' }
];
export const MISS_REASONS = ['知識不足', '計算ミス', '問題文の読み間違い', '用語の混同', '時間不足', '理解不足', '勘で回答した'];
export const CONFIDENCE = [{ v: 'sure', label: '自信あり' }, { v: 'maybe', label: 'たぶん' }, { v: 'guess', label: '勘' }];
