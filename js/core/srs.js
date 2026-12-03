// 間隔反復エンジン：FSRS（ts-fsrs, MIT）を使用。
// 注意: 重みは ts-fsrs の既定値。個人の復習履歴からの重み最適化は未実装。
// ただし安定性・難易度は項目ごと・学習者の評価ごとに更新されるため、全員一律の忘却率にはならない。
// 想起確率・安定性はすべてモデルによる「推定値」であり実測値ではない。
const DATE_FIELDS = ['due', 'last_review'];

export function makeSrs(lib, { retention = 0.9, fuzz = true } = {}) {
  const f = lib.fsrs(lib.generatorParameters({ request_retention: retention, enable_fuzz: fuzz }));
  const toLib = c => ({ ...c, due: new Date(c.due), last_review: c.last_review ? new Date(c.last_review) : undefined });
  const fromLib = c => { const o = { ...c }; for (const k of DATE_FIELDS) o[k] = c[k] ? +new Date(c[k]) : null; return o; };
  return {
    newCard(now = Date.now()) { return fromLib(lib.createEmptyCard(new Date(now))); },
    /** rating: 1..4（全く覚えていない/難しかった/普通/簡単） */
    review(card, rating, now = Date.now()) {
      if (![1, 2, 3, 4].includes(rating)) throw new Error('rating must be 1..4');
      const r = f.next(toLib(card), new Date(now), rating);
      return fromLib(r.card);
    },
    /** 推定想起確率 0..1。未学習は null。 */
    retrievability(card, now = Date.now()) {
      if (!card || !card.last_review || !card.stability) return null;
      return f.get_retrievability(toLib(card), new Date(now), false);
    },
    /** 忘却曲線の推定グラフ用：経過日数 t での推定想起確率 */
    curve(stability, days) { return lib.forgetting_curve(f.parameters.w, days, stability); }
  };
}
export const isDue = (card, now = Date.now()) => !!card && card.reps > 0 && card.due <= now;
