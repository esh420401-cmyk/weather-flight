import { REGIONS } from './regions.js';
import { fetchMetar, toSceneWeather } from './weather.js';
import { startAudio, setRainVolume, setEngineActive, toggleMute } from './audio.js';
import { speak, stopSpeaking } from './voice.js';
import { createFlightScene } from './scene.js';

const screens = {
  select: document.getElementById('screen-select'),
  loading: document.getElementById('screen-loading'),
  brief: document.getElementById('screen-brief'),
  flight: document.getElementById('screen-flight'),
};

function showScreen(name) {
  Object.values(screens).forEach((el) => el.classList.remove('active'));
  screens[name].classList.add('active');
  if (name === 'select') {
    speak('어디로 날아갈까요?');
  } else if (name === 'flight') {
    stopSpeaking();
  }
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
  btn.addEventListener('click', () => {
    speak(region.name);
    selectRegion(region);
  });
  regionGrid.appendChild(btn);
  regionButtons.push(btn);
});

// 난이도: 쉬움(자유 비행) / 보통(활주로 따라가기 + 과학 교과 연계 설명 카드)
let difficulty = 'easy';
const difficultyButtons = Array.from(document.querySelectorAll('.difficulty-btn'));
difficultyButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    difficulty = btn.dataset.level;
    difficultyButtons.forEach((b) => b.classList.toggle('active', b === btn));
    if (scene) scene.setDifficulty(difficulty);
  });
});

// 과학 교과(날씨·계절·하늘) 연계 — "보통" 난이도에서 실제 날씨에 맞는 한 줄 설명을 보여주고 읽어줌
function getScienceFact(weather) {
  if (weather.rain) return { icon: '🌧️', text: '비가 오면 땅이 촉촉해져요. 우산이 필요해요!' };
  if (weather.snow) return { icon: '❄️', text: '눈이 오면 세상이 하얘져요. 추운 겨울에 내려요.' };
  if (weather.fog > 0.6) return { icon: '🌫️', text: '안개가 끼면 멀리 있는 게 잘 안 보여요.' };
  if (Math.max(weather.windKt, weather.gustKt) > 20) return { icon: '💨', text: '바람이 세게 불면 비행기가 흔들려요.' };
  if (weather.level >= 3) return { icon: '☁️', text: '구름이 많으면 해님이 구름 뒤에 숨어요.' };
  if (weather.level >= 1) return { icon: '⛅', text: '구름이 조금 있어도 해님이 잘 보여요.' };
  return { icon: '☀️', text: '맑은 날에는 하늘이 파랗고 해님이 쨍쨍해요.' };
}

const factCardEl = document.getElementById('fact-card');
let factTimer = null;

function hideFactCard() {
  clearTimeout(factTimer);
  factCardEl.classList.remove('show');
}

function showFactCard(weather) {
  const fact = getScienceFact(weather);
  document.getElementById('fact-icon').textContent = fact.icon;
  document.getElementById('fact-text').textContent = fact.text;
  factCardEl.classList.add('show');
  speak(fact.text);
  clearTimeout(factTimer);
  factTimer = setTimeout(hideFactCard, 6000);
}

let scene = null;
const canvas = document.getElementById('sky-canvas');
const navCanvas = document.getElementById('nav-canvas');

// 지역을 고를 때마다 값이 바뀌어, 로딩 도중 뒤로 나가거나 다른 지역을 눌러도
// 뒤늦게 도착한 이전 요청이 화면을 덮어쓰지 않게 막아준다.
let requestToken = 0;
let pendingRegion = null;
let pendingWeather = null;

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
  scene.setDifficulty(difficulty);
  scene.resetFlight();
  scene.applyWeather(weather);

  showBrief(region, weather);
  regionButtons.forEach((b) => (b.disabled = false));
}

// 비행 전 브리핑: 그 지역의 기후 특징 + 오늘 실제 날씨를 보여주고 읽어준 뒤, 학생이 버튼을 눌러야 비행이 시작됨.
function showBrief(region, weather) {
  pendingRegion = region;
  pendingWeather = weather;

  document.getElementById('brief-region-emoji').textContent = region.emoji;
  document.getElementById('brief-region-name').textContent = region.name;
  document.getElementById('brief-climate-tag').textContent = region.climate.tag;
  document.getElementById('brief-climate-text').textContent = region.climate.text;
  document.getElementById('brief-weather-icon').textContent = weather.icon;
  document.getElementById('brief-weather-label').textContent = `오늘 날씨: ${weather.label}`;
  const fact = getScienceFact(weather);
  document.getElementById('brief-weather-fact').textContent = fact.text;

  showScreen('brief');
  speak(`${region.name}. ${region.climate.text} 오늘 날씨는 ${weather.label}. ${fact.text}`);
}

document.getElementById('btn-go-fly').addEventListener('click', () => {
  if (!pendingWeather) return;
  const weather = pendingWeather;

  setRainVolume(weather.rain);
  setEngineActive(true);

  document.getElementById('weather-icon').textContent = weather.icon;
  document.getElementById('weather-label').textContent = weather.label;

  // 화면이 보이는 상태가 된 뒤에 크기를 맞춰야 캔버스 크기가 0이 되지 않는다.
  showScreen('flight');
  scene.resize();
  scene.start();

  // "보통" 난이도에서만 비행이 시작되고 잠시 뒤 지금 날씨에 맞는 과학 설명 카드를 보여줌
  hideFactCard();
  if (difficulty === 'normal') {
    factTimer = setTimeout(() => showFactCard(weather), 2500);
  }
});

// 뒤로가기 (비행 화면, 로딩 화면, 브리핑 화면 공통)
function goBackToSelect() {
  requestToken++; // 진행 중이던 METAR 요청을 무효화
  if (scene) scene.stop();
  setEngineActive(false);
  setRainVolume(false);
  regionButtons.forEach((b) => (b.disabled = false));
  releaseAllDirs();
  hideFactCard();
  pendingRegion = null;
  pendingWeather = null;
  showScreen('select');
}
document.getElementById('btn-back').addEventListener('click', goBackToSelect);
document.getElementById('btn-loading-back').addEventListener('click', goBackToSelect);
document.getElementById('btn-brief-back').addEventListener('click', goBackToSelect);

// 소리 on/off — 비행 화면과 지역 선택 화면 버튼이 같은 상태를 공유 (음성 안내도 같이 꺼짐)
const muteBtn = document.getElementById('btn-mute');
const muteBtnSelect = document.getElementById('btn-mute-select');
function setMuteIcons(muted) {
  const icon = muted ? '🔇' : '🔊';
  muteBtn.textContent = icon;
  muteBtnSelect.textContent = icon;
}
[muteBtn, muteBtnSelect].forEach((btn) => {
  btn.addEventListener('click', () => setMuteIcons(toggleMute()));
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
