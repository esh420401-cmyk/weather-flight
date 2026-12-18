// 외부 음원 파일 없이 Web Audio API로 엔진음(저음 허밍)과 빗소리(화이트노이즈)를 직접 생성.
// 버튼 하나로 전체 음소거/해제가 가능해야 하므로 마스터 게인 노드 하나로 묶어서 관리한다.

let ctx = null;
let masterGain = null;
let engineOsc = null;
let engineGain = null;
let rainNoise = null;
let rainGain = null;
let muted = false;

function ensureContext() {
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  masterGain = ctx.createGain();
  masterGain.gain.value = muted ? 0 : 0.5; // 오디오 켜기 전에 이미 음소거를 눌러놨을 수도 있으니 반영
  masterGain.connect(ctx.destination);

  // 엔진 허밍: 저주파 오실레이터 두 개를 살짝 겹쳐서 단조롭지 않게
  engineGain = ctx.createGain();
  engineGain.gain.value = 0.15;
  engineGain.connect(masterGain);

  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 70;
  engineOsc.connect(engineGain);
  engineOsc.start();

  const engineOsc2 = ctx.createOscillator();
  engineOsc2.type = 'sine';
  engineOsc2.frequency.value = 140;
  const osc2Gain = ctx.createGain();
  osc2Gain.gain.value = 0.5;
  engineOsc2.connect(osc2Gain);
  osc2Gain.connect(engineGain);
  engineOsc2.start();

  // 빗소리: 화이트노이즈 버퍼 루프 + 대역 필터로 부드럽게
  const bufferSize = ctx.sampleRate * 2;
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

  rainNoise = ctx.createBufferSource();
  rainNoise.buffer = noiseBuffer;
  rainNoise.loop = true;

  const rainFilter = ctx.createBiquadFilter();
  rainFilter.type = 'lowpass';
  rainFilter.frequency.value = 1800;

  rainGain = ctx.createGain();
  rainGain.gain.value = 0; // 비 올 때만 올림

  rainNoise.connect(rainFilter);
  rainFilter.connect(rainGain);
  rainGain.connect(masterGain);
  rainNoise.start();
}

export function startAudio() {
  ensureContext();
  if (ctx.state === 'suspended') ctx.resume();
}

export function setRainVolume(active) {
  if (!rainGain) return;
  rainGain.gain.setTargetAtTime(active ? 0.2 : 0, ctx.currentTime, 0.5);
}

export function setEngineActive(active) {
  if (!engineGain) return;
  engineGain.gain.setTargetAtTime(active ? 0.15 : 0, ctx.currentTime, 0.3);
}

// 하늘에 떠 있는 길(구슬)을 지날 때 나는 짧고 밝은 칭찬 효과음.
export function playChime() {
  if (!ctx || !masterGain) return;
  const t0 = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(880, t0);
  osc.frequency.exponentialRampToValueAtTime(1320, t0 + 0.12);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(0.25, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.35);
  osc.connect(g);
  g.connect(masterGain);
  osc.start(t0);
  osc.stop(t0 + 0.4);
}

export function toggleMute() {
  muted = !muted;
  if (masterGain) {
    masterGain.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.1);
  }
  return muted;
}

export function isMuted() {
  return muted;
}
