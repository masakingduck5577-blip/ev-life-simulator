/**
 * 計算のモデル（model.js）と、Web版の計算（app.js の calc）を確かめる。
 * 動かし方：node --test tests/
 * ブラウザなしで動かすため、画面の部品（document など）は空の代わりを入れる。
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(ROOT, f), 'utf8').replace(/^﻿/, '');

/** Web版のスクリプトを、ブラウザの代わりの入れ物で読み込む */
function loadWeb() {
  const el = () => ({ addEventListener() {}, dataset: {}, innerHTML: '', textContent: '', style: {}, querySelectorAll: () => [] });
  const ctx = {
    console,
    window: { addEventListener() {}, matchMedia: null, scrollTo() {} },
    document: { getElementById: el, querySelectorAll: () => [], documentElement: {}, title: '' },
    location: { hash: '', href: 'http://localhost/' },
    history: { replaceState() {} },
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    escape, unescape, URLSearchParams,
  };
  vm.createContext(ctx);
  for (const f of ['model.js', 'cars.js', 'subsidy.js', 'local-subsidy.js', 'app.js']) vm.runInContext(read(f), ctx, { filename: f });
  // memo.js の driveForCalc・restoreFromLink を使う（ACT・esc は maps.js にあるので代わりを入れる）
  vm.runInContext('var ACT = {}; var esc = (s) => String(s ?? "");', ctx);
  vm.runInContext(read('memo.js'), ctx, { filename: 'memo.js' });
  return { ctx, run: (code) => vm.runInContext(code, ctx) };
}

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} ${a} ≒ ${b}（±${eps}）`);

test('モデル：A・E・H と月別係数（照合用の丸め値）', () => {
  const { run } = loadWeb();
  const M = run('EV_MODEL');
  near(M.A, 1 / 1.15, 1e-12);
  assert.equal(M.E.length, 12);
  near(M.H, 7.763208888, 1e-8);
  const S = [0.8373, 0.8502, 0.9919, 1.0563, 1.0949, 1.082, 1.0305, 1.0305, 1.0691, 1.082, 1.0434, 0.9275];
  const F = [72.8, 73.9, 86.2, 91.8, 95.2, 94.1, 89.6, 89.6, 93.0, 94.1, 90.7, 80.6];
  S.forEach((s, i) => near(M.S[i], s, 0.00006, `${i + 1}月 S`));
  F.forEach((f, i) => near(M.F[i] * 100, f, 0.06, `${i + 1}月 F`));
  // 毎月同じ距離なら、年間の電費はカタログ比 A
  near(1200 / M.annualKwh(134, 1200), (1000 / 134) * M.A, 1e-9, '年間 km/kWh');
});

test('1. ガソリン代：実燃費15km/L → 1,133.33円、カタログ15km/L → 12.75km/L・1,333.33円（100km・170円/L）', () => {
  const { run } = loadWeb();
  run('S.evKey="n-one-e"; S.gasKey="n-one"; S.annualKm=100; S.pGas=170;');
  run('S.gFe="15"; S.gFeKind="real";');
  near(run('calc().gasEnergy'), 1133.33, 0.005, '実燃費');
  run('S.gFeKind="catalog";');
  near(run('calc().feReal'), 12.75, 1e-9);
  near(run('calc().gasEnergy'), 1333.33, 0.005, 'カタログ');
  // 燃費が分からない：比べる車のカタログ値×0.85（1回だけ）
  run('S.gFe=""; S.gFeKind="";');
  near(run('calc().feReal'), 23 * 0.85, 1e-9, 'N-ONE 23km/L');
  // 0・負は割らずに既定へ
  run('S.gFe="0";');
  near(run('calc().feReal'), 23 * 0.85, 1e-9, '0');
  run('S.gFe="-3";');
  near(run('calc().feReal'), 23 * 0.85, 1e-9, '負');
});

test('2. 自宅の電気：27・36・40円と自由入力（32.5円・0円・空欄・無効）', () => {
  const { run } = loadWeb();
  const yen = (plan, pHome) => run(`S.elecPlan=${JSON.stringify(plan)}; S.pHome=${JSON.stringify(pHome)}; homeP()*100`);
  assert.equal(yen('night', ''), 2700);
  assert.equal(yen('standard', ''), 3600);
  assert.equal(yen('high', ''), 4000);
  assert.equal(yen('custom', '32.5'), 3250);
  assert.equal(yen('custom', '0'), 0, '0円を明示');
  assert.equal(yen('custom', ''), 3600, '空欄は標準');
  assert.equal(yen('custom', '-5'), 3600, '無効は標準');
  assert.equal(run('S_DEFAULT.elecPlan'), 'standard', '新しい人の初期値');
});

test('3. INSIGHT・36円/kWh・100km：1月18.405kWh・5月14.074・8月14.954・12月16.615', () => {
  const { run } = loadWeb();
  const kwh = (m) => run(`100 * EV_MODEL.whPerKmAt(EVS.insight.wh, ${m}) / 1000`);
  const exp = { 1: [18.405, 663], 5: [14.074, 507], 8: [14.954, 538], 12: [16.615, 598] };
  for (const [m, [k, y]] of Object.entries(exp)) {
    near(kwh(m), k, 0.001, `${m}月 kWh`);
    assert.equal(Math.round(kwh(m) * 36), y, `${m}月 円`);
  }
});

test('6. INSIGHT・年1,200km（毎月100km）→ 184.92kWh。旧式（0.9と夏冬）を重ねていない', () => {
  const { run } = loadWeb();
  run('S.evKey="insight"; S.gasKey="zrv-gas"; S.annualKm=1200; S.monthKm=null; S.dUse=false;');
  near(run('calc().kWhYear'), 184.92, 0.001);
  // 旧版の係数をリンクで受け取っても、計算は変わらない
  run('restoreFromLink("d=" + b64e(JSON.stringify({cSum:0.8, cWin:0.6, rEv:0.8, evKey:"insight", gasKey:"zrv-gas", annualKm:1200})))');
  near(run('calc().kWhYear'), 184.92, 0.001, '旧係数あり');
  assert.deepEqual(JSON.parse(run('JSON.stringify(S.legacyCoef)')), { cSum: 0.8, cWin: 0.6, rEv: 0.8 }, '値は消さない');
});

test('旧リンク：燃費の種類が無い値は残して選んでもらう・自宅単価は「自分で入力」', () => {
  const { run } = loadWeb();
  run('restoreFromLink("d=" + b64e(JSON.stringify({gFe:"14", pHome:"31", evKey:"n-one-e", gasKey:"n-one"})))');
  assert.equal(run('S.gFe'), '14');
  assert.equal(run('S.gFeKind'), '');
  assert.equal(run('S.elecPlan'), 'custom');
  assert.equal(run('homeP()'), 31);
  near(run('calc().feReal'), 14 * 0.85, 1e-9, '分かるまではカタログ扱い');
});

test('今日の走り：測った月から別の月へは S の比で換算（A を重ねない）', () => {
  const { run } = loadWeb();
  run('S.evKey="n-one-e"; S.dCar="n-one-e"; S.dKm="50"; S.dSoc0="90"; S.dSoc1="70"; S.dMonth=1; S.dUse=true;');
  const r = run('driveResult()');
  const meas = 1000 / r.whMeas;
  near(1000 / r.whAt(1), meas, 1e-9, '同じ月');
  near(1000 / r.whAt(5), (meas * run('EV_MODEL.S[4]')) / run('EV_MODEL.S[0]'), 1e-9, '5月');
});
