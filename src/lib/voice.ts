import { useSyncExternalStore } from 'react';

/** Voz que anuncia os blocos do timer, usando a síntese de fala do próprio aparelho. */
const KEY = 'treinos:voice';
const listeners = new Set<() => void>();

export const voiceSupported = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window;

export function isVoiceOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setVoiceOn(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* vale só para esta sessão */
  }
  if (!on) stopSpeaking();
  listeners.forEach((l) => l());
}

export function useVoiceOn(): boolean {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, isVoiceOn);
}

/** Fala o texto em português, interrompendo o que estiver sendo dito. Sem voz no aparelho, não faz nada. */
export function speak(text: string): void {
  if (!voiceSupported() || !isVoiceOn()) return;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'pt-BR';
    const voices = synth.getVoices();
    const lang = (v: SpeechSynthesisVoice) => v.lang.replace('_', '-').toLowerCase();
    const voice = voices.find((v) => lang(v) === 'pt-br') ?? voices.find((v) => lang(v).startsWith('pt'));
    if (voice) utterance.voice = voice;
    utterance.rate = 1.05;
    synth.speak(utterance);
  } catch {
    /* síntese de fala indisponível */
  }
}

export function stopSpeaking(): void {
  try {
    if (voiceSupported()) window.speechSynthesis.cancel();
  } catch {
    /* nada a interromper */
  }
}
