/* =========================================================
   計算のモデル（係数・料金・既定値）。Web版とアプリ（EVライフログ）の共通の元データ。
   アプリは scripts/import-simulator-data.mjs でこのファイルを読み込む（正規表現ではなく実行して読む）。
   値を変えたら、アプリ側で取り込みをやり直す。

   ■ 電費のモデル（萌芽チームが提案する実証用の推定モデル。国や Honda が指定した係数ではない）
     A ＝ 1 / 1.15（実際の消費電力量はカタログ（WLTP）の約1.15倍 → 1kWhで走れる距離は 1/1.15）
     E ＝ 月別の車載電費（km/kWh、1〜12月）。季節の変化の「比」だけを使う（絶対値は使わない）
     H ＝ 12 / Σ(1/E[m])（調和平均。毎月同じ距離を走ると、年間の電費がカタログ比 A になる）
     S[m] ＝ E[m] / H（月別係数）、F[m] ＝ A × S[m]（総合電費係数）
     補正後の購入電力量（Wh/km）＝ カタログの交流電力量消費率 / F[m]
     推定航続距離（km）＝ カタログの一充電走行距離 × F[m]（電池の残りの暫定モデル）
   ========================================================= */
var EV_MODEL = (function () {
  const version = "2026-12-12";
  const A = 1 / 1.15;
  const E = [6.5, 6.6, 7.7, 8.2, 8.5, 8.4, 8.0, 8.0, 8.3, 8.4, 8.1, 7.2];
  const H = 12 / E.reduce((s, e) => s + 1 / e, 0);
  const S = E.map((e) => e / H);
  const F = S.map((s) => A * s);

  /* カタログ燃費 → ふだんの燃費（燃費が分からないとき・カタログ値を入れたときに1回だけ掛ける） */
  const GAS_REAL = 0.85;

  /* 自宅の電気料金（円/kWh）。EV の充電で増える分の概算（基本料金・段階をまたぐ請求・時間帯の判定は含まない） */
  const ELEC = {
    refMonth: "2026-12",
    refLabel: "2026年12月分",
    area: "東京電力エナジーパートナー 関東エリアの例",
    fuelAdj: -4.65,   // 燃料費調整額（円/kWh）
    renew: 4.18,      // 再エネ賦課金（円/kWh、2026年度）
    defaultPlan: "standard",
    plans: {
      night:    { price: 27, label: "夜間に充電する", note: "夜間が安いプランで、午前1〜6時に全部充電する想定（スマートライフ夜間 27.91−4.65＋4.18＝27.44円）" },
      standard: { price: 36, label: "標準の試算", note: "従量電灯B 120〜300kWh の段階（36.45−4.65＋4.18＝35.98円）。全国平均ではありません" },
      high:     { price: 40, label: "電気使用量が多い家庭", note: "従量電灯B 300kWh超の段階（40.54−4.65＋4.18＝40.07円）" },
    },
    /* 旧版のプリセット（移行の案内に使う） */
    legacy: { normal: 31, night: 25 },
  };

  /* 既定値（画面で変えられる） */
  const DEFAULTS = {
    pGas: 170,        // ガソリン（円/L）。固定の試算値
    pPub: 60,         // 外の充電（円/kWh換算）。実際の料金が分からないときの概算
    charger: 150000,  // 自宅の充電器の設置費（円）
    usable: 70,       // 日常で使う電池の幅（%）
    homeShare: 80,    // 自宅で充電する割合（%）。Web版の年間試算の既定
  };

  /* 季節を比べるときの代表月（今回の表示案。季節の平均ではない） */
  const REP = { spring: 5, summer: 8, winter: 1 };

  /* 旧版の係数（同時に使わないため、見分けて案内するだけ） */
  const LEGACY = { cSum: 0.9, cWin: 0.7, rEv: 0.9 };

  const ok = (v) => typeof v === "number" && isFinite(v);
  const mi = (month) => Math.min(12, Math.max(1, Math.round(month))) - 1;

  /** 総合電費係数 F（month：1〜12） */
  function factor(month) { return F[mi(month)]; }
  /** 補正後の購入電力量（Wh/km） */
  function whPerKmAt(whCat, month) { return whCat / factor(month); }
  /** 補正後の電費（km/kWh） */
  function kmPerKwhAt(whCat, month) { return (1000 * factor(month)) / whCat; }
  /** 推定航続距離（km） */
  function rangeAt(rangeCat, month) { return rangeCat * factor(month); }
  /** 電池0→100%に入る、コンセント側の電力量（kWh）。カタログの電費 × 一充電走行距離（季節で変わらない） */
  function acFullKwh(whCat, rangeCat) { return (whCat * rangeCat) / 1000; }

  /**
   * 計算に使う燃費（km/L）。
   * kind "real"：ふだんの実燃費をそのまま／"catalog"：入れたカタログ値 × 0.85／入力なし：比べる車のカタログ値 × 0.85
   * 0・負・数でない値は使わない（既定に戻す）
   */
  function gasKmPerL(input, kind, catalogFe) {
    if (ok(input) && input > 0) return kind === "real" ? input : input * GAS_REAL;
    return catalogFe * GAS_REAL;
  }

  /** 1年の購入電力量（kWh）。monthKm：12か月の距離。無ければ年間距離を12等分 */
  function annualKwh(whCat, annualKm, monthKm) {
    const km = Array.isArray(monthKm) && monthKm.length === 12 ? monthKm : Array(12).fill(annualKm / 12);
    return km.reduce((s, k, i) => s + ((ok(k) ? k : 0) * whPerKmAt(whCat, i + 1)) / 1000, 0);
  }

  /** 実測の電費（km/kWh）を、同じ測り方のまま別の月に直す */
  function convertMeasured(kmPerKwh, fromMonth, toMonth) {
    return (kmPerKwh * S[mi(toMonth)]) / S[mi(fromMonth)];
  }

  /** 日本時間の月（1〜12） */
  function jstMonth(ms) { return new Date(ms + 9 * 3600000).getUTCMonth() + 1; }

  /* 出典（画面の「データの出典」で使う）。kind：maker（メーカー公表値）/ tariff（電力会社の料金）/ estimate（研究を参考にした独自推定）/ reference（参考） */
  const SOURCES = [
    { kind: "maker", label: "N-ONE e: 環境仕様（WLTC 105Wh/km・295km、2025年9月現在）", url: "https://www.honda.co.jp/N-ONE-e/common/pdf/none-e_environment_list.pdf" },
    { kind: "maker", label: "Super-ONE 主要諸元（WLTC 114Wh/km・274km）", url: "https://www.honda.co.jp/Super-ONE/common/pdf/super-one_spec_list.pdf" },
    { kind: "maker", label: "INSIGHT 主要諸元（WLTC 134Wh/km・535km）", url: "https://www.honda.co.jp/INSIGHT/common/pdf/insight_spec_list.pdf" },
    { kind: "maker", label: "N-VAN e: 環境仕様（WLTC 127Wh/km・245km、2024年6月現在）", url: "https://www.honda.co.jp/N-VAN-e/common/pdf/nvan-e_environment_list.pdf" },
    { kind: "tariff", label: "東京電力EP 従量電灯B", url: "https://www.tepco.co.jp/ep/private/plan/chargelist01.html" },
    { kind: "tariff", label: "東京電力EP スマートライフ", url: "https://www.tepco.co.jp/ep/private/plan/smartlife/index-j.html" },
    { kind: "tariff", label: "東京電力EP 2026年12月分の燃料費調整（発表資料）", url: "https://www.tepco.co.jp/ep/notice/pressrelease/2026/pdf/261029j0202.pdf" },
    { kind: "tariff", label: "東京電力EP 2026年12月分の燃料費調整単価", url: "https://www.tepco.co.jp/ep/private/fuelcost2/backnumber/2612.html" },
    { kind: "tariff", label: "経済産業省 2026年度の再エネ賦課金", url: "https://www.meti.go.jp/press/2025/03/20260319004/20260319004.html" },
    { kind: "tariff", label: "経済産業省 再エネ賦課金の資料（62ページ）", url: "https://www.meti.go.jp/shingikai/enecho/denryoku_gas/saiene_shuryoku/pdf/001_03_00.pdf#page=62" },
    { kind: "estimate", label: "ドイツ連邦環境庁 TEXTE 160/2022（実使用はWLTP比 約15%増 → A＝1/1.15）", url: "https://www.umweltbundesamt.de/sites/default/files/medien/479/publikationen/texte_160-2022_energieverbrauch_von_elektroautos.pdf" },
    { kind: "estimate", label: "田中・原（2023）自動車技術会論文集 表3 Ave.(1)（月別の比 E。横浜周辺・初代リーフ1台・冷暖房使用 2011〜2017年）", url: "https://www.jstage.jst.go.jp/article/jsaeronbun/54/5/54_20234443/_pdf#page=3" },
    { kind: "estimate", label: "Hao et al.（2020）Journal of Cleaner Production 119403（季節で消費が増える傾向の参考）", url: "https://doi.org/10.1016/j.jclepro.2019.119403" },
    { kind: "estimate", label: "e燃費（投稿型の実燃費。調査時の達成率 4車種の単純平均 84.58% → 0.85）", url: "https://e-nenpi.com/enenpi/wltcachieve?defact=engine_best_case1&page=8" },
    { kind: "reference", label: "経済産業省 2022年度調査報告書 11ページ（実電費80〜90%の仮定例。87%を直接裏付けるものではない）", url: "https://www.meti.go.jp/meti_lib/report/2022FY/000302.pdf#page=11" },
    { kind: "reference", label: "国土交通省 日本のWLTCは超高速フェーズを除く（17ページ）", url: "https://www.mlit.go.jp/policy/shingikai/content/20190625_torimatome_LD2030.pdf#page=17" },
    { kind: "reference", label: "自動車技術総合機構 試験資料（交流電力量消費率は充電のロスを含む、12ページ）", url: "https://www.naltec.go.jp/publication/regulation/fkoifn0000000ljx-att/fkoifn00000060ss.pdf#page=12" },
    { kind: "reference", label: "気象庁 宇都宮の平年値（地域差の参考。係数はこの気温から出していない）", url: "https://www.data.jma.go.jp/cpd/monitor/climatview/graph_mkhtml_nrm.php?m=4&n=47615" },
  ];

  return { version, A, E, H, S, F, GAS_REAL, ELEC, DEFAULTS, REP, LEGACY, SOURCES,
    factor, whPerKmAt, kmPerKwhAt, rangeAt, acFullKwh, gasKmPerL, annualKwh, convertMeasured, jstMonth };
})();
if (typeof window !== "undefined") window.EV_MODEL = EV_MODEL;
