// 브라우저 내장 음성 합성(Web Speech API)으로 글을 못 읽는 학생도 화면 내용을 들을 수 있게 함.
// 외부 음원/서비스 없이 동작하며, 기존 소리 음소거 버튼과 상태를 공유한다.
import { isMuted } from './audio.js';

let koreanVoice = null;

function pickVoice() {
  if (!('speechSynthesis' in window)) return;
  const voices = window.speechSynthesis.getVoices();
  koreanVoice = voices.find((v) => v.lang === 'ko-KR') || voices.find((v) => v.lang.startsWith('ko')) || null;
}

if ('speechSynthesis' in window) {
  pickVoice();
  window.speechSynthesis.onvoiceschanged = pickVoice;
}

export function speak(text) {
  if (!('speechSynthesis' in window) || isMuted()) return;
  window.speechSynthesis.cancel(); // 겹쳐 말하지 않도록 이전 발화를 멈추고 새로 말함
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'ko-KR';
  utter.rate = 0.95;
  utter.pitch = 1.05;
  if (koreanVoice) utter.voice = koreanVoice;
  window.speechSynthesis.speak(utter);
}

export function stopSpeaking() {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}
