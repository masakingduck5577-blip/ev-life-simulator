/* =========================================================
   充電スポットの一覧（都道府県ごとのファイルを、必要なときだけ読む）
   ---------------------------------------------------------
   chargers/ は ev-life-log の scripts/import-chargers.mjs で作る（元は charger-pipeline）。手で書き換えない。
     index.json            県ごとの件数と範囲
     <県>-points.json      地図に出す点（id・経度・緯度・急速か）
     <県>-details.json     施設の詳細（一覧・経路の計算・詳細の画面）
   出典：株式会社e-Mobility Power ウェブサイト／© OpenStreetMap contributors（ODbL）／位置：国土地理院。料金は載せない。

   読み込んだ県の施設は window.FACILITIES に足す。
   facilities.js（チームで確かめた施設）はそのまま残し、
   以前の栃木の一覧（facilities_official.js）と OpenStreetMap の自動の一覧（chargers.js）は、この一覧に置き換える。
   Honda Charge は公式サイトのデータの転載に許可が要るため載せない。
   ========================================================= */
window.CHG = (function () {
  const BASE = "chargers/";
  const ATTRIBUTION = "充電スポット：出典 株式会社e-Mobility Power ウェブサイト／© OpenStreetMap contributors（ODbL）／位置：国土地理院";
  let indexP = null, index = null;
  const points = {}, details = {}, loading = {};

  // 以前の一覧を外す（チームの施設は残す）
  window.FACILITIES = (window.FACILITIES || []).filter((f) => !(f.source === "osm" || f.source === "official"));

  const getJson = (name) => fetch(BASE + name).then((r) => { if (!r.ok) throw new Error(name + " " + r.status); return r.json(); });
  function loadIndex() {
    if (!indexP) indexP = getJson("index.json").then((j) => (index = j)).catch((e) => { indexP = null; throw e; });
    return indexP;
  }
  /* 箱 {south, west, north, east} と重なる県 */
  const prefsIn = (b) => (index ? index.prefectures : [])
    .filter((p) => p.bbox[0] <= b.east && p.bbox[2] >= b.west && p.bbox[1] <= b.north && p.bbox[3] >= b.south).map((p) => p.code);
  const covers = (lat, lng) => prefsIn({ south: lat, north: lat, west: lng, east: lng }).length > 0;
  function boxAround(pts, marginM) {
    if (!pts.length) return null;
    let s = 90, n = -90, w = 180, e = -180;
    pts.forEach(([la, ln]) => { s = Math.min(s, la); n = Math.max(n, la); w = Math.min(w, ln); e = Math.max(e, ln); });
    const dLat = marginM / 111000, dLng = marginM / (111000 * Math.cos(((s + n) / 2) * Math.PI / 180));
    return { south: s - dLat, north: n + dLat, west: w - dLng, east: e + dLng };
  }

  /* 詳細の1行 → シミュレーターの施設の形 */
  function toFacility(r, file) {
    return {
      id: r.id, name: r.name, lat: r.lat, lng: r.lng,
      type: r.quick ? "quick" : "normal",
      kw: r.kw ?? null, ports: r.ports ?? null, hours: r.hours ?? null,
      cat: r.category ?? null, address: r.address ?? null, network: r.network ?? null,
      highway: r.category === "SA/PA" || undefined,
      kind: r.kind, standards: r.standards ?? null, precision: r.precision ?? null, nav: r.nav ?? null, memo: r.memo ?? null,
      source: "official", sourceName: r.source, sourceUrl: r.sourceUrl || file.sourceUrl, updatedAt: r.checkedOn || "",
      pref: file.pref,
    };
  }
  /* 県の詳細を読み、FACILITIES に足す（チームの施設の近く約100mにあるものは、そちらを優先） */
  function loadDetails(code) {
    if (details[code]) return Promise.resolve(false);
    if (!loading[code]) loading[code] = getJson(code + "-details.json").then((file) => {
      details[code] = true;
      const keep = window.FACILITIES.filter((f) => f.type !== "merit");
      const near = (a, b) => Math.abs(a.lat - b.lat) * 111000 < 100 && Math.abs(a.lng - b.lng) * 90000 < 100;
      const add = file.rows.map((r) => toFacility(r, file)).filter((f) => !keep.some((o) => near(o, f)));
      window.FACILITIES = window.FACILITIES.concat(add);
      return true;
    }).finally(() => { delete loading[code]; });
    return loading[code];
  }
  /* 箱と重なる県の詳細を読む。新しく読んだら true */
  async function ensureBox(b) {
    if (!b) return false;
    await loadIndex();
    const r = await Promise.all(prefsIn(b).map(loadDetails));
    return r.some(Boolean);
  }
  /* 経路（[lat,lng] の列）のまわりを読む */
  const ensureRoute = (coords, marginM = 3000) => ensureBox(boxAround(coords, marginM)).catch(() => false);
  const ensureNear = (lat, lng, marginM) => ensureBox(boxAround([[lat, lng]], marginM)).catch(() => false);

  /* 地図に出す点（箱の中）。読み込んでいない県の点は読み込む */
  async function pointsIn(b) {
    await loadIndex();
    const codes = prefsIn(b);
    await Promise.all(codes.map((c) => points[c] ? null : getJson(c + "-points.json").then((j) => (points[c] = j.rows))));
    const out = [];
    codes.forEach((c) => points[c].forEach(([id, lng, lat, quick]) => {
      if (lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east) out.push({ id, lat, lng, type: quick ? "quick" : "normal" });
    }));
    return out;
  }
  /* id の施設の詳細を読んでから返す（id の「emp-13-…」から県が分かる。OSM の点は近くの県を読む） */
  async function find(id, lat, lng) {
    const m = /^emp-(\d\d)-/.exec(id);
    if (m) await loadDetails(m[1]); else if (lat != null) await ensureNear(lat, lng, 100);
    return window.FACILITIES.find((f) => f.id === id) || null;
  }
  const covered = () => (index ? index.prefectures.map((p) => p.pref).join("・") : "");
  return { ATTRIBUTION, loadIndex, ensureBox, ensureRoute, ensureNear, pointsIn, find, covers, covered, boxAround };
})();
