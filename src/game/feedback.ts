import { generateHapticFeedback } from "@apps-in-toss/web-framework";

// 소리와 진동. 소리는 파일 없이 브라우저 오디오(Web Audio)로 합성한다.
// 소리 켜기/끄기는 setSoundEnabled로 바꾼다. 진동은 토스 앱의 설정(진동)을 따른다.

type AudioCtor = typeof AudioContext;

let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(on: boolean) {
  enabled = on;
}

// 모바일 웹뷰는 사용자가 화면을 누른 뒤에야 소리를 낼 수 있다. 누르는 순간마다 불러 준다.
export function unlockAudio() {
  if (!ctx) {
    const Ctor: AudioCtor | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
    if (!Ctor) return;
    try {
      ctx = new Ctor();
    } catch {
      return;
    }
  }
  if (ctx.state === "suspended") void ctx.resume().catch(() => {});
}

// 앱이 백그라운드로 가면 소리를 바로 멈추고, 돌아오면 다시 쓸 수 있게 한다
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.hidden) void ctx.suspend().catch(() => {});
    else void ctx.resume().catch(() => {});
  });
}

type Tone = { freq: number; at: number; dur: number; type?: OscillatorType; gain?: number; endFreq?: number };

function play(tones: Tone[]) {
  if (!enabled || !ctx || ctx.state === "closed") return;
  const c = ctx;
  const now = c.currentTime;
  for (const t of tones) {
    const start = now + t.at;
    const osc = c.createOscillator();
    const amp = c.createGain();
    osc.type = t.type ?? "sine";
    osc.frequency.setValueAtTime(t.freq, start);
    if (t.endFreq) osc.frequency.exponentialRampToValueAtTime(t.endFreq, start + t.dur);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(t.gain ?? 0.12, start + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + t.dur);
    osc.connect(amp).connect(c.destination);
    osc.start(start);
    osc.stop(start + t.dur + 0.03);
  }
}

// 높은 등급일수록 높은 음. 한 단계 = 온음 하나.
const noteFor = (tier: number, chain: number) => 330 * 2 ** (((Math.max(tier, 1) - 1) * 2 + chain * 2) / 12);

// 보석이 도착 칸으로 모일 때: 빨려 드는 짧은 소리
export function gatherSound(delay = 0) {
  play([{ freq: 260, endFreq: 640, at: delay, dur: 0.26, type: "sine", gain: 0.07 }]);
}

// 합쳐져 상위 보석이 나타날 때: 맑은 화음 + 반짝임. newTier가 0이면(다이아몬드 소멸) 크게.
export function mergeSound(newTier: number, chain: number, delay = 0) {
  if (newTier === 0) {
    [0, 4, 7, 12, 16].forEach((semi, k) =>
      play([{ freq: 523 * 2 ** (semi / 12), at: delay + k * 0.07, dur: 0.5, type: "triangle", gain: 0.12 }]),
    );
    return;
  }
  const root = noteFor(newTier, chain);
  play([
    { freq: root, at: delay, dur: 0.38, type: "triangle", gain: 0.13 },
    { freq: root * 1.25, at: delay + 0.07, dur: 0.36, type: "triangle", gain: 0.1 },
    { freq: root * 1.5, at: delay + 0.14, dur: 0.34, type: "triangle", gain: 0.09 },
    { freq: root * 4, at: delay + 0.1, dur: 0.18, type: "sine", gain: 0.04 },
  ]);
}

// 새 보석이 하나씩 나타날 때: 통통 튀는 소리(보석 사이 간격은 화면 연출과 같은 80ms)
export function spawnSound(count: number, gapMs = 80) {
  const tones: Tone[] = [];
  for (let k = 0; k < count; k++) {
    tones.push({ freq: 420 + k * 60, endFreq: 760 + k * 60, at: (k * gapMs) / 1000, dur: 0.1, type: "sine", gain: 0.1 });
  }
  play(tones);
}

// 소리를 켰을 때 확인용으로 짧게
export function confirmSound() {
  play([{ freq: 660, endFreq: 880, at: 0, dur: 0.09, type: "sine", gain: 0.1 }]);
}

// 합칠 때 진동. 연쇄가 이어질수록, 최고 등급이 사라질 때 더 세게.
export function mergeHaptic(newTier: number, chain: number) {
  const type = newTier === 0 ? "confetti" : chain > 0 ? "success" : "basicMedium";
  try {
    void generateHapticFeedback({ type }).catch(() => {});
  } catch {
    // 토스 앱 밖이거나 진동이 꺼져 있으면 조용히 넘어간다
  }
}
