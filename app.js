/* =========================================================
   状態
   ========================================================= */
const S = {
  kmMode:"direct", annualKm:8000, monthlySpend:10000, curFe:15,
  gasKey:"", evKey:"",
  gc_price:2500000, gc_fe:18, gc_tax:30500, gc_wt:7500,
  ec_price:4000000, ec_sub:0, ec_wh:150, ec_kwh:50, ec_tax:25000, ec_wt:0,
  homeCharge:true, homeShare:EV_MODEL.DEFAULTS.homeShare, years:7,
  homeEnv:"install",          // 自宅の充電："have"（設備がある）/ "install"（付ければできそう）/ "none"（できない）
  evAdj:0, gasAdj:0, evFees:0, gasFees:0,
  pGas:EV_MODEL.DEFAULTS.pGas, pPub:EV_MODEL.DEFAULTS.pPub, charger:EV_MODEL.DEFAULTS.charger, mGas:40000, mEv:25000, insGas:60000, insEv:60000,
  elecPlan:EV_MODEL.ELEC.defaultPlan,   // 自宅の電気料金："night"（27円）/"standard"（36円）/"high"（40円）/"custom"（pHome を使う）
  pHome:EV_MODEL.ELEC.plans.standard.price,
  rGas:EV_MODEL.GAS_REAL, usable:EV_MODEL.DEFAULTS.usable, scen:"mid",
  // 旧版の係数（夏・冬・実電費）。リンクで受け取っても計算には使わない（新しい月別モデルと重ねない）。値は消さずに残し、案内だけ出す
  cSum:EV_MODEL.LEGACY.cSum, cWin:EV_MODEL.LEGACY.cWin, rEv:EV_MODEL.LEGACY.rEv, legacyCoef:null,
  monthKm:null,               // 12か月の距離（km）。アプリから渡されたときだけ。無ければ年間距離を12等分
  modelVer:"",                // アプリが使ったモデルの版（違えば案内する）
  seenCost:false,
  city:"",                    // 住んでいる市町（市町の補助金）。最初は未選択
  subAssume:"",               // 次回の国の補助金を仮定して比べる額（万円）。空なら出さない（仮定の試算）
  subPeriod:"2027",           // 国の補助金をどちらの登録時期で計算するか（"2027"：2027年1月以降／"dec"：12月まで）
  rivalType:"gas",            // 比べる相手：gas（ガソリン車）/ hv（ハイブリッド車）
  gFe:"", gFeKind:"",         // gFe：燃費の入力（空なら比べる車のカタログ値×0.85）。gFeKind："real"（ふだんの実燃費）/"catalog"（カタログ値）/""（未入力・旧版で意味が分からない）
  // ---- 今日の走り（レンタカー返却時） ----
  dCar:"n-one-e", dKm:"", dSoc0:"", dSoc1:"", dSeason:"", dUse:false,
  // ---- 相談メモ ----
  memoAsks:{}, memoNote:"", memoInit:false, memoExt:null, fromLink:false,
  // ---- マップ機能（生活圏・旅行） ----
  pDest:0,                 // 目的地の充電単価（施設データに price がないとき）
  home:null, work:null, places:[],   // {lat,lng,label,detail} / work:+days / place:+cat,freq
  pickTarget:"home", searchQ:"", searchResults:[], searchMsg:"",
  layers:{quick:true, normal:true, merit:true, honda:true},
  chgFilter:"all", chgQ:"", chgShow:60,
  selPlace:null, selFac:null,
  trip:{dest:null, overnight:true, stayH:3, season:"win", startSoc:100, destCharge:true, reserve:20},
  tripQ:"", tripResults:[], tripMsg:"",
  area:null, tripRes:null, kmApplied:false
};
/* 自動で確かめた補助金の情報（subsidy.js）があれば、cars.js の値を置き換える */
(function applySubsidyAuto(){
  const a = window.SUBSIDY_AUTO; if (!a) return;
  Object.entries(a.subsidy || {}).forEach(([k, v]) => { if (v !== null && v !== undefined && v !== "") SUBSIDY[k] = v; });
  if (a.checkedAt) SUBSIDY.checkedAt = a.checkedAt;
  Object.entries(a.amounts || {}).forEach(([k, v]) => { if (EVS[k] && v > 0) EVS[k].sub = v; });
  Object.entries(a.amounts2027 || {}).forEach(([k, v]) => { if (EVS[k] && v > 0) EVS[k].sub2027 = v; });
})();
const n = k => { const v = parseFloat(S[k]); return isFinite(v) ? v : 0; };
const yen = v => (v<0?"−":"") + "¥" + Math.round(Math.abs(v)).toLocaleString("ja-JP");
const man = v => (v<0?"−":"") + (Math.abs(v)/10000).toFixed(1).replace(/\.0$/,"") + "万円";
const sman = v => (v>0?"+":v<0?"−":"±") + (Math.abs(v)/10000).toFixed(1).replace(/\.0$/,"") + "万円";

/* 比べる車。fe はカタログ燃費（WLTC）。計算に使う燃費は gasFe() */
function gasCar(){ const d=GASES[S.gasKey]; if(!d) return null;
  if (d.custom) return {name:d.name, price:n("gc_price"), fe:n("gc_fe"), tax:n("gc_tax"), wt:n("gc_wt")};
  return {...d}; }
/* 計算に使う燃費（km/L）と、その元。実燃費はそのまま、カタログ値（入力・車種の既定）には rGas（0.85）を1回だけ掛ける */
function gasFe(G = gasCar()){
  if (!G) return {fe:0, src:"none", input:null, catalog:0};
  const v = parseFloat(S.gFe), has = isFinite(v) && v > 0, rG = n("rGas") || EV_MODEL.GAS_REAL;
  if (has && S.gFeKind === "real") return {fe:v, src:"real", input:v, catalog:G.fe};
  if (has) return {fe:v*rG, src: S.gFeKind === "catalog" ? "catalog" : "unknown", input:v, catalog:G.fe};
  return {fe:Math.max(G.fe,0.1)*rG, src:"default", input:null, catalog:G.fe};
}
const FE_SRC = {real:"ふだんの実燃費（入力）", catalog:"カタログ燃費（入力）×0.85", unknown:"入力値（種類が分からないためカタログ値として×0.85）", default:"比べる車のカタログ燃費×0.85"};
/* 自宅の電気（円/kWh）。区分を選んだらその単価、「自分で入力」なら入力値（0円も使う。空なら標準の試算） */
function homeP(){
  const pl = EV_MODEL.ELEC.plans[S.elecPlan];
  if (pl) return pl.price;
  const v = parseFloat(S.pHome);
  return isFinite(v) && v >= 0 ? v : EV_MODEL.ELEC.plans.standard.price;
}
const elecLabel = () => EV_MODEL.ELEC.plans[S.elecPlan]?.label || "自分で入力";
function evCar(){ const d=EVS[S.evKey]; if(!d) return null;
  return d.custom ? {name:d.name, price:n("ec_price"), sub:SUBSIDY.closed?0:n("ec_sub"), wh:n("ec_wh"), kwh:n("ec_kwh"), tax:n("ec_tax"), wt:n("ec_wt")} : {...d, sub:subOf(d)}; }
function rivalType(){ const d=GASES[S.gasKey]; return d && !d.custom ? d.type : S.rivalType; }
const rivalShort = () => RIVAL_SHORT[rivalType()] || "ガソリン車";
const rivalLong = () => RIVAL_LABEL[rivalType()] || "ガソリン車";
/* 比べる車の名前。名前に「ガソリン」などが入っていれば、種類を重ねて書かない */
const gLabel = (G) => /ガソリン|ハイブリッド/.test(G.name) ? G.name : `${G.name}（${rivalShort()}）`;
/* 「ガソリン車より安くなるのは」。総額と同じ計算（残価を差し引いた実質負担）で決める */
const cheaperText = (r) => r.crossT === null ? "この条件では安くならない" : r.crossT <= 1.05 ? "1年目から" : `約${r.crossT.toFixed(1)}年目から`;
/* 市町の補助金。計算に入れるのは受付中（open）のときだけ（残りわずか・確認中は金額を出すが計算に入れない） */
function localSub(E){
  const L = (window.LOCAL_SUBSIDY||[]).find(x => x.id===S.city) || null;
  if (!L) return {L:null, shown:0, counted:0};
  const shown = E && E.kei && L.amountKei ? L.amountKei : (L.amount||0);
  return {L, shown, counted: L.status==="open" ? shown : 0};
}
function annualKm(){ return false ? n("monthlySpend")*12/Math.max(n("pGas"),1)*n("curFe") : n("annualKm"); }
const doneB = () => !!(S.gasKey && S.evKey && S.seenCost);

