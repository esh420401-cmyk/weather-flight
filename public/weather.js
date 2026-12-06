// METAR를 가져와서 화면에 쓰기 좋은 형태로 바꿔주는 모듈.
// 학생에게는 절대 에러 화면을 보여주지 않는다 — 실패하면 "맑음" 기본값으로 안전하게 대체.

const COVER_RANK = { SKC: 0, CLR: 0, NSC: 0, NCD: 0, FEW: 1, SCT: 2, BKN: 3, OVC: 4, OVX: 4 };

const SKY_LEVELS = [
  { level: 0, name: 'clear', label: '맑음', icon: '☀️' },
  { level: 1, name: 'few', label: '구름 조금', icon: '🌤️' },
  { level: 2, name: 'scattered', label: '구름 많음', icon: '⛅' },
  { level: 3, name: 'broken', label: '흐림', icon: '🌥️' },
  { level: 4, name: 'overcast', label: '매우 흐림', icon: '☁️' },
];

const DEFAULT_WEATHER = {
  ...SKY_LEVELS[0],
  rain: false,
  snow: false,
  thunder: false,
  fog: 0,
  windKt: 0,
  gustKt: 0,
  raw: null,
};

function parseVisibilityMiles(visib) {
  if (visib == null) return 10;
  if (typeof visib === 'number') return visib;
  const s = String(visib).trim().replace('+', '');
  if (s.startsWith('M')) return 0.25; // "M1/4" = 1/4마일 미만
  if (s.includes(' ')) {
    const [whole, frac] = s.split(' ');
    return Number(whole) + parseFraction(frac);
  }
  if (s.includes('/')) return parseFraction(s);
  const n = Number(s);
  return Number.isFinite(n) ? n : 10;
}

function parseFraction(s) {
  const [a, b] = s.split('/').map(Number);
  if (!b) return 0;
  return a / b;
}

function worstCover(metar) {
  const clouds = Array.isArray(metar.clouds) ? metar.clouds : [];
  let worst = COVER_RANK[metar.cover] ?? 0;
  for (const c of clouds) {
    const rank = COVER_RANK[c.cover];
    if (rank != null && rank > worst) worst = rank;
  }
  return worst;
}

export async function fetchMetar(icao) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000); // 네트워크가 멈춰도 로딩 화면에 영원히 갇히지 않도록
  try {
    const res = await fetch(`/api/metar?ids=${encodeURIComponent(icao)}`, { signal: controller.signal });
    if (!res.ok) throw new Error('bad response');
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) throw new Error('no data');
    return data[0];
  } catch (err) {
    console.warn('METAR를 가져오지 못했어요. 기본값(맑음)을 사용합니다.', err);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export function toSceneWeather(metar) {
  if (!metar) return DEFAULT_WEATHER;

  const sky = SKY_LEVELS[worstCover(metar)] || SKY_LEVELS[0];
  const wx = (metar.wxString || '').toUpperCase();
  const visibMiles = parseVisibilityMiles(metar.visib);
  const rain = /RA|DZ|SH/.test(wx);
  const snow = /SN|SG/.test(wx);
  const fog = clamp(clamp(1 - visibMiles / 10, 0, 1) + (/FG|BR|HZ/.test(wx) ? 0.3 : 0), 0, 1);

  // 배지에 보이는 그림/글자는 실제로 눈에 보이는 상태(비/눈/안개)를 구름량보다 우선해서 보여준다.
  let label = sky.label;
  let icon = sky.icon;
  if (rain) {
    label = '비 와요';
    icon = '🌧️';
  } else if (snow) {
    label = '눈 와요';
    icon = '❄️';
  } else if (fog > 0.6) {
    label = '안개';
    icon = '🌫️';
  }

  return {
    ...sky,
    label,
    icon,
    rain,
    snow,
    thunder: /TS/.test(wx),
    fog,
    windKt: Number(metar.wspd) || 0,
    gustKt: Number(metar.gust) || 0,
    raw: metar.rawOb || null,
  };
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
