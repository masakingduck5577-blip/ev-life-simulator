/* 充電施設から地図アプリの経路画面を開く（charger-pipeline の app/nav-links.js と同じ決まり）。
   目的地は座標ではなく「施設名 住所」で渡す。住所のないもの（OpenStreetMap のテスラ）だけ座標。 */
window.NAV = (function () {
  function buildNavUrls(navQuery) {
    const isCoord = /^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(navQuery);
    const q = isCoord ? navQuery : encodeURIComponent(navQuery);
    return {
      google: `https://www.google.com/maps/dir/?api=1&destination=${q}&travelmode=driving`,
      apple: `https://maps.apple.com/directions?destination=${q}&mode=driving`,        // iOS 18.4以降
      appleLegacy: `https://maps.apple.com/?daddr=${q}&dirflg=d`,                     // それより前のiOS向け
    };
  }
  /* 目的地の文字：決まっていればそれ、なければ「施設名 住所」、住所がなければ座標 */
  function queryOf(f) {
    if (f.nav) return f.nav;
    if (f.address && !/住所なし/.test(f.address)) return `${f.name} ${f.address}`;
    return `${f.lat},${f.lng}`;
  }
  /* iPhone/iPad/Mac なら「マップ」ボタンも出す。Android等ではGoogleマップだけ */
  function showAppleMapsButton() { return /iPhone|iPad|Macintosh/.test(navigator.userAgent); }
  /* iOS 18.4未満は旧書式（判定できない場合は新書式） */
  function appleUrl(urls) {
    const m = navigator.userAgent.match(/OS (\d+)_(\d+)/);
    if (m && (Number(m[1]) < 18 || (Number(m[1]) === 18 && Number(m[2]) < 4))) return urls.appleLegacy;
    return urls.apple;
  }
  return { buildNavUrls, queryOf, showAppleMapsButton, appleUrl };
})();