/* =========================================================
   計算（コスト比較）
   ========================================================= */
function calc(){
  const G = gasCar(), E = evCar(); if(!G||!E) return null;
  const km = annualKm(), N = n("years");
  const share = S.homeCharge ? n("homeShare")/100 : 0;
  const pGas=n("pGas"), pHome=homeP(), pPub=n("pPub"), M=EV_MODEL;

  const gPrice = G.price + n("gasAdj"), ePrice = E.price + n("evAdj");
  const charger = S.homeCharge ? n("charger") : 0;
  const gInit = gPrice + n("gasFees");
  const LS = localSub(E);
  const eInit = ePrice - E.sub - LS.counted + n("evFees") + charger;

  const FE = gasFe(G), feReal = FE.fe;
  const gasEnergy = km/feReal*pGas;
  /* 電費：月ごとに 補正後Wh/km ＝ カタログ ÷ F[m]（今日の走りを使うときは、測った月から換算） */
  const dr = driveForCalc();
  const whAt = m => dr ? dr.whAt(m) : M.whPerKmAt(E.wh, m);
  const mk = Array.isArray(S.monthKm) && S.monthKm.length === 12 ? S.monthKm.map(v => Math.max(0, +v || 0)) : null;
  const mkSum = mk ? mk.reduce((a,b)=>a+b,0) : 0;
  const monthKm = mk && mkSum > 0 ? mk.map(v => v*km/mkSum) : Array(12).fill(km/12);   // 年間距離を変えたら、月の割合はそのまま
  const kWhYear = monthKm.reduce((s,k,i)=> s + k*whAt(i+1)/1000, 0);
  const avgElec = share*pHome + (1-share)*pPub;
  const evEnergy = kWhYear*avgElec;

  const gAnnual = gasEnergy + G.tax + G.wt + n("mGas") + n("insGas");
  const eAnnual = evEnergy + E.tax + E.wt + n("mEv") + n("insEv");
  const resid = (p,r,t=N) => p*Math.pow(1-r,t);
  const gRes = resid(G.price, DEP.gas[S.scen]), eRes = resid(E.price, DEP.ev[S.scen]);
  const gTotal = gInit + gAnnual*N - gRes, eTotal = eInit + eAnnual*N - eRes;

  const dInit = eInit-gInit, dAnnual = gAnnual-eAnnual;
  /* t年目に売ったときの実質負担（払った額 − 売った額）。総額・グラフ・「安くなるのは」はすべてこれで計算する */
  const gNetAt = t => gInit + gAnnual*t - resid(G.price, DEP.gas[S.scen], t);
  const eNetAt = t => eInit + eAnnual*t - resid(E.price, DEP.ev[S.scen], t);
  const cheap = t => eNetAt(t) <= gNetAt(t) + 0.5;
  let crossT = null;
  if (cheap(N)) { let t = N; while (t - 0.1 >= 1 && cheap(t - 0.1)) t -= 0.1; crossT = Math.round(t*10)/10; }   // 保有年数の中で、そこから先ずっと安い最初の年
  else { for (let t = N; t <= 30.001; t += 0.1) { if (!cheap(t)) continue; let ok = true; for (let s = t; s <= 30.001; s += 0.5) if (!cheap(s)) { ok = false; break; } if (ok) { crossT = Math.round(t*10)/10; break; } } }
  const cross = crossT === null ? "この条件では逆転しない" : crossT <= 1.05 ? "1年目から" : `約${crossT.toFixed(1)}年目`;

  /* 1回の充電で走る目安：推定航続距離（カタログの一充電走行距離×F[m]）× 日常で使う幅。今日の走りなら 電池容量÷測った電費（月で換算） */
  const usable = n("usable")/100, weekKm = km/52;
  const rangeCat = E.range || (E.kwh*1000/Math.max(E.wh,1));
  const rangeAt = m => (dr ? E.kwh*1000/dr.whAt(m) : M.rangeAt(rangeCat, m)) * usable;
  const freq = m => { const pw = weekKm/Math.max(rangeAt(m),1); if(pw<=0) return "―"; const d=7/pw; return `週 ${pw.toFixed(1)} 回（約${d>=1?Math.round(d):d.toFixed(1)}日に1回）`; };
  const eKwhKm = kWhYear/Math.max(km,1);

  const scen = ["hi","mid","lo"].map(s => {
    const gr=resid(G.price,DEP.gas[s]), er=resid(E.price,DEP.ev[s]);
    return {s, gr, er, d:(eInit+eAnnual*N-er)-(gInit+gAnnual*N-gr)};
  });
  return {G,E,km,N,gPrice,ePrice,charger,gInit,eInit,gasEnergy,evEnergy,gAnnual,eAnnual,gRes,eRes,gTotal,eTotal,
    diff:eTotal-gTotal, dInit, dAnnual, cross, crossT, gNetAt, eNetAt, eKwhKm, feReal, FE, kWhYear, monthKm, whAt, pHome,
    k100g:100/(pGas/feReal), k100h:S.homeCharge?100/(eKwhKm*pHome):null, k100a:100/(eKwhKm*avgElec),
    fq:{mid:freq(M.REP.spring), sum:freq(M.REP.summer), win:freq(M.REP.winter)}, rangeMid:rangeAt(M.REP.spring), rangeWin:rangeAt(M.REP.winter), usable, scen, drive:dr, local:LS, subTotal:E.sub+LS.counted};
}


