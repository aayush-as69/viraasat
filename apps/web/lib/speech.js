// Speech helpers shared by intake and other areas.
//
// Read-aloud uses the browser's on-device speechSynthesis. Pass only question text, instructions or approved
// explanations: never names, amounts, account details or other private text, unless the person asked for it.
//
// Recording uses MediaRecorder. Microphone permission (the browser prompt) is NOT consent to upload: the
// caller must first record speech consent with grantSpeechConsent(), which the server checks before it sends
// any audio to the speech provider. Audio stays in memory as a Blob and is never stored.

import { api } from './api';

export const MAX_CLIP_MS = 30_000; // the speech provider accepts clips up to 30 seconds

// ---------------------------------------------------------------- read-aloud

export function canSpeak() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance !== 'undefined';
}

/** Best on-device voice for a BCP-47 tag such as 'hi-IN' or 'en-IN'; falls back to the same base language. */
export function pickVoice(lang) {
  if (!canSpeak()) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const want = String(lang || '').toLowerCase();
  const base = want.split('-')[0];
  return (
    voices.find((v) => v.lang?.toLowerCase() === want && v.localService) ||
    voices.find((v) => v.lang?.toLowerCase() === want) ||
    voices.find((v) => v.lang?.toLowerCase().split(/[-_]/)[0] === base) ||
    null
  );
}

/** Is there a voice for this language on this device? (Voices can load late; call again after 'voiceschanged'.) */
export function hasVoice(lang) {
  return !!pickVoice(lang);
}

/**
 * Speak text on the device. Returns false when read-aloud is unavailable.
 * onEnd is called when speech ends, is stopped or fails.
 */
export function speak(text, lang, { onEnd, rate = 0.95 } = {}) {
  if (!canSpeak() || !text) return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new window.SpeechSynthesisUtterance(String(text));
  u.lang = lang || 'en-IN';
  const v = pickVoice(u.lang);
  if (v) u.voice = v;
  u.rate = rate;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    onEnd?.();
  };
  u.onend = finish;
  u.onerror = finish;
  synth.speak(u);
  return true;
}

export function stopSpeaking() {
  if (canSpeak()) window.speechSynthesis.cancel();
}

// ---------------------------------------------------------------- recording

export function canRecord() {
  return typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof window.MediaRecorder !== 'undefined';
}

const PREFERRED_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/ogg', 'audio/mp4'];

export function pickMimeType() {
  if (typeof window === 'undefined' || typeof window.MediaRecorder === 'undefined') return '';
  return PREFERRED_TYPES.find((t) => window.MediaRecorder.isTypeSupported?.(t)) || '';
}

/** 'audio/webm;codecs=opus' → 'audio/webm' (the server checks the base type). */
export function baseMime(type) {
  return String(type || '').split(';')[0].trim().toLowerCase();
}

/** Map a getUserMedia / MediaRecorder failure to a stable code for the UI. */
export function micErrorCode(err) {
  const n = err?.name || '';
  if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError') return 'mic_denied';
  if (n === 'NotFoundError' || n === 'DevicesNotFoundError' || n === 'OverconstrainedError') return 'no_mic';
  if (n === 'NotReadableError' || n === 'TrackStartError') return 'mic_busy';
  return 'record_failed';
}

/**
 * Start recording from the microphone. Resolves to a controller once recording has begun:
 *   { stop(): Promise<Blob>, cancel(): void, startedAt, mimeType }
 * The clip stops on its own at maxMs and calls onAutoStop(blob).
 * Rejects with an Error whose .code is from micErrorCode().
 */
export async function startRecording({ maxMs = MAX_CLIP_MS, onAutoStop } = {}) {
  if (!canRecord()) {
    const e = new Error('Recording is not supported in this browser');
    e.code = 'unsupported';
    throw e;
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch (err) {
    const e = new Error('Microphone unavailable');
    e.code = micErrorCode(err);
    throw e;
  }
  const mimeType = pickMimeType();
  let rec;
  try {
    rec = new window.MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  } catch (err) {
    stream.getTracks().forEach((t) => t.stop());
    const e = new Error('Recorder could not start');
    e.code = 'record_failed';
    throw e;
  }
  const chunks = [];
  let cancelled = false;
  let resolveStop;
  const stopped = new Promise((r) => (resolveStop = r));
  rec.ondataavailable = (ev) => {
    if (ev.data && ev.data.size) chunks.push(ev.data);
  };
  rec.onstop = () => {
    stream.getTracks().forEach((t) => t.stop());
    const blob = cancelled ? null : new Blob(chunks, { type: baseMime(rec.mimeType || mimeType) || 'audio/webm' });
    chunks.length = 0;
    resolveStop(blob);
  };
  rec.start(250);
  const startedAt = Date.now();
  const timer = setTimeout(async () => {
    if (rec.state !== 'inactive') {
      rec.stop();
      const blob = await stopped;
      if (blob) onAutoStop?.(blob);
    }
  }, maxMs);
  return {
    startedAt,
    mimeType: baseMime(rec.mimeType || mimeType),
    async stop() {
      clearTimeout(timer);
      if (rec.state !== 'inactive') rec.stop();
      return stopped;
    },
    cancel() {
      clearTimeout(timer);
      cancelled = true;
      if (rec.state !== 'inactive') rec.stop();
      else stream.getTracks().forEach((t) => t.stop());
    },
  };
}

// ---------------------------------------------------------------- server calls

function csrfHeaders(csrf) {
  return csrf ? { 'x-csrf-token': csrf } : {};
}

/** Record the person's consent to send speech audio to the speech provider (separate from microphone permission). */
export function grantSpeechConsent(csrf) {
  return api('/v1/consents', { method: 'POST', body: { kind: 'speech', granted: true }, headers: csrfHeaders(csrf) });
}

export function revokeSpeechConsent(csrf) {
  return api('/v1/consents', { method: 'POST', body: { kind: 'speech', granted: false }, headers: csrfHeaders(csrf) });
}

/** Send one clip for transcription. language is an app locale code: 'en', 'hi', 'hi-Latn' or 'mr'. */
export function transcribe(blob, language, csrf) {
  const form = new FormData();
  form.append('language', language);
  const type = baseMime(blob.type) || 'audio/webm';
  const ext = type.includes('ogg') ? 'ogg' : type.includes('mp4') ? 'm4a' : 'webm';
  form.append('audio', new File([blob], `clip.${ext}`, { type }));
  return api('/v1/speech/transcribe', { method: 'POST', form, headers: csrfHeaders(csrf), timeoutMs: 45_000 });
}

/** What capabilities say about speech input: 'ready', 'missing_credentials', 'error' or 'unknown' (not loaded). */
export function speechProviderState(capabilities) {
  if (!capabilities) return 'unknown';
  return capabilities.providers?.gnani?.state || 'unknown';
}
