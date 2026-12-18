import * as THREE from 'three';
import { playChime } from './audio.js';

// 날씨 단계(0~4)별 하늘/땅 색, 구름 개수, 조명 세기.
// level: 0 맑음, 1 구름조금, 2 구름많음, 3 흐림, 4 매우흐림
// top/mid/horizon 3단 그라디언트로 더 실감나는 하늘을 표현.
const SKY_BY_LEVEL = [
  { top: '#0f5fd4', mid: '#5aa5f0', horizon: '#dff2ff', ground: '#4f9a5f', clouds: 0, light: 1.05 },
  { top: '#2876de', mid: '#78b4ec', horizon: '#e4f4fc', ground: '#4f9560', clouds: 16, light: 1.0 },
  { top: '#4a82c9', mid: '#8fb9d8', horizon: '#e8f0f3', ground: '#4d8560', clouds: 34, light: 0.88 },
  { top: '#5e6f7e', mid: '#92a0a9', horizon: '#d2dadd', ground: '#45755a', clouds: 55, light: 0.65 },
  { top: '#525b65', mid: '#7d858c', horizon: '#b2b9be', ground: '#3d6050', clouds: 75, light: 0.45 },
];

const RAIN_TINT = { top: '#333d47', mid: '#5d6a74', horizon: '#8a949c' };

// 월드 좌표계에서 "태양"이 항상 떠 있는 고정 방향 (비행기를 따라 같이 이동시켜 무한히 먼 것처럼 보이게 함)
const SUN_DIR = new THREE.Vector3(0.45, 0.55, -0.7).normalize();

function makeCloudTexture() {
  // 뭉게구름처럼 보이도록 여러 개의 부드러운 덩어리를 겹쳐서 그린다 (단일 원보다 훨씬 사실적).
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // 아래쪽 그림자(평평한 구름 밑면 느낌)
  for (let i = 0; i < 4; i++) {
    const bx = size * 0.3 + Math.random() * size * 0.4;
    const by = size * 0.58 + Math.random() * size * 0.12;
    const r = size * 0.22 + Math.random() * size * 0.1;
    const g = ctx.createRadialGradient(bx, by, 0, bx, by, r);
    g.addColorStop(0, 'rgba(120,138,155,0.4)');
    g.addColorStop(1, 'rgba(120,138,155,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 위쪽 뭉게뭉게한 흰 덩어리들
  for (let i = 0; i < 7; i++) {
    const bx = size * 0.2 + Math.random() * size * 0.6;
    const by = size * 0.3 + Math.random() * size * 0.32;
    const r = size * 0.19 + Math.random() * size * 0.19;
    const g = ctx.createRadialGradient(bx, by, 0, bx, by, r);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeDropTexture() {
  // 빗방울/눈송이용 부드러운 세로 방향 물방울 모양 (사각형 점으로 보이지 않도록)
  const w = 32;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, h);
  gradient.addColorStop(0, 'rgba(255,255,255,0)');
  gradient.addColorStop(0.5, 'rgba(255,255,255,0.9)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.ellipse(w / 2, h / 2, w * 0.28, h * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSkyTexture(top, mid, horizon) {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, 512);
  gradient.addColorStop(0, top);
  gradient.addColorStop(0.55, mid);
  gradient.addColorStop(1, horizon);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 2, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSunTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,252,235,1)');
  g.addColorStop(0.2, 'rgba(255,247,210,0.95)');
  g.addColorStop(0.5, 'rgba(255,235,170,0.35)');
  g.addColorStop(1, 'rgba(255,235,170,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGroundTexture() {
  // 단색 평면이 밋밋해 보이지 않도록 밭/구름그림자 같은 얼룩무늬를 흰색 바탕에 그려서
  // material.color(날씨별 색)로 곱해 쓴다 — 타일처럼 반복되며 비행 중 "움직이고 있다"는 단서가 됨.
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 70; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 18 + Math.random() * 46;
    const shade = 150 + Math.random() * 95;
    ctx.fillStyle = `rgba(${shade},${shade},${shade},0.45)`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.6 + Math.random() * 0.3), Math.random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(100, 100);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 학생이 좋아하는 비행기를 밖에서도 볼 수 있도록(3인칭) 만드는 아주 단순한 귀여운 저폴리 비행기.
function makePlaneMesh() {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const accentMat = new THREE.MeshLambertMaterial({ color: 0xff5a4e });
  const glassMat = new THREE.MeshLambertMaterial({ color: 0x8fd8ff });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.1, 5, 4, 8), bodyMat);
  body.rotation.x = Math.PI / 2;
  group.add(body);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.6, 8), accentMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -3.9;
  group.add(nose);

  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.75, 8, 8), glassMat);
  cockpit.position.set(0, 0.9, -1.2);
  cockpit.scale.set(1, 0.8, 1.3);
  group.add(cockpit);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(9, 0.25, 1.8), accentMat);
  wing.position.set(0, 0, 0.2);
  group.add(wing);

  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.2, 1), accentMat);
  tailWing.position.set(0, 0.2, 3.3);
  group.add(tailWing);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.4, 1.3), accentMat);
  fin.position.set(0, 1, 3.4);
  group.add(fin);

  return group;
}