/* ---------- 料金・燃費・旧版の係数（結果画面の「料金を変更する・詳しい設定」） ---------- */
const yen1 = v => `${Math.round(v).toLocaleString("ja-JP")}円`;
const f2 = v => (Math.round(v*100)/100).toLocaleString("ja-JP");
function elecPlanHtml(){
  const P = EV_MODEL.ELEC, opts = [...Object.entries(P.plans).map(([k,p]) => [k, `${p.label}（${p.price}円/kWh）`, p.note]), ["custom","自分で入力","調整額・賦課金を含めた最終の単価（円/kWh）を入れる"]];
  return `<fieldset class="sec" style="border:0;padding:0;margin:0"><legend style="font-weight:700">自宅の電気料金</legend>
    <div class="lsopts homeopts" role="radiogroup" aria-label="自宅の電気料金">${opts.map(([k,t,d]) => `<button type="button" class="lsopt" role="radio" aria-checked="${S.elecPlan===k}" aria-pressed="${S.elecPlan===k}" data-act="elecPlan:${k}"><span class="dot" aria-hidden="true"></span><span class="tx"><b>${t}</b><small>${esc(d)}</small></span></button>`).join("")}</div>
    ${S.elecPlan==="custom" ? `<label class="f">自宅の電気（円/kWh、小数可）<input type="number" inputmode="decimal" data-k="pHome" value="${esc(S.pHome)}" step="0.01" min="0" placeholder="空欄なら ${P.plans.standard.price}"></label>
      ${S.pHome !== "" && !(parseFloat(S.pHome) >= 0) ? `<div class="warnbox" role="alert">0以上の数を入れてください。いまは標準の試算（${P.plans.standard.price}円）で計算しています。</div>` : ""}` : ""}
    <p class="hint" style="margin:0">${P.area}・${P.refLabel}の単価（電力量料金＋燃料費調整 ${P.fuelAdj}円＋再エネ賦課金 ${P.renew}円）を整数に丸めた実証用の目安です。基本料金の変化や、段階をまたぐ正確な請求額は含みません。自宅で充電しない場合、自宅の電気代は0円です。</p></fieldset>`;
}
function legacyCoefHtml(){
  const L = S.legacyCoef; if (!L) return "";
  return `<div class="warnbox" role="note"><b>以前の係数は使わなくなりました</b><br>リンクに入っていた係数（夏 ${esc(L.cSum)}・冬 ${esc(L.cWin)}・実電費 ${esc(L.rEv)}）は残してありますが、計算は月別の電費モデル（年間はカタログの約87%）に置き換えました。2つを重ねて使うことはありません。</div>`;
}
/* 旧版のリンクで、燃費の値の意味（実燃費かカタログか）が分からないとき */
function feKindAsk(){
  if (S.gFe !== "" && S.gFe != null && !(parseFloat(S.gFe) > 0)) return `<div class="warnbox" role="alert">燃費は0より大きい数を入れてください。いまは空欄と同じ（カタログ燃費の85%）で計算しています。</div>`;
  if (!(parseFloat(S.gFe) > 0) || S.gFeKind) return "";
  return `<div class="warnbox" role="group" aria-label="入っている燃費の種類"><b>入っている燃費 ${esc(S.gFe)}km/L は、どちらですか</b><br>いまはカタログ値として85%を掛けています。
    <div class="chips"><button type="button" class="chip" data-act="feKind:real">ふだんの実燃費</button><button type="button" class="chip" data-act="feKind:catalog">カタログ燃費</button></div></div>`;
}
/* 計算の詳細（その人の値を式に入れて見せる）。車両価格・基本料金などは含まない走行費用 */
function calcDetailHtml(r){
  const M = EV_MODEL, FE = r.FE, km = r.km;
  const liters = km / r.feReal;
  const rows = r.monthKm.map((k,i) => ({m:i+1, k, F:M.factor(i+1), wh:r.whAt(i+1)}));
  const share = S.homeCharge ? n("homeShare")/100 : 0;
  return `<div class="kv">
    <div class="c" style="grid-column:1/-1"><span class="l">ガソリン</span><span class="v" style="font-size:15px">燃費 ${f2(r.feReal)}km/L（${FE_SRC[FE.src]}${FE.src==="default"||FE.src==="catalog"||FE.src==="unknown"?`：${f2(FE.input ?? FE.catalog)}×${n("rGas")||M.GAS_REAL}`:""}）<br>${km.toLocaleString("ja-JP")}km ÷ ${f2(r.feReal)}km/L ＝ ${f2(liters)}L × ${n("pGas")}円 ＝ ${yen1(liters*n("pGas"))}/年</span></div>
    <div class="c" style="grid-column:1/-1"><span class="l">電気</span><span class="v" style="font-size:15px">${r.drive ? `今日の走り（${r.drive.measMonth}月に測った電池側の電費）から各月に換算` : `カタログ ${r.E.wh}Wh/km ÷ 各月の総合電費係数 F`}<br>1年 ${f2(r.kWhYear)}kWh（${km.toLocaleString("ja-JP")}km${Array.isArray(S.monthKm)?"・月別の距離":"を12等分"}）・平均 ${f2(km/Math.max(r.kWhYear,0.001))}km/kWh<br>単価：自宅 ${r.pHome}円（${elecLabel()}）×${Math.round(share*100)}%＋外 ${n("pPub")}円×${Math.round((1-share)*100)}% ＝ ${yen1(r.evEnergy)}/年</span></div>
  </div>
  <div class="tablewrap"><table class="num"><thead><tr><th>月</th><th>距離</th><th>係数F</th><th>Wh/km</th><th>kWh</th></tr></thead><tbody>
    ${rows.map(x => `<tr><td>${x.m}月</td><td>${Math.round(x.k)}km</td><td>${(x.F*100).toFixed(1)}%</td><td>${x.wh.toFixed(1)}</td><td>${(x.k*x.wh/1000).toFixed(1)}</td></tr>`).join("")}
  </tbody></table></div>
  <p class="hint" style="margin:0">総合電費係数 F＝A（1/1.15、約87%）× 月別係数 S。萌芽チームが研究を参考に作った実証用の推定モデルで、国やHondaが指定した係数・宇都宮での実測・車両の性能保証ではありません。電気代はコンセント側の電力量（交流電力量消費率は充電のロスを含むので、さらにロスは足さない）。金額は1円単位で計算し、画面では丸めています。モデル ${M.version}${S.modelVer && S.modelVer!==M.version?`（アプリは ${esc(S.modelVer)}）`:""}</p>`;
}

/* =========================================================
   UI部品
   ========================================================= */
const CHEV_L='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>';
const CHEV_R='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>';
const header = (title, back, tag) => `<header class="hd">${back?`<button class="back" data-go="${back}" aria-label="戻る">${CHEV_L}</button>`:'<div style="width:8px"></div>'}<h1 class="ttl">${title}</h1><span class="tag">${tag}</span></header>`;
const footer = (...b) => `<footer class="ft">${b.join("")}</footer>`;
const btn = (to,t,dis) => `<button class="btn" data-go="${to}"${dis?' disabled aria-disabled="true" style="opacity:.45;cursor:not-allowed"':""}>${t}</button>`;
const btn2 = (to,t) => `<button class="btn2" data-go="${to}">${t}</button>`;
const numIn = (k,label,step=1) => `<label class="f">${label}<input type="number" inputmode="decimal" data-k="${k}" value="${S[k]}" step="${step}"></label>`;
const slider = (k,label,min,max,step,fmt,lo,hi,id) => `<div class="slider"><div class="top"><label for="${k}" style="font-size:14px">${label}</label><span class="val num" id="${id}">${fmt(S[k])}</span></div><input type="range" id="${k}" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${S[k]}"><div class="rg"><span>${lo}</span><span>${hi}</span></div></div>`;
/* 線アイコン（icons.js）。車は写真（photo）を優先し、読み込めなければアイコンを出す */
const pic = (k, s=48, cls="") => (window.ICONS && ICONS[k]) ? `<svg class="pic ico ${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${s >= 44 ? 1.4 : s >= 30 ? 1.7 : 2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>` : "";
const carPic = (d, s=64) => d.photo ? `<span class="carph" style="width:${Math.round(s*1.5)}px;height:${s}px">${pic(d.pic||"car", Math.round(s*0.8))}<img class="carphoto" src="${d.photo}" alt="${esc(d.name||"")}" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()"></span>` : pic(d.pic||"car", s);
/* 車の「使い方の印象」（価格は出さない） */
const SEAT_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="7" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/></svg>';
const feel = d => `<span class="feel"><span class="seat">${SEAT_SVG}${d.seats||"―"}</span><span>${d.size||d.cat||""}</span><span>${d.use||""}</span>${d.range?`<span>${pic("battery",18)}満充電で約${d.range}km（カタログ値）</span>`:""}</span>`;
const spec = items => `<dl class="spec">${items.map(([t,v])=>`<div><dt>${t}</dt><dd>${v}</dd></div>`).join("")}</dl>`;

/* =========================================================
   画面
   ========================================================= */
const screens = {};

screens.home = () => header("EV Life Simulator",null,"ホーム") + `<main class="main home1">
    <div class="hero"><img class="homeart" src="img/home.svg" width="800" height="420" alt="ガソリンスタンドで給油するガソリン車と、家で充電するEVを見比べるイラスト">
      <h1>EVに買い替えたら、<br>お金はどう変わる？</h1>
      <p>今の車とEVを比べて、<b>補助金</b>と<b>燃料代</b>でいくら変わるかを計算します。</p></div>
    <button class="startcard" data-go="ev" aria-label="シミュレーションを始める（約3分・補助金と燃料代を計算）"><span class="sc-tx"><span class="k">約3分</span><span class="t">シミュレーションを始める</span><span class="sc-chips"><span>${pic("tag",22)}補助金</span><span>${pic("fuel",22)}燃料代</span></span></span><span class="sc-pic" aria-hidden="true">${pic("yen",76)}</span></button>
  </main>`;

