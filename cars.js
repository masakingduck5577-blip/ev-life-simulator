/* =========================================================
   車両データ（カタログスペック）
   ok:false の値は仮置き。公式情報・ディーラーヒアリングで更新する
   qkw : 急速充電で車が受け入れられる最大出力（kW）※仮置き・要確認
   acKw: 普通充電で受け入れられる最大出力（kW）※仮置き・要確認
   wh   : WLTCモードの交流電力量消費率（Wh/km、市街地・郊外・高速の個別値ではない）。range：一充電走行距離（WLTC、km）
   effChecked: wh と range を Honda 公式の諸元表・環境仕様（PDF）で確かめた日。ok（価格・補助金を含めた確認）とは別
   ========================================================= */
const EVS = {
  "n-one-e":  {photo:"https://global.honda/content/dam/site/global-jp/news-new/cq_img/2025/09/4250911-n-one-e/4250911-n-one-e_01.jpg", kei:true, rival:"n-one", pic:"car", seats:"4人", size:"軽", use:"街乗り・通勤", range:295, name:"N-ONE e:（e:G）", cat:"軽乗用EV", price:2699400, sub:580000, sub2027:458000, wh:105, kwh:29.6, tax:10800, wt:0, qkw:50, acKw:6, ok:true, effChecked:"2026-12-12"},
  "super-one":{photo:"https://global.honda/content/dam/site/global-jp/news-new/cq_img/2026/05/4260521-super-one/4260521-super-one_01.jpg", rival:"n-one-rs", pic:"car", seats:"4人", size:"小型", use:"走りを楽しむ", range:274, name:"Super-ONE", cat:"小型EV", price:3390200, sub:1300000, sub2027:780000, wh:114, kwh:29.6, tax:25000, wt:0, qkw:50, acKw:6, ok:false, effChecked:"2026-12-12"},
  "insight":  {photo:"https://global.honda/content/dam/site/global-en/newsroom-new/cq_img/news/2026/04/4260416eng-insight/4260416eng-insight_01.jpg", rival:"zrv-gas", pic:"suv", seats:"5人", size:"SUV", use:"家族で遠出", range:535, name:"INSIGHT", cat:"クロスオーバーSUV EV", price:5500000, sub:1300000, sub2027:780000, wh:134, kwh:68.8, tax:25000, wt:0, qkw:150, acKw:6, ok:true, effChecked:"2026-12-12"},
  "n-van-e":  {photo:"https://global.honda/content/dam/site/global-en/newsroom-new/cq_img/news/2024/06/4240613eng-n-van-e/4240613eng-n-van-e_01.jpg", kei:true, rival:"n-van", pic:"van", seats:"1〜4人（グレードによる）", size:"軽バン", use:"仕事・趣味の荷物", range:245, name:"N-VAN e:", cat:"軽商用EV", price:2600000, sub:580000, sub2027:458000, wh:127, kwh:29.6, tax:5000, wt:0, qkw:50, acKw:6, ok:false, effChecked:"2026-12-12"},
  "custom":   {name:"その他のEV", cat:"スペックを入力", custom:true}
};
/* rival：比べる「同じクラスのガソリン車」（GASES の名前）。画面では車を選ばせず、ここで自動で決める
   seats・size・use：車を選ぶ画面に出す「使い方の印象」。range：一充電走行距離（WLTC、メーカー発表のカタログ値）
   pic：写真が読み込めないときに出す線アイコン（icons.js の名前）
   photo：車の写真（Honda公式ニュースルームの画像）。自分で保存した画像に替えるときは "img/n-one-e.jpg" のように書く
   比べる相手の車。type は "gas"（ガソリン車）/ "hv"（ハイブリッド車）。価格・燃費は同じクラスの目安 */
