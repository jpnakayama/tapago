/** Bips com Web Audio. O contexto precisa ser destravado por um toque do usuário. */
let ctx: AudioContext | null = null;

export function unlockAudio(): void {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

export interface Tone {
  /** Segundos depois do início da sequência. */
  at: number;
  frequency: number;
  duration: number;
}

export const END_OF_REST: Tone[] = [
  { at: 0, frequency: 880, duration: 0.15 },
  { at: 0.25, frequency: 880, duration: 0.15 },
  { at: 0.5, frequency: 1320, duration: 0.4 },
];

/**
 * Agenda uma sequência de bips para daqui a `delaySeconds`. É o relógio do áudio que dispara,
 * então o bip sai na hora mesmo se o navegador atrasar os timers da página.
 * Devolve a função que cancela.
 */
export function scheduleTones(tones: Tone[], delaySeconds = 0): () => void {
  if (!ctx) return () => {};
  const audio = ctx;
  if (audio.state === 'suspended') void audio.resume();
  const start = audio.currentTime + Math.max(0, delaySeconds);
  const nodes = tones.map((tone) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = tone.frequency;
    const t0 = start + tone.at;
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(0.4, t0 + 0.01);
    gain.gain.setValueAtTime(0.4, t0 + tone.duration - 0.02);
    gain.gain.linearRampToValueAtTime(0, t0 + tone.duration);
    osc.connect(gain).connect(audio.destination);
    osc.start(t0);
    osc.stop(t0 + tone.duration + 0.02);
    return osc;
  });
  return () => {
    for (const osc of nodes) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        /* já terminou */
      }
    }
  };
}

export function vibrate(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* sem suporte */
  }
}
