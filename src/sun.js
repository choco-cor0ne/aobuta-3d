// 日時から太陽の方向を求める（低精度の天文暦式。誤差は角度で 0.01° 程度）
// 参考: Astronomical Almanac の "Low precision formulas for the Sun"

const DEG = Math.PI / 180;

/**
 * 太陽の赤経・赤緯と、グリニッジ恒星時を返す
 * @param {Date} date
 */
function solarCoordinates(date) {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const n = jd - 2451545.0;
  const L = (280.460 + 0.9856474 * n) % 360;
  const g = ((357.528 + 0.9856003 * n) % 360) * DEG;
  const lambda = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * DEG;
  const eps = (23.439 - 0.0000004 * n) * DEG;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda));
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const gmst = ((280.46061837 + 360.98564736629 * n) % 360) * DEG;
  return { ra, dec, gmst };
}

/**
 * 地心直交座標系 (GOCS = ECEF) での太陽方向の単位ベクトル
 * @param {Date} date
 * @returns {[number, number, number]}
 */
export function sunDirectionGocs(date) {
  const { ra, dec, gmst } = solarCoordinates(date);
  const lon = ra - gmst; // 太陽直下点の経度
  return [Math.cos(dec) * Math.cos(lon), Math.cos(dec) * Math.sin(lon), Math.sin(dec)];
}

/** 日本時間の年月日と分から Date を作る */
export function jstDate(ymd, minutes) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, minutes) - 9 * 3600 * 1000);
}

/** グリニッジ平均恒星時 [deg] */
export function gmstDegree(date) {
  return (((solarCoordinates(date).gmst / DEG) % 360) + 360) % 360;
}

/**
 * 月の赤経・赤緯（地心。低精度の天文暦式で誤差は 0.3° 程度）
 * 参考: Astronomical Almanac の "Low precision formulas for the Moon"
 */
function lunarCoordinates(date) {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const T = (jd - 2451545.0) / 36525;
  const s = (a, b) => Math.sin((a + b * T) * DEG);
  const lambda = (218.32 + 481267.881 * T
    + 6.29 * s(135.0, 477198.87) - 1.27 * s(259.3, -413335.36)
    + 0.66 * s(235.7, 890534.22) + 0.21 * s(269.9, 954397.74)
    - 0.19 * s(357.5, 35999.05) - 0.11 * s(186.5, 966404.03)) * DEG;
  const beta = (5.13 * s(93.3, 483202.02) + 0.28 * s(228.2, 960400.89)
    - 0.28 * s(318.3, 6003.15) - 0.17 * s(217.6, -407332.21)) * DEG;
  const eps = 23.439 * DEG;
  const x = Math.cos(beta) * Math.cos(lambda);
  const y = Math.cos(eps) * Math.cos(beta) * Math.sin(lambda) - Math.sin(eps) * Math.sin(beta);
  const z = Math.sin(eps) * Math.cos(beta) * Math.sin(lambda) + Math.cos(eps) * Math.sin(beta);
  return { ra: Math.atan2(y, x), dec: Math.asin(z) };
}

/** GOCS での月方向の単位ベクトル */
export function moonDirectionGocs(date) {
  const { ra, dec } = lunarCoordinates(date);
  const lon = ra - solarCoordinates(date).gmst;
  return [Math.cos(dec) * Math.cos(lon), Math.cos(dec) * Math.sin(lon), Math.sin(dec)];
}