screens.gas = () => {
  const G = GASES[S.gasKey], E = EVS[S.evKey];
  const presets = [5000, 8000, 10000, 15000];
  return header("使い方を入れる","ev","入力 2/2") + `<main class="main">
    ${E && G ? `<div class="vsrow">${carPic(E,48)}<span class="vs-t"><b>${E.name}</b><span>と、同じクラスのガソリン車（${G.name.replace(/（ガソリン）$/,"")}）を比べます</span></span>${carPic(G,40)}</div>` : ""}
    <section class="sec"><h2>${pic("road",28)} 1年に走る距離</h2>
      <div class="kmrow"><input type="number" inputmode="numeric" data-k="annualKm" value="${S.annualKm}" step="500" min="0" aria-label="1年に走る距離（km）"><span>km / 年</span></div>
      <div class="chips">${presets.map(v=>`<button type="button" class="chip" aria-pressed="${+S.annualKm===v}" data-act="setKm:${v}">${v.toLocaleString("ja-JP")}km</button>`).join("")}</div>
      <p class="hint" style="margin:0">分からなければ 8,000km（月に約670km）で計算できます</p>
    </section>
    <section class="sec"><h2>${pic("house",28)} 自宅で充電できますか</h2>
      <div class="lsopts homeopts" role="group" aria-label="自宅で充電できるか">${HOME_ENV.map(([k,t,d])=>`<button type="button" class="lsopt" aria-pressed="${S.homeEnv===k}" data-act="setHome:${k}"><span class="dot" aria-hidden="true"></span><span class="tx"><b>${t}</b><small>${d}</small></span></button>`).join("")}</div>
      <p class="hint" style="margin:0">分からなければ「設備を付ければできそう」で計算できます</p>
    </section>
    <section class="sec"><h2>${pic("fuel",28)} 燃費とガソリン代</h2>
      <div class="row2">
        <label class="f">普段の実燃費（km/L・任意）<input type="number" inputmode="decimal" data-k="gFe" value="${esc(S.gFe)}" step="0.1" min="0" placeholder="${G?`空欄なら ${(G.fe*(n("rGas")||EV_MODEL.GAS_REAL)).toFixed(1)}`:""}"></label>
        <label class="f">ガソリン代（円/L）<input type="number" inputmode="numeric" data-k="pGas" value="${S.pGas}" step="1" min="0"></label>
      </div>
      <p class="hint" style="margin:0">車のメーターなどに表示される平均燃費を入れると、そのまま使います。分からなければ空欄で、比べる車のカタログ燃費（WLTC ${G?.fe??"―"}km/L）の85%で計算します。ガソリン代は固定の試算値です</p>
      ${feKindAsk()}
    </section>
  </main>` + footer(btn("cost","結果を見る", !S.evKey));
};
screens.gas.update = () => document.querySelectorAll('[data-act^="setKm:"]').forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.act.split(":")[1] === +S.annualKm)));
/* 自宅の充電環境：[値, 選択肢, 説明, 自宅で充電するか, 充電器の設置費] */
const HOME_ENV = [
  ["have", "できる（充電設備がある）", "家の電気で充電。設置費はかからない", true, 0],
  ["install", "設備を付ければできそう", "戸建て・駐車場あり。充電器の設置費 約15万円を入れて計算", true, 150000],
  ["none", "できない", "集合住宅・駐車場がないなど。外の充電スポットで計算", false, 0],
];
const homeEnvLabel = () => ({have:"できる（設備あり）", install:"設備を付ければできる", none:"できない"})[S.homeEnv] || (S.homeCharge ? "できる" : "できない");

screens.ev = () => {
  const G = GASES[S.gasKey];
  const cards = Object.entries(EVS).filter(([k,d]) => !d.custom).map(([k,d]) => `<label class="carc"><input type="radio" name="evKey" data-k="evKey" value="${k}"${S.evKey===k?" checked":""}>
    <span class="cpic">${carPic(d,56)}<span class="plugbadge">${pic("plug",22)}</span></span><span class="b"><span class="nm">${d.name}</span>${feel(d)}</span></label>`).join("");
  const custom = "";
  return header("気になるEV","home","入力 1/2") + `<main class="main">
    <section class="sec"><h2>EVを選ぶ</h2><div class="cars" role="radiogroup" aria-label="EV新車">${cards}</div>${custom}</section>
  </main>` + footer(btn("gas","次へ：使い方を入れる", !S.evKey));
};

screens.cost = () => {
  S.seenCost = true;
  return header("コスト比較","gas","結果") + `<main class="main" style="gap:16px">
    <div class="pair"><section class="pillar" id="p2" aria-labelledby="p2t"></section>
    <section class="pillar" id="p1" aria-labelledby="p1t"></section></div>
    <section class="p3">
      <div class="pillar-kick">ガソリン車とトータルで比べると</div>
      <div class="p3sl">
        ${slider("annualKm","1年の走行距離",1000,30000,500,v=>`${(+v).toLocaleString("ja-JP")}km`,"1,000km","30,000km","kmVal")}
        ${slider("years","保有する年数",1,15,1,v=>v+"年","1年","15年","yearsOut")}
      </div>
      <section class="sumtop" id="sumtop" aria-live="polite"></section>
      <svg id="chart" viewBox="0 0 520 260" width="100%" role="img" aria-label="累計コストの推移"></svg>
      <div class="legend"><span><i class="sw g"></i><span id="lgG">ガソリン車</span></span><span><i class="sw e"></i>EV</span><span>その年に売った場合の実質負担（払った額−売った額）</span></div>
      <p class="hint" id="p3note" style="margin:0"></p>
    </section>
    <section class="bnf" id="bnf" aria-labelledby="bnfT">${benefitsHtml()}</section>
    <button class="mapguide" data-go="map"><span class="mg-pic">${pic("map",56)}<span class="mg-plug">${pic("plug",26)}</span></span>
      <span class="mg-tx"><b>充電する場所は？ 地図でくわしく</b><span>街の充電スポットと、あなたの使い方だと何日に1回充電するかが分かります</span></span>
      <span class="mg-go">地図を見る${CHEV_R}</span></button>
    <div class="cond" id="cond"></div>
    <details id="more"><summary>内訳と条件を詳しく見る</summary><div class="body" style="gap:20px">
      <section class="sec"><h2 id="tblTitle">内訳</h2><div class="tablewrap"><table class="num"><thead><tr><th>項目</th><th class="g" id="thG">ガソリン車</th><th class="e">EV</th><th>差</th></tr></thead><tbody id="tbody"></tbody></table></div></section>
      <section class="sec"><h2>計算の詳細</h2><div id="calcBox"></div></section>
      <section class="sec"><h2>充電の頻度（目安）</h2><div class="kv" id="freq"></div><p class="hint" id="freqNote"></p></section>
      <section class="sec"><h2>売却時の残価による違い</h2><p class="hint" id="resNote" style="margin:0"></p><div class="tablewrap"><table class="num"><thead><tr><th>シナリオ</th><th class="g">比べる車の残価</th><th class="e">EV残価</th><th>総額の差</th></tr></thead><tbody id="scBody"></tbody></table></div></section>
    </div></details>
    <details id="prices"><summary>料金を変更する・詳しい設定</summary><div class="body">
      <p class="hint" style="margin:0">電気代・メンテ代などの単価や、実燃費の係数を変えられます。分からなければそのままで大丈夫です。</p>
      ${elecPlanHtml()}
      ${legacyCoefHtml()}
      <label class="chk"><input type="checkbox" data-k="homeCharge"${S.homeCharge?" checked":""}>自宅で充電できる</label>
      <div id="shareWrap"${S.homeCharge?"":" hidden"}>${slider("homeShare","自宅で充電する割合",0,100,5,v=>v+"%","すべて外で","すべて自宅","shareOut")}</div>
      <div class="row2">
      ${numIn("pGas","ガソリン（円/L）",1)}
      ${numIn("pPub","公共充電（円/kWh換算）",1)}${numIn("charger","充電器の設置費（円）",10000)}
      ${numIn("mGas","メンテ・車検 ガソリン車（円/年）",1000)}${numIn("mEv","メンテ・車検 EV（円/年）",1000)}
      ${numIn("insGas","保険 ガソリン車（円/年）",1000)}${numIn("insEv","保険 EV（円/年）",1000)}
      ${numIn("rGas","実燃費／カタログ（カタログ燃費に掛ける）",0.05)}
      ${numIn("usable","日常で使う充電幅（%）",5)}
      <label class="f">残価シナリオ<select data-k="scen">${["hi","mid","lo"].map(s=>`<option value="${s}"${S.scen===s?" selected":""}>${SCEN_LABEL[s]}</option>`).join("")}</select></label>
    </div></div></details>
  </main>` + `<footer class="ft ft2">
      <button class="btn" data-go="memo"><span class="b-t">相談メモを作る</span><span class="b-s">お店で見せる1枚</span></button>
      <button class="btn rentbtn" data-act="rentalGo"><span class="b-t">${pic("key",22)}レンタカーを予約</span><span class="b-s">${esc((EVS[S.evKey]?.name||"EV").split("（")[0])}に乗ってみる</span></button>
    </footer>`;
};

/* 補助金の受付期限（次世代自動車振興センターの発表。cars.js の SUBSIDY） */
function subsidyBox(){
  const st = subsidyStatus();
  const main = st.state==="open"||st.state==="near" ? `${SUBSIDY.endText}まで（見込み）・あと約${st.days}日` : st.text;
  return `<div class="deadline ${st.state}"><b>${pic("hourglass",24)}補助金の受付期限</b><span>${main}</span>
    ${st.state==="closed" ? "" : `<span class="dl-sub">登録から1か月以内に申請。納車が間に合うか確認を（${jpDate(SUBSIDY.noticeDate)}発表）</span>`}
    <a href="${SUBSIDY.url}" target="_blank" rel="noopener">最新の情報を見る（次世代自動車振興センター）</a></div>`;
}