// 하늘에 떠 있는 빛나는 활주로(길). 좌우/위아래로 완만하게 구불구불 이어지는
// 두꺼운 한 줄 튜브라서 눈으로 쫓아가기 쉽고, 꺾이는 구간에서는 실제로 방향을 바꿔야 한다.
const PATH_COLOR = 0xff3fa8; // 하늘/구름 어떤 배경에도 묻히지 않는 선명한 핑크
const PATH_LENGTH = 40000; // 이 길이만큼 미리 깔아둠 (약 12분 비행 분량)
const PATH_POINT_SPACING = 100; // 곡선을 부드럽게 만드는 샘플 간격
const PATH_RADIUS = 26; // 두꺼운 한 줄 활주로
const PATH_MILESTONE_SPACING = 300; // 이 간격마다 "잘 따라가고 있는지" 조용히 확인해서 칭찬 효과음

function pathPoint(spawnPos, s) {
  const lateral = Math.sin(s * 0.0011) * 230;
  const alt = Math.sin(s * 0.0017 + 1.3) * 90;
  return new THREE.Vector3(spawnPos.x + lateral, spawnPos.y + alt, spawnPos.z - s);
}

export function createFlightScene(canvas, navCanvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 6000);

  // planeRig: 실제로 "날아다니는" 물체. 1인칭/3인칭 모두 이 객체의 위치·방향을 기준으로 카메라를 둔다.
  const planeRig = new THREE.Object3D();
  planeRig.position.set(0, 150, 0);
  scene.add(planeRig);
  scene.add(camera);

  const planeMesh = makePlaneMesh();
  planeMesh.visible = false;
  planeRig.add(planeMesh);

  const hemiLight = new THREE.HemisphereLight(0xffffff, 0x558855, 1.0);
  scene.add(hemiLight);
  const sunLight = new THREE.DirectionalLight(0xffffff, 0.8);
  sunLight.position.copy(SUN_DIR).multiplyScalar(500);
  scene.add(sunLight);

  // 태양: 월드 방향 고정, 비행기를 계속 따라다니며 "아주 멀리" 떠 있는 것처럼 보이게 함
  const sunSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeSunTexture(),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    })
  );
  sunSprite.scale.set(900, 900, 1);
  scene.add(sunSprite);

  // 땅(수평선 기준점). 실제 지형은 아니지만 얼룩무늬 텍스처를 넣어 날아가는 느낌을 보강.
  const groundTexture = makeGroundTexture();
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(40000, 40000),
    new THREE.MeshLambertMaterial({ color: 0x5aa06a, map: groundTexture })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  scene.add(ground);

  scene.fog = new THREE.FogExp2(0xbfe6ff, 0.0008);

  // 구름: 비행기와의 거리가 멀어지면 비행 방향 앞쪽에 다시 배치(무한 비행 느낌).
  const cloudTexture = makeCloudTexture();
  const CLOUD_POOL_SIZE = 90;
  const cloudSprites = [];
  const cloudGroup = new THREE.Group();
  for (let i = 0; i < CLOUD_POOL_SIZE; i++) {
    const material = new THREE.SpriteMaterial({
      map: cloudTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
      rotation: Math.random() * Math.PI * 2,
    });
    const sprite = new THREE.Sprite(material);
    const scale = 140 + Math.random() * 220;
    sprite.scale.set(scale, scale * 0.65, 1);
    sprite.visible = false;
    cloudGroup.add(sprite);
    cloudSprites.push(sprite);
  }
  scene.add(cloudGroup);

  function placeCloudAhead(sprite, forward) {
    const dist = 500 + Math.random() * 900;
    const lateral = (Math.random() - 0.5) * 900;
    const vertical = (Math.random() - 0.5) * 250;
    sprite.position.copy(planeRig.position)
      .addScaledVector(forward, dist)
      .add(new THREE.Vector3(lateral, vertical, lateral * 0.3));
  }

  // 비/눈: 비행기의 자식으로 붙여서 항상 조종석/기체 주변에 보이게 함(간단한 연출).
  const precipGroup = new THREE.Group();
  planeRig.add(precipGroup);
  const PRECIP_COUNT = 500;
  const precipGeometry = new THREE.BufferGeometry();
  const precipPositions = new Float32Array(PRECIP_COUNT * 3);
  for (let i = 0; i < PRECIP_COUNT; i++) {
    precipPositions[i * 3] = (Math.random() - 0.5) * 200;
    precipPositions[i * 3 + 1] = Math.random() * 140 - 70;
    precipPositions[i * 3 + 2] = -Math.random() * 180 - 20;
  }
  precipGeometry.setAttribute('position', new THREE.BufferAttribute(precipPositions, 3));
  const precipMaterial = new THREE.PointsMaterial({
    map: makeDropTexture(),
    color: 0xbfe0ff,
    size: 2.2,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const precipPoints = new THREE.Points(precipGeometry, precipMaterial);
  precipGroup.add(precipPoints);

  // 빛나는 활주로(두꺼운 한 줄 튜브) 생성 — 코어(또렷한 솔리드) + 글로우(은은한 가산 블렌딩 후광) 2중 구조
  let spawnPos = planeRig.position.clone();
  let nextMilestoneS = PATH_MILESTONE_SPACING;
  const pathGroup = new THREE.Group();
  scene.add(pathGroup);
  let pathCore = null;
  let pathGlow = null;

  function buildPathCurve() {
    const points = [];
    for (let s = 0; s <= PATH_LENGTH; s += PATH_POINT_SPACING) {
      points.push(pathPoint(spawnPos, s));
    }
    return new THREE.CatmullRomCurve3(points);
  }

  function rebuildPath() {
    const curve = buildPathCurve();
    const tubularSegments = Math.round(PATH_LENGTH / PATH_POINT_SPACING);
    const coreGeo = new THREE.TubeGeometry(curve, tubularSegments, PATH_RADIUS, 8, false);
    const glowGeo = new THREE.TubeGeometry(curve, tubularSegments, PATH_RADIUS * 2, 8, false);
    if (!pathCore) {
      pathCore = new THREE.Mesh(
        coreGeo,
        new THREE.MeshBasicMaterial({ color: PATH_COLOR, transparent: true, opacity: 0.92, depthWrite: false, fog: false })
      );
      pathGlow = new THREE.Mesh(
        glowGeo,
        new THREE.MeshBasicMaterial({
          color: PATH_COLOR,
          transparent: true,
          opacity: 0.22,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        })
      );
      pathGroup.add(pathGlow);
      pathGroup.add(pathCore);
    } else {
      pathCore.geometry.dispose();
      pathGlow.geometry.dispose();
      pathCore.geometry = coreGeo;
      pathGlow.geometry = glowGeo;
    }
  }
  rebuildPath();

  let skyTexture = null;
  const navCtx = navCanvas ? navCanvas.getContext('2d') : null;
  const navTrail = [];
  let navStart = { x: 0, z: 0 };
  let navSampleTimer = 0;

  const state = {
    weather: null,
    precipActive: false,
    precipFallSpeed: 90,
    turbulence: 0,
    steer: { yaw: 0, pitch: 0 },
    bank: 0,
    forwardSpeed: 55,
    viewMode: 'first',
    difficulty: 'easy',
  };

  function setDifficulty(level) {
    state.difficulty = level === 'normal' ? 'normal' : 'easy';
    pathGroup.visible = state.difficulty === 'normal';
  }

  function applyWeather(weather) {
    state.weather = weather;
    const preset = SKY_BY_LEVEL[weather.level] ?? SKY_BY_LEVEL[0];
    const isWet = weather.rain || weather.thunder;
    const top = isWet ? RAIN_TINT.top : preset.top;
    const mid = isWet ? RAIN_TINT.mid : preset.mid;
    const horizon = isWet ? RAIN_TINT.horizon : preset.horizon;

    if (skyTexture) skyTexture.dispose();
    skyTexture = makeSkyTexture(top, mid, horizon);
    scene.background = skyTexture;

    scene.fog.color = new THREE.Color(horizon);
    scene.fog.density = 0.0004 + weather.fog * 0.002;

    ground.material.color.set(preset.ground);
    hemiLight.intensity = preset.light;
    sunLight.intensity = preset.light * 0.8;

    // 날씨가 흐릴수록, 비가 올수록 태양이 구름 뒤로 흐릿해짐
    let sunVisibility = 1 - weather.level / 5;
    if (isWet) sunVisibility *= 0.3;
    sunSprite.material.opacity = THREE.MathUtils.clamp(sunVisibility, 0.05, 1);

    const activeClouds = weather.level === 0 ? Math.round(preset.clouds * 0.3) : preset.clouds;
    cloudSprites.forEach((sprite, i) => {
      sprite.visible = i < activeClouds;
      sprite.material.color.set(weather.level >= 3 ? 0xd8dadd : 0xffffff);
      if (sprite.visible && sprite.position.lengthSq() === 0) {
        placeCloudAhead(sprite, new THREE.Vector3(0, 0, -1));
      }
    });

    state.precipActive = weather.rain || weather.snow;
    precipMaterial.opacity = state.precipActive ? 0.85 : 0;
    precipMaterial.color.set(weather.snow ? 0xffffff : 0x9fd3ff);
    precipMaterial.size = weather.snow ? 2.6 : 2.2;
    state.precipFallSpeed = weather.snow ? 35 : 220;

    const windKt = Math.max(weather.windKt, weather.gustKt * 0.7);
    state.turbulence = Math.min(windKt / 35, 1);
  }

  function setSteer(yaw, pitch) {
    state.steer.yaw = yaw;
    state.steer.pitch = pitch;
  }

  function setViewMode(mode) {
    state.viewMode = mode === 'third' ? 'third' : 'first';
    planeMesh.visible = state.viewMode === 'third';
  }

  function drawNav() {
    if (!navCtx) return;
    const size = navCanvas.width;
    const cx = size / 2;
    const cy = size / 2;
    navCtx.clearRect(0, 0, size, size);

    // 배경 원판
    navCtx.fillStyle = 'rgba(10, 30, 50, 0.55)';
    navCtx.beginPath();
    navCtx.arc(cx, cy, size / 2 - 2, 0, Math.PI * 2);
    navCtx.fill();
    navCtx.strokeStyle = 'rgba(255,255,255,0.6)';
    navCtx.lineWidth = 2;
    navCtx.stroke();

    // 안쪽 보조 원
    navCtx.strokeStyle = 'rgba(255,255,255,0.25)';
    navCtx.beginPath();
    navCtx.arc(cx, cy, (size / 2 - 2) * 0.55, 0, Math.PI * 2);
    navCtx.stroke();

    const scale = 0.12; // 월드 단위 -> 픽셀
    const maxR = size / 2 - 8;

    // 출발 지점 표시
    const startRel = { x: (navStart.x - planeRig.position.x) * scale, z: (navStart.z - planeRig.position.z) * scale };
    const startDist = Math.hypot(startRel.x, startRel.z);
    if (startDist < maxR) {
      navCtx.fillStyle = '#ffd23f';
      navCtx.beginPath();
      navCtx.arc(cx + startRel.x, cy + startRel.z, 4, 0, Math.PI * 2);
      navCtx.fill();
    }

    // 지나온 길(흰색) — 오래될수록 흐리게
    navCtx.lineWidth = 3;
    for (let i = 1; i < navTrail.length; i++) {
      const p0 = navTrail[i - 1];
      const p1 = navTrail[i];
      const x0 = cx + (p0.x - planeRig.position.x) * scale;
      const z0 = cy + (p0.z - planeRig.position.z) * scale;
      const x1 = cx + (p1.x - planeRig.position.x) * scale;
      const z1 = cy + (p1.z - planeRig.position.z) * scale;
      const alpha = 0.15 + (i / navTrail.length) * 0.65;
      navCtx.strokeStyle = `rgba(255,255,255,${alpha})`;
      navCtx.beginPath();
      navCtx.moveTo(x0, z0);
      navCtx.lineTo(x1, z1);
      navCtx.stroke();
    }

    // 앞으로 갈 길(분홍색) — 실제 3D 공간의 활주로를 그대로 미니맵에도 표시
    const sCurrent = spawnPos.z - planeRig.position.z;
    navCtx.strokeStyle = 'rgba(255,63,168,0.9)';
    navCtx.lineWidth = 4;
    navCtx.beginPath();
    for (let i = 0; i <= 12; i++) {
      const p = pathPoint(spawnPos, sCurrent + i * 120);
      const x = cx + (p.x - planeRig.position.x) * scale;
      const z = cy + (p.z - planeRig.position.z) * scale;
      if (i === 0) navCtx.moveTo(x, z);
      else navCtx.lineTo(x, z);
    }
    navCtx.stroke();

    // 비행기 아이콘 (현재 진행 방향으로 회전)
    navCtx.save();
    navCtx.translate(cx, cy);
    navCtx.rotate(planeRig.rotation.y);
    navCtx.fillStyle = '#2c6fbb';
    navCtx.beginPath();
    navCtx.moveTo(0, -9);
    navCtx.lineTo(6, 8);
    navCtx.lineTo(0, 4);
    navCtx.lineTo(-6, 8);
    navCtx.closePath();
    navCtx.fill();
    navCtx.restore();
  }

  const clock = new THREE.Clock();
  let animHandle = null;
  const _forward = new THREE.Vector3();
  const _flatQuat = new THREE.Quaternion();
  const _behind = new THREE.Vector3();
  const _lookAt = new THREE.Vector3();

  function tick() {
    const dt = Math.min(clock.getDelta(), 0.1);
    const t = clock.elapsedTime;

    // 조종: 좌우로 천천히 회전, 상하로 완만하게 기수/고도 변화. 뱅크(롤)는 보이는 피드백용.
    planeRig.rotation.y -= state.steer.yaw * 0.6 * dt;
    const targetBank = -state.steer.yaw * 0.15;
    state.bank += (targetBank - state.bank) * Math.min(dt * 3, 1);
    planeRig.rotation.z = state.bank;

    const pitchTarget = state.steer.pitch * 0.15;
    planeRig.rotation.x += (pitchTarget - planeRig.rotation.x) * Math.min(dt * 2, 1);
    planeRig.position.y += state.steer.pitch * 30 * dt;
    planeRig.position.y = THREE.MathUtils.clamp(planeRig.position.y, 60, 600);

    // 바람에 따른 아주 완만한 흔들림(터뷸런스) — 번쩍임/급격한 변화 없음.
    if (state.turbulence > 0) {
      const amp = state.turbulence * 1.2;
      planeRig.position.x += Math.sin(t * 1.3) * amp * dt * 10;
      planeRig.position.y += Math.sin(t * 2.1 + 1) * amp * dt * 4;
      planeRig.rotation.z += Math.sin(t * 1.7) * amp * 0.01;
    }

    _forward.set(0, 0, -1).applyQuaternion(planeRig.quaternion);
    planeRig.position.addScaledVector(_forward, state.forwardSpeed * dt);

    // 땅이 비행기를 계속 따라오게 해서 오래 날아도 수평선이 사라지지 않게 함
    ground.position.x = planeRig.position.x;
    ground.position.z = planeRig.position.z;

    // 태양을 비행기 기준으로 고정된 방향에 계속 재배치(아주 멀리 있는 것처럼)
    sunSprite.position.copy(planeRig.position).addScaledVector(SUN_DIR, 5000);

    // 구름 재배치: 비행기 뒤로 멀어지면 다시 앞쪽에
    cloudSprites.forEach((sprite) => {
      if (!sprite.visible) return;
      const toSprite = sprite.position.clone().sub(planeRig.position);
      const dist = toSprite.length();
      const ahead = toSprite.dot(_forward);
      if (dist > 1500 || ahead < -200) {
        placeCloudAhead(sprite, _forward);
      }
    });

    // 비/눈 낙하
    if (state.precipActive) {
      const pos = precipGeometry.attributes.position;
      for (let i = 0; i < PRECIP_COUNT; i++) {
        let y = pos.getY(i) - state.precipFallSpeed * dt;
        if (y < -70) y = 70;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    }

    // 활주로는 "보통" 난이도에서만 등장 — 쉬움은 복잡한 목표 없이 자유 비행만
    if (state.difficulty === 'normal') {
      // 활주로를 잘 따라가고 있으면 일정 구간마다 조용히 확인해서 칭찬 효과음 — 벗어나 있으면 그냥 조용히 넘어감(벌칙 없음)
      const sPlane = spawnPos.z - planeRig.position.z;
      while (sPlane > nextMilestoneS) {
        const target = pathPoint(spawnPos, nextMilestoneS);
        if (target.distanceTo(planeRig.position) < PATH_RADIUS * 7) {
          playChime();
        }
        nextMilestoneS += PATH_MILESTONE_SPACING;
      }
      // 길 전체를 살짝 숨쉬듯 반짝이게(번쩍임 없는 느린 맥동) — 튜브는 좌표가 통째로 구워져 있어 scale 대신 투명도로만 표현
      const breathe = Math.sin(t * 1.1) * 0.06;
      pathCore.material.opacity = 0.92 + breathe;
      pathGlow.material.opacity = 0.22 + breathe * 0.4;
    }

    // 카메라: 1인칭이면 비행기와 완전히 같은 시점, 3인칭이면 뒤쪽에서 부드럽게 따라감
    if (state.viewMode === 'first') {
      camera.position.copy(planeRig.position).add(new THREE.Vector3(0, 2.5, 0));
      camera.quaternion.copy(planeRig.quaternion);
    } else {
      _flatQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), planeRig.rotation.y);
      _behind.set(0, 7, 18).applyQuaternion(_flatQuat);
      const desired = planeRig.position.clone().add(_behind);
      camera.position.lerp(desired, 1 - Math.exp(-dt * 4));
      camera.up.set(0, 1, 0);
      _lookAt.copy(planeRig.position).addScaledVector(_forward, 8);
      camera.lookAt(_lookAt);
    }

    // 내비게이션 경로 기록 (너무 자주 찍지 않도록 간격을 둠)
    navSampleTimer += dt;
    if (navSampleTimer > 0.25) {
      navSampleTimer = 0;
      navTrail.push({ x: planeRig.position.x, z: planeRig.position.z });
      if (navTrail.length > 60) navTrail.shift();
    }
    drawNav();

    renderer.render(scene, camera);
    animHandle = requestAnimationFrame(tick);
  }

  function start() {
    if (!animHandle) {
      clock.start();
      animHandle = requestAnimationFrame(tick);
    }
  }

  function stop() {
    if (animHandle) {
      cancelAnimationFrame(animHandle);
      animHandle = null;
    }
  }

  function resize() {
    const { clientWidth, clientHeight } = canvas;
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(clientWidth, clientHeight, false);
  }

  function resetFlight() {
    planeRig.position.set(0, 150, 0);
    planeRig.rotation.set(0, 0, 0);
    ground.position.set(0, 0, 0);
    state.bank = 0;
    state.steer = { yaw: 0, pitch: 0 };
    navStart = { x: 0, z: 0 };
    navTrail.length = 0;
    navTrail.push({ x: 0, z: 0 });
    camera.position.copy(planeRig.position);
    camera.quaternion.copy(planeRig.quaternion);

    // 활주로도 새 비행 시작 지점부터 다시 깔아준다
    spawnPos = planeRig.position.clone();
    nextMilestoneS = PATH_MILESTONE_SPACING;
    rebuildPath();
  }

  window.addEventListener('resize', resize);
  resize();

  return { applyWeather, setSteer, start, stop, resize, resetFlight, setViewMode, setDifficulty };
}
