import { REGIONS } from './regions.js';
import { fetchMetar, toSceneWeather } from './weather.js';
import { startAudio, setRainVolume, setEngineActive, toggleMute } from './audio.js';
import { createFlightScene } from './scene.js';

const screens = {
  select: document.getElementById('screen-select'),
  loading: document.getElementById('screen-loading'),
  flight: document.getElementById('screen-flight'),
};

function showScreen(name) {
  Object.values(screens).forEach((el) => el.classList.remove('active'));
  screens[name].classList.add('active');
}

// 지역 선택 타일 생성
const regionGrid = document.getElementById('region-grid');
const regionButtons = [];
REGIONS.forEach((region) => {
  const btn = document.createElement('button');
  btn.className = 'region-btn';
  btn.innerHTML = `
    <span class="region-emoji">${region.emoji}</span>
    <span class="region-name">${region.name}</span>
  `;
  btn.addEventListener('click', () => selectRegion(region));
  regionGrid.appendChild(btn);
  regionButtons.push(btn);
});

let scene = null;
const canvas = document.getElementById('sky-canvas');
const navCanvas = document.getElementById('nav-canvas');

// 지역을 고를 때마다 값이 바뀌어, 로딩 도중 뒤로 나가거나 다른 지역을 눌러도
// 뒤늦게 도착한 이전 요청이 화면을 덮어쓰지 않게 막아준다.
let requestToken = 0;

async function selectRegion(region) {
  const myToken = ++requestToken;
  regionButtons.forEach((b) => (b.disabled = true)); // 연타로 중복 진입하는 것 방지
  startAudio(); // 사용자 클릭(제스처) 시점에 오디오 컨텍스트 시작
  showScreen('loading');

  const metar = await fetchMetar(region.icao);
  if (myToken !== requestToken) return; // 그 사이 뒤로가기 등으로 취소됨

  const weather = toSceneWeather(metar);

  if (!scene) {
    scene = createFlightScene(canvas, navCanvas);
    scene.setViewMode(viewMode);
  }
  scene.resetFlight();
  scene.applyWeather(weather);
  setRainVolume(weather.rain);
  setEngineActive(true);

  document.getElementById('weather-icon').textContent = weather.icon;
  document.getElementById('weather-label').textContent = weather.label;

  // 화면이 보이는 상태가 된 뒤에 크기를 맞춰야 캔버스 크기가 0이 되지 않는다.
  showScreen('flight');
  scene.resize();
  scene.start();
  regionButtons.forEach((b) => (b.disabled = false));
}

// 뒤로가기 (비행 화면, 로딩 화면 공통)
function goBackToSelect() {
  requestToken++; // 진행 중이던 METAR 요청을 무효화
  if (scene) scene.stop();
  setEngineActive(false);
  setRainVolume(false);
  regionButtons.forEach((b) => (b.disabled = false));
  releaseAllDirs();
  showScreen('select');
}
document.getElementById('btn-back').addEventListener('click', goBackToSelect);
document.getElementById('btn-loading-back').addEventListener('click', goBackToSelect);

// 소리 on/off
const muteBtn = document.getElementById('btn-mute');
muteBtn.addEventListener('click', () => {
  const muted = toggleMute();
  muteBtn.textContent = muted ? '🔇' : '🔊';
});

// 시점 전환: 1인칭(조종석 안) <-> 3인칭(비행기를 밖에서 보기)
let viewMode = 'first';
const viewBtn = document.getElementById('btn-view');
const flightScreenEl = document.getElementById('screen-flight');
viewBtn.addEventListener('click', () => {
  viewMode = viewMode === 'first' ? 'third' : 'first';
  if (scene) scene.setViewMode(viewMode);
  flightScreenEl.classList.toggle('third-person', viewMode === 'third');
  viewBtn.textContent = viewMode === 'first' ? '🧑‍✈️' : '🛩️';
});

// 방향 조작: 화면 버튼(터치/마우스)과 키보드가 같은 상태를 공유한다.
// 눌려 있는 동안만 움직이고 떼면 바로 멈추는 건 동일 — 즉각적인 시각/조작 피드백.
const dpadButtons = {};
document.querySelectorAll('.dpad-btn').forEach((btn) => {
  dpadButtons[btn.dataset.dir] = btn;
});
const activeDirs = { up: false, down: false, left: false, right: false };

function recomputeSteer() {
  const yaw = (activeDirs.left ? 1 : 0) - (activeDirs.right ? 1 : 0);
  const pitch = (activeDirs.up ? 1 : 0) - (activeDirs.down ? 1 : 0);
  if (scene) scene.setSteer(yaw, pitch);
}

function setDir(dir, active) {
  if (!(dir in activeDirs) || activeDirs[dir] === active) return;
  activeDirs[dir] = active;
  const btn = dpadButtons[dir];
  if (btn) btn.classList.toggle('pressed', active);
  recomputeSteer();
}

function releaseAllDirs() {
  Object.keys(activeDirs).forEach((dir) => setDir(dir, false));
}

Object.entries(dpadButtons).forEach(([dir, btn]) => {
  const press = (e) => {
    e.preventDefault();
    setDir(dir, true);
  };
  const release = (e) => {
    e.preventDefault();
    setDir(dir, false);
  };
  btn.addEventListener('pointerdown', press);
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointerleave', release);
  btn.addEventListener('pointercancel', release);
});

// 키보드: 방향키 또는 WASD. 비행 화면에서만 동작하고, 페이지 스크롤은 막는다.
const KEY_TO_DIR = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  W: 'up',
  S: 'down',
  A: 'left',
  D: 'right',
};

window.addEventListener('keydown', (e) => {
  const dir = KEY_TO_DIR[e.key];
  if (!dir || !flightScreenEl.classList.contains('active')) return;
  e.preventDefault();
  setDir(dir, true);
});

window.addEventListener('keyup', (e) => {
  const dir = KEY_TO_DIR[e.key];
  if (!dir) return;
  e.preventDefault();
  setDir(dir, false);
});

// 창 포커스를 잃으면(알트탭 등) 눌림 상태가 고착되지 않도록 전부 해제
window.addEventListener('blur', releaseAllDirs);

showScreen('select');