/* 横棒1本（①②で共通） */
function barRow(label, value, pct, color, opts={}){
  const hatch = opts.hatchPct ? `<span class="hatch" style="left:${pct}%;width:${opts.hatchPct}%"></span><span class="subtag" style="left:min(${pct}%, calc(100% - 7em))">${opts.hatchLabel}</span>` : "";
  return `<div class="br${opts.big?" big":""}"><span class="lb"${opts.big?' style="color:var(--ev);font-weight:700"':""}>${label}</span>
    <span class="tr"><span class="fill" style="width:${pct}%;background:${color}"></span>${hatch}</span>
    <span class="v num"${opts.vColor?` style="color:${opts.vColor}"`:""}>${value}</span></div>`;
}
const man0 = v => `${Math.round(Math.abs(v)/10000).toLocaleString("ja-JP")}万円`;
const yen100 = v => `${(Math.round(Math.abs(v)/100)*100).toLocaleString("ja-JP")}円`;

screens.cost.update = () => {
  const r = calc(); if(!r) return;
  const share = S.homeCharge ? Math.round(n("homeShare")) : 0;
  const km = Math.round(r.km);
  const rv = rivalShort();
  const drTxt = r.drive ? `<br><span style="color:var(--ev);font-weight:700">電費：今日の走り（${r.drive.kmPerKwh.toFixed(1)}km/kWh）</span> <button class="lk" data-act="driveOff" style="min-height:32px;margin:0;padding:0 6px;font-size:14px">カタログ値に戻す</button>` : "";
  document.getElementById("cond").innerHTML = `<div><b>${r.E.name} と ${gLabel(r.G)}</b><br>年${km.toLocaleString("ja-JP")}km・${r.N}年・${S.homeCharge?`自宅充電${share}%`:"自宅充電なし"}${drTxt}</div><span style="display:flex;flex-direction:column;gap:4px"><button class="lk" data-go="gas" style="margin:0;white-space:nowrap">条件を変える</button><button class="lk" data-act="openPrices" style="margin:0;white-space:nowrap">料金を変更する</button><button class="lk" data-act="openCalc" style="margin:0;white-space:nowrap">計算の詳細を見る</button></span>`;
  document.getElementById("lgG").textContent = gLabel(r.G);
  document.getElementById("thG").textContent = rv;

  /* 結論（一番上） */
  const runDiff = r.gAnnual - r.eAnnual;
  const cheaperFrom = cheaperText(r);
  const claw = r.N < SUBSIDY_HOLD_YEARS && r.subTotal > 0;
  document.getElementById("sumtop").innerHTML = `
    ${r.diff < 0
      ? `<div class="st-big">${r.N}年で <span class="who ev">EV</span> が<br><em class="num">約${man(-r.diff)}</em> 安い</div>`
      : `<div class="st-big bad">${r.N}年で <span class="who gas">${rv}</span> が<br><em class="num">約${man(r.diff)}</em> 安い</div>`}
    <div class="st-month">${monthText(r)}</div>
    <div class="st-grid">
      <div><span>${pic("plug",20)} 維持費/年</span><b class="num">${runDiff>=0?"−":"+"}${man(Math.abs(runDiff))}</b></div>
      <div><span>${pic("tag",20)} 補助金</span><b class="num">${r.subTotal>0?`最大−${man0(r.subTotal)}`:"―"}</b></div>
      <div><span>${pic("hourglass",20)} ${rv}より安くなるのは</span><b class="num">${cheaperFrom}</b></div>
    </div>
    ${claw ? `<div class="st-warn" role="note"><b>${r.N}年で手放す場合の注意</b>補助金を受けた車を${SUBSIDY_HOLD_YEARS}年より前に手放すと、補助金の一部を返す必要がある場合があります。上の金額には含めていません。</div>` : ""}`;

  /* 買うとき：補助金（国＋市町） */
  const LS = r.local, L = LS.L;
  const sub = r.subTotal, eList = r.ePrice, eReal = r.ePrice - sub, gP = r.gPrice;
  const maxP = Math.max(eList, gP, 1), pc = v => Math.max(0, v / maxP * 100);
  const st = subsidyStatus();
  const LBL = window.LOCAL_STATUS_LABEL || {};
  const optLabel = x => x.status==="none" ? "補助なし" : x.status==="check" ? "確認中" : `${man0(x.amount)}・${LBL[x.status]||""}`;
  const cityOpts = `<option value=""${!S.city?" selected":""}>選んでください</option>` + (window.LOCAL_SUBSIDY||[]).map(x => `<option value="${x.id}"${x.id===S.city?" selected":""}>${x.name}（${optLabel(x)}）</option>`).join("");
  const isCheck = L && L.status === "check";
  const town = L && L.name.endsWith("町") ? "町" : "市";
  const localAmt = !L ? "―" : L.status==="none" ? "補助なし" : isCheck ? "―" : LS.shown ? `<small>最大</small>−${man0(LS.shown)}` : "―";
  const jpMD = d => { const m = String(d||"").match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${+m[1]}年${+m[2]}月${+m[3]}日` : ""; };
  const notCounted = !L ? "" : L.status==="soon" ? "予算の残りが少ないため、計算には入れていません"
    : L.status==="closed" ? "受付が終わっているため、計算には入れていません"
    : isCheck && L.amount ? `参考：${man0(L.amount)}（以前の年度の金額）。今年度の金額を確認できるまで、計算には入れていません` : "";
  /* 国の補助金：登録の時期で金額が変わる（2027年1月から減額） */
  const ED = EVS[S.evKey] || {}, aDec = subDec(ED), a27 = sub2027(ED), per = subPeriod();
  const twoPeriods = !SUBSIDY.closed && !afterCut() && aDec > 0 && aDec !== a27;
  const p1title = sub > 0
    ? `<h2 class="ttl" id="p1t">補助金で<br><span class="nw">最大</span> <em class="num">${man0(sub)}</em> <span class="nw">安く買える</span></h2>
       ${twoPeriods ? `<p class="p1sub">${per==="2027" ? `12月までに登録できれば <b class="num">最大${man0(aDec + LS.counted)}</b>` : `1月以降の登録だと <b class="num">最大${man0(a27 + LS.counted)}</b>`}</p>` : ""}`
    : p1NoSub(L, LS);
  const natDeadline = SUBSIDY.closed ? st.text
    : st.state==="over" ? st.text
    : `受付終了の見込み：${SUBSIDY.endText}（予算がなくなりしだい終了）`;
  document.getElementById("p1").innerHTML = `<span class="pillpic">${pic("tag",72)}</span><div class="kick">買うとき</div>${p1title}
    <label class="cityrow"><span>${pic("pin",22)}お住まいの市町</span><select data-k="city" aria-label="お住まいの市町"${!S.city?' class="empty"':""}>${cityOpts}</select></label>
    <div class="subrows">
      <div class="subrow"><div class="sr-h"><b>国のCEV補助金</b><span class="sbadge ${SUBSIDY.closed?"closed":st.state==="near"||st.state==="now"?"soon":"open"}">${SUBSIDY.closed?"受付終了":"受付中"}</span><em class="num">${r.E.sub>0?`<small>最大</small>−${man0(r.E.sub)}`:"―"}</em></div>
        ${twoPeriods ? `<div class="subper" role="group" aria-label="車を登録する時期（押した方で計算します）">
          <button type="button" class="per" aria-pressed="${per==="dec"}" data-act="subPer:dec"><span>2026年12月までに登録</span><b class="num">最大${man0(aDec)}</b></button>
          <button type="button" class="per" aria-pressed="${per==="2027"}" data-act="subPer:2027"><span>2027年1月以降に登録</span><b class="num">最大${man0(a27)}</b></button>
        </div>
        <div class="sr-n">1月から <b>${man0(aDec - a27)}</b> 減ります。押した方の金額で計算しています（最初は1月以降の金額）。</div>` : ""}
        <div class="sr-d">${pic("hourglass",18)}<span>${natDeadline}</span></div>
        ${SUBSIDY.closed ? "" : `<div class="sr-d">${pic("check",18)}<span>申請の最終締切：${jpDate(SUBSIDY.finalDeadline)}（登録から1か月以内に申請）</span></div>`}</div>
      ${L ? `<div class="subrow"><div class="sr-h"><b>${L.name}の補助金</b><span class="sbadge ${L.status}">${LBL[L.status]||""}</span><em class="num${LS.shown&&!LS.counted&&!isCheck?" off":""}${!LS.shown||isCheck?" na":""}">${localAmt}</em></div>
        ${L.status!=="none" && L.until && L.until!=="―" ? `<div class="sr-d">${pic("hourglass",18)}<span>${esc(L.until)}</span></div>` : ""}
        ${L.note ? `<div class="sr-n">${esc(L.note)}</div>` : ""}
        ${notCounted ? `<div class="sr-n warn">${notCounted}</div>` : ""}
        ${L.checked ? `<div class="sr-d">${pic("check",18)}<span>${jpMD(L.checked)}に${town}のページで確認${L.pageUpdated?`（ページの更新日：${jpMD(L.pageUpdated)}）`:""}</span></div>` : ""}
        ${L.url?`<a class="sr-l" href="${L.url}" target="_blank" rel="noopener">${L.name}のページで確かめる</a>`:""}</div>`
      : `<div class="subrow"><div class="sr-h"><b>市町の補助金</b><span class="sbadge unset">未選択</span><em class="num na">―</em></div><div class="sr-n">上の「お住まいの市町」を選ぶと、その市町の補助金の金額と受付の状況を出します。</div></div>`}
      ${nextSubsidyHtml(r, LS)}
    </div>
    <div class="bars">
      ${barRow("車両価格", man0(eList), pc(eReal), "var(--evl)", sub>0?{hatchPct:pc(sub), hatchLabel:`補助金 最大−${man0(sub)}`}:{})}
      ${barRow("実質の価格", man0(eReal), pc(eReal), "var(--ev)", {big:true})}
      ${barRow(rv, man0(gP), pc(gP), "var(--gas)", {vColor:"var(--gas)"})}
    </div>
    ${SUBSIDY.closed ? "" : `<button type="button" class="subtomemo" data-act="subToMemo">${pic("memo",24)}<span><b>補助金に間に合うか、お店で聞く</b><small>納車の時期を「聞きたいこと」に入れて相談メモを作ります</small></span>${CHEV_R}</button>`}
    <details class="mini"><summary>補助金について</summary><p class="hint" style="margin:0">${subsidyNote()}　金額は登録した日で決まります（2026年12月31日までの登録と、2027年1月1日以降の登録で金額が違います）。登録から1か月以内に申請。申請の最終締切は${jpDate(SUBSIDY.finalDeadline)}ですが、予算がなくなるとその前に終わります。補助金を受けた車は、${SUBSIDY_HOLD_YEARS}年より前に手放すと一部を返す必要がある場合があります。市町の補助は${jpDate(window.LOCAL_SUBSIDY_CHECKED||"2026-10-18")}時点で各市町のページを確認したもの。 <a href="${SUBSIDY.url}" target="_blank" rel="noopener">国の補助金の最新情報</a></p></details>`;

  /* 乗るとき：100円で走れる距離 → ランニングコスト（1年あたり） */
  const gParts = [r.gasEnergy, r.G.tax+r.G.wt, n("mGas"), n("insGas")];
  const eParts = [r.evEnergy, r.E.tax+r.E.wt, n("mEv"), n("insEv")];
  const gM = gParts.reduce((a,b)=>a+b,0), eM = eParts.reduce((a,b)=>a+b,0), dM = gM - eM;
  const maxM = Math.max(gM, eM, 1);
  const RC = [["燃料・電気代",null],["税金","var(--rc2)"],["メンテ・車検","var(--rc3)"],["保険","var(--rc4)"]];
  const stack = (parts, main) => `<span class="stk">${parts.map((v,k)=>`<i style="width:${v/maxM*100}%;background:${k===0?main:RC[k][1]}"></i>`).join("")}</span>`;
  const yen1000 = v => `${(Math.round(Math.abs(v)/1000)*1000).toLocaleString("ja-JP")}円`;
  const diffRow = (label, k, note) => { const d = gParts[k]-eParts[k]; return `<div class="rcd"><span>${label}</span><b class="num">${Math.abs(d)<500?"ほぼ同じ":`年 ${d>0?"−":"+"}${yen1000(d)}`}</b>${note?`<small>${note}</small>`:""}</div>`; };
  /* 2本の道路は、長さ・スタート位置・縮尺をそろえる（長い方の距離＝道路の右端）。走った部分の色と車の位置で差を見せる */
  const kmax = Math.max(r.k100g, r.k100a, 1);
  const road = (cls, img, label, v) => `<div class="road ${cls}"><div class="rd-l">${pic(img,26)}<span>${label}</span></div>
      <div class="rd-track" role="img" aria-label="${label}：100円で${v.toFixed(1)}km"><span class="rd-fill" style="width:${Math.max(v/kmax*100, 4)}%"><span class="rd-car">${pic("car",34)}</span></span></div>
      <div class="rd-v"><b class="num">${v.toFixed(1)}</b><span>km</span></div></div>`;
  const ratio = Math.max(r.k100g, r.k100a) / Math.max(Math.min(r.k100g, r.k100a), 0.1);
  document.getElementById("p2").innerHTML = `<span class="pillpic">${pic("plug",64)}</span><div class="kick">乗るとき</div>
    <h2 class="ttl rcttl" id="p2t"><span class="rc-l1">年間の維持費</span><span class="rc-l2"><em class="num">約${man(Math.abs(dM))}</em>${dM >= 0 ? "安い" : "高い"}</span></h2>
    <div class="bars">
      <div class="br"><span class="lb">${pic("fuel",26)}<span>${rv}</span></span>${stack(gParts,"var(--ev)")}<span class="v num" style="color:var(--gas)">年${man(gM)}</span></div>
      <div class="br big"><span class="lb" style="color:var(--ev);font-weight:700">${pic("plug",26)}<span>EV</span></span>${stack(eParts,"var(--ev)")}<span class="v num">年${man(eM)}</span></div>
    </div>
    <div class="rclg">${RC.map(([l,c],k)=>`<span><i style="background:${k===0?"var(--ev)":c}"></i>${l}</span>`).join("")}</div>
    <div class="rcds">
      ${diffRow("燃料・電気代",0)}
      ${diffRow("税金",1)}
      ${diffRow("メンテ・車検",2)}
      ${diffRow("保険",3)}
    </div>
    <div class="k100hero">
      <h2 class="k100h">${pic("coin",34)}100円で走れる距離</h2>
      <div class="roads">
        ${road("g","fuel",rv,r.k100g)}
        ${road("e","plug","EV",r.k100a)}
      </div>
      ${ratio >= 1.05 ? `<p class="rd-ratio">${r.k100a >= r.k100g ? "EV" : rv}の方が、約${ratio.toFixed(1)}倍の距離を走れます</p>` : ""}
    </div>
    <p class="note">※ 年${km.toLocaleString("ja-JP")}km・${S.homeCharge?`自宅で充電${Math.round(n("homeShare"))}%`:"外で充電"}・ガソリン${n("pGas")}円/Lで計算。燃費・電費は実際に走るときの目安${r.drive?"（電費は今日の走りから）":""}、メンテ・保険も目安です。くわしくは下の「内訳と条件」</p>`;

  /* ③ 合わせると（見出しは上の sumtop） */
  document.getElementById("p3note").textContent = `${r.charger?`充電器の設置費${man(r.charger)}・`:""}税・メンテナンス・保険・売るときの価値（残価）を含めた実質負担で計算。「${rv}より安くなるのは」も同じ計算です`;
  document.getElementById("resNote").textContent = `残価＝車両価格（補助金を引く前）×（1−年率）^年数。年率はガソリン車 ${DEP.gas.hi*100}/${DEP.gas.mid*100}/${DEP.gas.lo*100}%、EV ${DEP.ev.hi*100}/${DEP.ev.mid*100}/${DEP.ev.lo*100}%（高め/中間/低め）。EVは中古の値段が下がりやすい傾向を入れた目安です。`;
  document.getElementById("yearsOut").textContent = r.N+"年";
  document.getElementById("kmVal").textContent = `${Math.round(r.km).toLocaleString("ja-JP")}km`;

  /* 詳しく */
  document.getElementById("tblTitle").textContent = `内訳（${r.N}年）`;
  const rows = [
    ["車両価格",r.gPrice,r.ePrice],["補助金（国）",0,-r.E.sub],["補助金（市町）",0,-r.local.counted],["購入時の税・諸費用",n("gasFees"),n("evFees")],["充電器の設置費",0,r.charger],
    ["燃料・電気代",r.gasEnergy*r.N,r.evEnergy*r.N],["自動車税・重量税",(r.G.tax+r.G.wt)*r.N,(r.E.tax+r.E.wt)*r.N],
    ["メンテナンス",n("mGas")*r.N,n("mEv")*r.N],["保険",n("insGas")*r.N,n("insEv")*r.N],[`売却時の残価（年${Math.round(DEP.gas[S.scen]*100)}%／${Math.round(DEP.ev[S.scen]*100)}%ずつ下がる）`,-r.gRes,-r.eRes]];
  document.getElementById("tbody").innerHTML = rows.map(([l,g,e])=>`<tr><td>${l}</td><td class="g">${yen(g)}</td><td class="e">${yen(e)}</td><td>${sman(e-g)}</td></tr>`).join("")
    + `<tr class="total"><td>合計</td><td class="g">${yen(r.gTotal)}</td><td class="e">${yen(r.eTotal)}</td><td>${sman(r.diff)}</td></tr>`;
  document.getElementById("freq").innerHTML =
    `<div class="c"><span class="l">春（5月）</span><span class="v num" style="font-size:15px">${r.fq.mid}</span></div>`+
    `<div class="c"><span class="l">夏（8月）</span><span class="v num" style="font-size:15px">${r.fq.sum}</span></div>`+
    `<div class="c" style="grid-column:1/-1"><span class="l">冬（1月）</span><span class="v num" style="font-size:15px">${r.fq.win}</span></div>`;
  document.getElementById("freqNote").textContent = `1回の充電で走る目安：5月 約${Math.round(r.rangeMid)}km／1月 約${Math.round(r.rangeWin)}km。推定航続距離（カタログの一充電走行距離×その月の総合電費係数）のうち、電池の${Math.round(r.usable*100)}%を使う想定です。代表月での目安で、季節の平均ではありません。電池の残りの実測値ではありません。`;
  document.getElementById("calcBox").innerHTML = calcDetailHtml(r);
  document.getElementById("scBody").innerHTML = r.scen.map(x=>`<tr><td>${SCEN_LABEL[x.s]}${x.s===S.scen?"（選択中）":""}</td><td class="g">${yen(x.gr)}</td><td class="e">${yen(x.er)}</td><td>${sman(x.d)}</td></tr>`).join("");
  drawChart(r);
  bnfSync();
};

/* 使える補助金が0円のときの見出し。「市町が未選択」「対象の補助がないと確認済み」「情報が未確認」を分ける */
function p1NoSub(L, LS){
  const h = (t, sub) => `<h2 class="ttl" id="p1t">${t}</h2>${sub ? `<p class="p1sub">${sub}</p>` : ""}`;
  const nat = SUBSIDY.closed ? "国の補助金は受付が終わっています。" : "";
  if (!L) return h(`お住まいの市町を<br>教えてください`, `${nat}市町によっては、EVを買うときの補助金があります。下で選んでください。`);
  if (L.status === "check") return h(`${esc(L.name)}の補助金は<br>確認中です`, `今年度の内容をまだ確認できていないため、計算には入れていません。${nat}`);
  if (L.status === "soon") return h(`${esc(L.name)}の補助金は<br>残りわずかです`, `受付が終わるおそれがあるため、計算には入れていません。${nat}`);
  if (L.status === "none") return h(`いま使える補助金は<br>ありません`, `${nat}${esc(L.name)}には、EVを買うときの補助がないことを確認しています。`);
  if (L.status === "closed") return h(`いま使える補助金は<br>ありません`, `${nat}${esc(L.name)}の補助金も受付が終わっています。`);
  return h(`いま使える補助金は<br>ありません`, nat);
}

/* 国の補助金の次回の制度。いまの制度が受付終了のときに出す。
   公式発表があれば、その金額で「次回の対象条件を満たす場合」の価格を、いまの価格とは別に出す。
   発表がなければ「未発表」。仮の補助額を入れたときは「仮定の試算」として分けて出す */
function nextSubsidyHtml(r, LS){
  if (!SUBSIDY.closed) return "";
  const X = NEXT_SUBSIDY, now = r.ePrice - r.subTotal;
  const official = X.status === "announced" ? (X.amounts?.[S.evKey] || 0) : 0;
  const assume = Math.max(0, Math.round(n("subAssume") * 10000));
  const priceRow = (label, amount, cls) => `<div class="nx-row ${cls}"><span>${label}</span><b class="num">約${man0(now - amount)}</b><small>補助金 −${man0(amount)}／いまの実質価格は約${man0(now)}</small></div>`;
  return `<div class="subrow nx"><div class="sr-h"><b>次回の国の補助金</b><span class="sbadge ${X.status === "announced" ? "open" : "check"}">${X.status === "announced" ? "公式発表あり" : "未発表"}</span></div>
    ${X.status === "announced"
      ? `<div class="sr-n">${esc(X.name)}：${esc(X.period)}${official ? "" : "。この車の金額は発表に見当たりません"}</div>
         ${official ? priceRow("次回の対象条件を満たす場合の実質価格", official, "off") : ""}`
      : `<div class="sr-n">次回の実施や金額は、まだ公式に発表されていません（${jpDate(X.checked)}に確認）。発表があれば、ここに対象の時期・金額を出します。</div>`}
    <label class="nx-in">仮の補助額で比べる（万円）<input type="number" inputmode="numeric" min="0" step="1" data-chg="subAssume" value="${esc(String(S.subAssume ?? ""))}"></label>
    ${assume > 0 ? priceRow("仮定の試算（確定した価格ではありません）", assume, "assume") : ""}
    <a class="sr-l" href="${X.url}" target="_blank" rel="noopener">次世代自動車振興センターで確かめる</a></div>`;
}

/* 月あたりの差：差額 ÷ 保有年数 ÷ 12 を100円単位に丸める。どちらが安くても同じ書き方・見た目 */
function monthText(r){
  const m = Math.round(Math.abs(r.diff) / r.N / 12 / 100) * 100;
  if (m === 0) return "月あたりの差は、ほとんどありません";
  return `${r.diff < 0 ? "EV" : rivalShort()}の方が月あたり<span class="nw"><b class="num">約${m.toLocaleString("ja-JP")}円</b>安い</span>`;
}


screens.total = () => {
  const r = doneB() ? calc() : null;
  const tileB = r ? `<div class="tile"><div class="h">${pic("coin",32)}<span class="ht">コスト</span></div>
      <div class="big num" style="color:${r.diff<0?"var(--ev)":"var(--gas)"}">${r.diff<0?`${r.N}年で EVが ${man(-r.diff)} 安い`:`${r.N}年で ${rivalShort()}が ${man(r.diff)} 安い`}</div>
      <div class="badges" style="font-size:14px">${r.E.sub>0?`<span class="bdg ok">補助金 −${Math.round(r.E.sub/10000)}万円</span>`:""}${r.gAnnual>r.eAnnual?`<span class="bdg ok">維持費 年約${man(r.gAnnual-r.eAnnual)}安い</span>`:""}</div>
      <div class="s">${gLabel(r.G)}との比較・逆転：${r.cross}</div>
      <div class="links"><button class="lk" data-go="cost">詳しく見る</button><button class="lk" data-go="gas">条件を変える</button></div></div>`
    : `<div class="tile"><div class="h">${pic("coin",32)}<span class="ht">コスト</span></div><div class="big">まだ入力されていません</div><div class="links"><button class="lk" data-go="gas">車両を選んで比較する</button></div></div>`;
  const stubTile = (l,t,to1,to2) => `<div class="tile"><div class="h"><span class="lt">${l}</span><span class="ht">${t}</span><span class="pill soon">準備中</span></div><div class="s">この項目の結果は今後表示されます</div><div class="links"><button class="lk" data-go="${to1}">結果を見る</button><button class="lk" data-go="${to2}">入力する</button></div></div>`;
  const E = evCar();
  return header("診断結果","home","トータル") + `<main class="main">
    <div style="display:flex;flex-direction:column;gap:4px"><span class="hint">あなたが選んだEV</span><h2 style="font-size:24px">${E?E.name:"未選択"}</h2></div>
    <div class="tiles">${tileB}
    ${tileC()}
    ${tileA()}</div>
  </main>` + footer(btn("memo","相談メモを作る"), btn2("rental","このEVを1日試してみる"));
};

const stub = (title,back,tag,heading,items,next) => () => header(title,back,tag) + `<main class="main">
  <div class="stub"><span class="pill soon" style="align-self:flex-start">準備中</span><h2>${heading}</h2><ul>${items.map(i=>`<li>${i}</li>`).join("")}</ul></div>
</main>` + footer(...next);
screens.rental = () => { const E=evCar(); return header("EVレンタカー","cost","予約") + `<main class="main">
  <div class="hero"><h1>数字の次は、<br>乗り心地を確かめる</h1><p>静かさや加速は、乗ってみるのが一番です。</p></div>
  <div class="stub"><h2>${E?E.name:"選んだEV"} を予約</h2><ul><li>${RENTAL.shop}で借りて、同じ店舗に返す</li><li>${RENTAL.note}</li><li>予約はEVレンタカーアプリで行います（新しいタブで開きます）</li></ul></div>
</main>` + footer(`<button class="btn" data-act="rentalGo">レンタカーアプリを開く</button>`, btn2("cost","シミュレーション結果に戻る")); };
screens.share = () => header("結果を共有","memo","共有") + `<main class="main"><div class="stub"><span class="pill soon" style="align-self:flex-start">準備中</span><h2>家族に見せる1枚サマリー</h2><ul><li>節約額・行ける範囲・おすすめ車種を1枚に</li><li>リンクを送ると同じ結果を開ける</li></ul></div></main>` + footer(btn2("total","診断結果に戻る"));

/* =========================================================
   グラフ
   ========================================================= */
function drawChart(r){
  const svg = document.getElementById("chart"); if(!svg) return;
  const W=520,H=260,L=56,R=96,T=24,B=34, N=r.N;
  const cs = getComputedStyle(document.documentElement), c = k => cs.getPropertyValue(k).trim();
  /* 線は「その年に売った場合の実質負担」。総額・「安くなるのは」と同じ計算 */
  const t0 = N===1 ? 0.5 : 1, t1 = N===1 ? 1.5 : N;
  const ts = []; for (let k=0;k<=40;k++) ts.push(1 + (N-1)*k/40);
  const g = ts.map(r.gNetAt), e = ts.map(r.eNetAt);
  const fg = r.gTotal, fe = r.eTotal;
  const top=Math.ceil(Math.max(...g,...e)/1e6)*1e6||1e6, bot=Math.floor(Math.min(0,...g,...e)/1e6)*1e6;
  const x=t=>L+(W-L-R)*(t-t0)/(t1-t0), y=v=>T+(H-T-B)*(1-(v-bot)/(top-bot));
  const step=(top-bot)>6e6?2e6:1e6; let s="";
  for(let v=bot;v<=top+1;v+=step){ s+=`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="${c("--line")}"/><text x="${L-6}" y="${y(v)+4}" font-size="11" fill="${c("--sub")}" text-anchor="end">${v/10000}万</text>`; }
  for(let i=1;i<=N;i++) if (N<=8 || i===1 || i%2===0) s+=`<text x="${x(i)}" y="${H-B+18}" font-size="11" fill="${c("--sub")}" text-anchor="middle">${i}年</text>`;
  const p=a=>a.map((v,i)=>`${i?"L":"M"}${x(ts[i]).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  if (N>1) s+=`<path d="${p(g)}" fill="none" stroke="${c("--gas")}" stroke-width="2.5" stroke-dasharray="7 5"/><path d="${p(e)}" fill="none" stroke="${c("--ev")}" stroke-width="3.5"/>`;
  // 最終年の数字。2つが近いときは、文字が重ならないよう上下にずらす
  const ends = [{b:fg, k:"--gas", t:"ガソリン"}, {b:fe, k:"--ev", t:"EV"}].map(o => ({...o, ty:y(o.b)}));
  const GAP = 30;
  if (Math.abs(ends[0].ty - ends[1].ty) < GAP) {
    const [hi, lo] = ends[0].ty <= ends[1].ty ? [ends[0], ends[1]] : [ends[1], ends[0]];
    const mid = (hi.ty + lo.ty) / 2; hi.ty = mid - GAP/2; lo.ty = mid + GAP/2;
  }
  ends.forEach(o => { const px = x(N), lx = px + 14;
    s+=`<circle cx="${px}" cy="${y(o.b)}" r="4.5" fill="${c(o.k)}"/>`;
    if (Math.abs(o.ty - y(o.b)) > 1) s+=`<line x1="${px+5}" y1="${y(o.b)}" x2="${lx-2}" y2="${o.ty}" stroke="${c(o.k)}" stroke-width="1"/>`;
    s+=`<text x="${lx}" y="${o.ty-2}" font-size="10" fill="${c(o.k)}">${o.t}</text><text x="${lx}" y="${o.ty+11}" font-size="12" font-weight="700" fill="${c(o.k)}">${man(o.b)}</text>`; });
  if(r.crossT!==null && r.crossT>1.05 && r.crossT<=N){ const v=r.gNetAt(r.crossT), cx=x(r.crossT);
    s+=`<circle cx="${cx}" cy="${y(v)}" r="6" fill="${c("--panel")}" stroke="${c("--ink")}" stroke-width="2"/><text x="${cx}" y="${Math.max(14, y(v)-14)}" font-size="12" font-weight="700" fill="${c("--ink")}" text-anchor="${cx > W-R-50 ? "end" : cx < L+50 ? "start" : "middle"}">約${r.crossT.toFixed(1)}年で逆転</text>`; }
  svg.innerHTML=s;
}

/* =========================================================
   ルーティングとイベント
   ========================================================= */
const app = document.getElementById("app");
let current = "home";
const WIDE = ["cost","memo","total"];   // PCで横に広げる画面（商談用）
function render(keepScroll){
  const y = window.scrollY;
  const [path, query] = location.hash.replace(/^#\/?/,"").split("?");
  if (query && typeof restoreFromLink === "function" && restoreFromLink(query)) { history.replaceState(null, "", "#/"+(path||"memo")); }
  const route = path || "home";
  current = screens[route] ? route : "home";
  if (WIDE.includes(current)) app.dataset.wide = ""; else delete app.dataset.wide;
  destroyMaps();
  app.innerHTML = screens[current]();
  screens[current].update?.();
  window.scrollTo(0, keepScroll ? y : 0);
  if(!keepScroll){ const h = app.querySelector(".ttl"); document.title = (h?h.textContent+"｜":"") + "EV Life Simulator"; }
}
function go(to){
  if(to==="rental-go"){ return; }
  if(to==="rental" && RENTAL.url){ ACT.rentalGo(); return; }   // レンタカーはチームのアプリを新しいタブで開く
  if(("#/"+to)===location.hash) render(false); else location.hash = "/"+to;
}
window.addEventListener("hashchange", () => render(false));
app.addEventListener("click", e => {
  const a = e.target.closest("[data-act]");
  if (a && !a.disabled) { const [name, arg] = a.dataset.act.split(":"); ACT[name]?.(arg, a); return; }
  const b = e.target.closest("[data-go]"); if(!b || b.disabled) return; go(b.dataset.go);
});
app.addEventListener("submit", e => { e.preventDefault(); const f = e.target.dataset.form; ACT[f]?.(null, e.target); });
app.addEventListener("change", e => {
  const el = e.target;
  if (el.dataset.chg) { const [name, arg] = el.dataset.chg.split(":"); ACT[name]?.(arg, el); }
});
app.addEventListener("input", e => {
  if (e.target.dataset.t) { onTripInput(e.target); return; }
  if (e.target.dataset.q) { S[e.target.dataset.q] = e.target.value; return; }
  const k = e.target.dataset.k; if(!k) return;
  S[k] = e.target.type==="checkbox" ? e.target.checked : e.target.value;
  // 表示構造が変わる入力は再描画、それ以外は結果だけ更新
  if (k==="gasKey") { S.gFe = ""; S.gFeKind = ""; }
  if (k==="gFe") S.gFeKind = S.gFe === "" ? "" : "real";   // 画面で入れた燃費は「ふだんの実燃費」
  if (k==="pHome") S.elecPlan = "custom";
  if (k==="dMonth") S.dMonthGuess = false;
  if (k==="evKey") { S.gasKey = EVS[S.evKey]?.rival || "n-one"; S.rivalType = "gas"; if (S.gFeKind !== "real") { S.gFe = ""; S.gFeKind = ""; } }   // ふだんの実燃費（本人の値）は消さない。カタログ値は比べる車が変わるので戻す
  if (["gasKey","evKey","kmMode","rivalType"].includes(k)) { if(k==="rivalType" && GASES[S.gasKey] && !GASES[S.gasKey].custom && GASES[S.gasKey].type!==S.rivalType) S.gasKey=""; render(true); return; }
  if (k==="homeCharge"){ S.homeEnv = S.homeCharge ? (S.homeEnv==="none" ? "install" : S.homeEnv) : "none"; const w=document.getElementById("shareWrap"); if(w) w.hidden=!S.homeCharge; if(current==="area"){ render(true); return; } }
  if (k==="homeShare"){ const o=document.getElementById("shareOut"); if(o) o.textContent=S.homeShare+"%"; }
  const ko = document.getElementById("kmOut"); if(ko) ko.textContent = `年間 約${Math.round(annualKm()).toLocaleString("ja-JP")}km として計算します`;
  screens[current].update?.();
});
if (window.matchMedia) window.matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => screens[current].update?.());
// 起動は js/maps.js の最後で行う