const GASES = {
  "n-one": {photo:"https://global.honda/content/dam/site/global-jp/news-new/cq_img/2020/11/4201119-n-one_01.jpg", pic:"car", seats:"4人", size:"軽", use:"街乗り・通勤", name:"N-ONE", cat:"軽乗用", type:"gas", price:1800000, fe:23, tax:10800, wt:3300},
  /* N-ONE RS：Super-ONE と同じ N-ONE の車体で、走りを楽しむ向け（ターボ・6速MT・FF）。
     価格・燃費は Honda公式（www.honda.co.jp/N-ONE、主要諸元表）で 2026-11-11 に確認。写真は N-ONE と同じ */
  "n-one-rs":{photo:"https://global.honda/content/dam/site/global-jp/news-new/cq_img/2020/11/4201119-n-one_01.jpg", pic:"car", seats:"4人", size:"軽", use:"走りを楽しむ", name:"N-ONE RS", cat:"軽乗用", type:"gas", price:2278100, fe:21.6, tax:10800, wt:3300},
  "n-box": {photo:"https://global.honda/content/dam/site/global-jp/news-new/cq_img/2023-new/10/4231005-n-box_og.jpg", pic:"car", seats:"4人", size:"軽（背が高い）", use:"室内が広い・子育て", name:"N-BOX", cat:"軽乗用", type:"gas", price:1800000, fe:21, tax:10800, wt:3300},
  "n-van": {photo:"https://global.honda/content/dam/site/global-jp/news-new/cq_img/2026/03/4260319-n-van/4260319-n-van_01.jpg", pic:"van", seats:"1〜4人（グレードによる）", size:"軽バン", use:"仕事・趣味の荷物", name:"N-VAN", cat:"軽商用", type:"gas", price:1500000, fe:18, tax:5000, wt:3300},
  "fit-gas":{photo:"https://global.honda/content/dam/site/global-jp/news-new/cq_img/2026/07/4260709-fit/4260709-fit_01.jpg", pic:"car", seats:"5人", size:"コンパクト", use:"街乗りから遠出まで", name:"フィット（ガソリン）", cat:"コンパクト", type:"gas", price:1720000, fe:20, tax:30500, wt:7500},
  "zrv-gas":{photo:"https://global.honda/content/dam/site/global-jp/news-new/cq_img/2022-new/11/4221117-zr-v_01.jpg", pic:"suv", seats:"5人", size:"SUV", use:"家族で遠出", name:"ZR-V（ガソリン）", cat:"SUV", type:"gas", price:3000000, fe:14, tax:30500, wt:12300},
  "fit":   {photo:"https://global.honda/content/dam/site/global-jp/news-new/cq_img/2026/07/4260709-fit/4260709-fit_01.jpg", pic:"car", seats:"5人", size:"コンパクト", use:"街乗りから遠出まで", name:"フィット e:HEV", cat:"コンパクト", type:"hv", price:2300000, fe:27, tax:30500, wt:7500},
  "zrv":   {photo:"https://global.honda/content/dam/site/global-jp/news-new/cq_img/2022-new/11/4221117-zr-v_01.jpg", pic:"suv", seats:"5人", size:"SUV", use:"家族で遠出", name:"ZR-V e:HEV", cat:"SUV", type:"hv", price:3600000, fe:22, tax:36000, wt:12300},
  "custom":{name:"その他の車", cat:"スペックを入力", custom:true}
};
const RIVAL_LABEL = {gas:"ガソリン車", hv:"ハイブリッド車"};
const RIVAL_SHORT = {gas:"ガソリン車", hv:"ハイブリッド車"};
/* 売るときの価値（残価）＝車両価格×(1−年率)^年数。
   EVは中古車の値段が下がりやすい傾向があるので、ガソリン車より年率を大きくしている（目安） */
const DEP = { gas:{hi:0.12, mid:0.15, lo:0.18}, ev:{hi:0.15, mid:0.19, lo:0.23} };
const SCEN_LABEL = {hi:"高め", mid:"中間", lo:"低め"};
const SUBSIDY_HOLD_YEARS = 4;   // 処分制限期間（自家用）。これより早く手放すと補助金の一部返納が必要な場合がある

/* =========================================================
   レンタカー（木村さんのアプリ）への移動先
   url を入れると、結果画面の「EVレンタカーを予約」から予約画面を開く。
   空のあいだは、アプリ内の案内画面（準備中）を開く。
   {car} は選んだEVの名前（例 n-one-e）に置き換わる。例："https://example.com/reserve?car={car}"
   ========================================================= */
const RENTAL = {
  url: "https://ev-rent-a-car-nine.vercel.app",   // チームのEVレンタカーアプリ
  newTab: true,
  shop: "Honda Cars",
  note: "借りた店舗で返却・充電代込みの料金プランを予定",
};

/* =========================================================
   国のCEV補助金（次世代自動車振興センター）
   センターのお知らせが更新されたら、ここを書き換える
   ・受付終了の見込み … https://www.cev-pc.or.jp/hojo/cev.html の「申請受付終了見込み時期についてのお知らせ」
   ・車種ごとの金額   … 同じページの「銘柄ごとの補助金交付額」（上の EVS の sub に入れる）
   ========================================================= */
const SUBSIDY = {
  name: "国のCEV補助金（令和7年度補正）",
  amountAsOf: "2026-10-21",            // 車種ごとの金額を確かめた日（センターの表の日付）
  cutDate: "2027-01-01",               // この日以降に登録すると補助金が減る（EVS の sub2027 を使う）
  finalDeadline: "2027-02-12",         // 申請の最終締切（予算がなくなればその前に終わる）
  endText: "2026年12月上旬〜下旬",       // 受付終了の見込み（センターの発表どおりに書く）
  endFrom: "2026-12-01",               // 見込みの早いほう（残り日数はここまでで数える）
  endTo: "2026-12-31",                 // 見込みの遅いほう（これを過ぎたら「終了した可能性」と表示）
  noticeDate: "2026-09-04",            // 見込みが発表された日
  applyRule: "新車登録（届出）から1か月以内に申請",
  url: "https://www.cev-pc.or.jp/hojo/cev.html",
};
/* 国の補助金の次回の制度（いまの制度が受付終了のときに、結果画面に出す）
   ・発表がないあいだ … status:"unannounced"（画面に「未発表」）。checked を確かめた日にする
   ・公式発表があったら … status:"announced" にして、name・period・amounts（車ごとの金額・円）・source を
     センターの発表どおりに書く。確かめていない金額は書かない
   2026-11-21：令和7年度補正は 2026年11月20日到着分で受付終了。次回の発表はセンターのページに見当たらない */
const NEXT_SUBSIDY = {
  status: "unannounced",
  checked: "2026-11-21",
  url: "https://www.cev-pc.or.jp/hojo/cev.html",
  name: "",          // 例："国のCEV補助金（令和8年度）"
  period: "",        // 例："2027年4月1日以降の登録"
  amounts: {},       // 例：{ "n-one-e": 0 }
  source: "",        // 発表のPDFなど
};
const jpDate = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${y}年${m}月${d}日`; };
const subsidyNote = () => SUBSIDY.closed
  ? `${SUBSIDY.name}は受付を終了しています（自動確認：${jpDate(SUBSIDY.checkedAt || SUBSIDY.amountAsOf)}）。自治体の補助は別途確認。`
  : `${SUBSIDY.name}。車種ごとの金額は${jpDate(SUBSIDY.amountAsOf)}時点${SUBSIDY.checkedAt ? `（${jpDate(SUBSIDY.checkedAt)}に自動確認）` : ""}。予算がなくなりしだい受付終了。自治体の補助は別途確認。`;
/* どちらの登録時期で計算するか。"2027"：2027年1月以降に登録（初期値）／"dec"：2026年12月までに登録 */
const afterCut = () => new Date() >= new Date(SUBSIDY.cutDate + "T00:00:00");
const subPeriod = () => afterCut() ? "2027" : ((typeof S !== "undefined" && S.subPeriod === "dec") ? "dec" : "2027");
const subDec = (d) => d.sub || 0;
const sub2027 = (d) => (d.sub2027 ?? d.sub) || 0;
const subOf = (d) => SUBSIDY.closed ? 0 : (subPeriod() === "dec" ? subDec(d) : sub2027(d));

/* 受付終了までの状況。today を渡すとその日で判定（テスト用） */
function subsidyStatus(today) {
  const t = today ? new Date(today + "T00:00:00") : new Date(); t.setHours(0, 0, 0, 0);
  const from = new Date(SUBSIDY.endFrom + "T00:00:00"), to = new Date(SUBSIDY.endTo + "T00:00:00");
  const days = Math.round((from - t) / 864e5);
  if (SUBSIDY.closed) return { state: "closed", days, text: "国の補助金の受付は終了しました。この試算では補助金を0円として計算しています。" };
  if (t > to) return { state: "over", days, text: `受付終了の見込み（${SUBSIDY.endText}）を過ぎています。終了した可能性があるので、最新の情報を確認してください。` };
  if (days <= 0) return { state: "now", days, text: `受付終了の見込み時期（${SUBSIDY.endText}）に入っています。予算がなくなりしだい終了します。` };
  return { state: days <= 30 ? "near" : "open", days, text: `受付終了の見込みは${SUBSIDY.endText}。早ければあと約${days}日です。` };
}
