import { API_URL } from '../api/client';

const SPEECH_LOCALE_MAP = {
  en: 'en-IN',
  hi: 'hi-IN',
  mai: 'hi-IN',
  bho: 'hi-IN',
  bn: 'bn-IN',
  mr: 'mr-IN',
  gu: 'gu-IN',
  pa: 'pa-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  kn: 'kn-IN',
  ml: 'ml-IN',
  or: 'or-IN',
  as: 'as-IN',
};

let activeAudio = null;
let activeAudioUrl = null;
let activePlayId = 0;

function pickRecorderMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // Ignore probe errors
    }
  }
  return '';
}

function extensionFromMime(mime) {
  if (!mime) return 'webm';
  if (mime.includes('mp4')) return 'm4a';
  if (mime.includes('ogg')) return 'ogg';
  if (mime.includes('wav')) return 'wav';
  return 'webm';
}

function friendlyMicError(err) {
  const name = err?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return 'Microphone permission denied. Please allow mic access in your browser address bar and try again.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No microphone detected on this device.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Microphone is busy in another app. Close other mic apps and retry.';
  }
  return err?.message || 'Could not capture voice input. Please try again.';
}

/**
 * Starts browser microphone recording and transcribes via Groq Whisper (/api/voice-transcribe).
 * Works across Brave, Chrome, Safari, Firefox, and mobile browsers.
 * Falls back to Web Speech API only if MediaRecorder/getUserMedia is unavailable.
 * Returns a handle { stop() } so clicking Listen again immediately stops & submits.
 */
export async function startVoiceCapture({
  lang = 'en',
  onListeningChange,
  onTranscribingChange,
  onTranscript,
  onError,
}) {
  const supportsMediaRecorder =
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== 'undefined';

  if (!supportsMediaRecorder) {
    return startLegacySpeechRecognition({ lang, onListeningChange, onTranscript, onError });
  }

  let stream = null;
  let recorder = null;
  let audioCtx = null;
  let vadRaf = 0;
  let maxTimer = 0;
  let stopped = false;
  const chunks = [];

  const cleanupAudioGraph = () => {
    if (vadRaf) cancelAnimationFrame(vadRaf);
    if (maxTimer) clearTimeout(maxTimer);
    if (audioCtx) {
      audioCtx.close().catch(() => {});
      audioCtx = null;
    }
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      stream = null;
    }
  };

  const stopRecording = () => {
    if (stopped) return;
    stopped = true;
    onListeningChange?.(false);
    try {
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
        return;
      }
    } catch {
      // Fallback cleanup below
    }
    cleanupAudioGraph();
  };

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
  } catch (err) {
    cleanupAudioGraph();
    onListeningChange?.(false);
    onError?.(friendlyMicError(err));
    return null;
  }

  try {
    const mimeType = pickRecorderMimeType();
    recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    const actualMime = recorder.mimeType || mimeType || 'audio/webm';

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.onerror = () => {
      cleanupAudioGraph();
      onListeningChange?.(false);
      onError?.('Recording interrupted. Please try again.');
    };

    recorder.onstop = async () => {
      cleanupAudioGraph();
      onListeningChange?.(false);

      const blob = new Blob(chunks, { type: actualMime });
      if (blob.size < 450) {
        onError?.('No clear audio captured. Speak closer to the mic and tap Stop.');
        return;
      }

      onTranscribingChange?.(true);
      try {
        const ext = extensionFromMime(actualMime);
        const form = new FormData();
        form.append('file', blob, `voice.${ext}`);
        form.append('language', lang || 'en');

        const res = await fetch(`${API_URL}/api/voice-transcribe`, {
          method: 'POST',
          body: form,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(typeof data?.detail === 'string' ? data.detail : `Transcription failed (${res.status})`);
        }
        const text = (data?.text || '').trim();
        if (!text) {
          throw new Error('Could not understand speech. Please speak clearly and try again.');
        }
        onTranscript?.(text);
      } catch (err) {
        onError?.(err?.message || 'Voice transcription failed. Please try again.');
      } finally {
        onTranscribingChange?.(false);
      }
    };

    recorder.start(250);
    onListeningChange?.(true);

    // Calibrated silence auto-stop (stops ~1.8s after user finishes speaking)
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        audioCtx = new AudioCtx();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 1024;
        source.connect(analyser);
        const samples = new Float32Array(analyser.fftSize);
        const startedAt = Date.now();
        let ambientSum = 0;
        let ambientCount = 0;
        let speechSeen = false;
        let lastSpeechAt = startedAt;

        const monitor = () => {
          if (stopped || !recorder || recorder.state === 'inactive') return;
          analyser.getFloatTimeDomainData(samples);
          let sumSq = 0;
          for (let i = 0; i < samples.length; i += 1) sumSq += samples[i] * samples[i];
          const rms = Math.sqrt(sumSq / samples.length);
          const now = Date.now();

          if (now - startedAt < 350) {
            ambientSum += rms;
            ambientCount += 1;
          } else {
            const baseline = ambientCount > 0 ? ambientSum / ambientCount : 0.01;
            const threshold = Math.max(0.015, baseline * 2.3);
            if (rms > threshold) {
              speechSeen = true;
              lastSpeechAt = now;
            } else if (speechSeen && now - startedAt > 1200 && now - lastSpeechAt > 1800) {
              stopRecording();
              return;
            }
          }
          vadRaf = requestAnimationFrame(monitor);
        };
        vadRaf = requestAnimationFrame(monitor);
      }
    } catch {
      // If AudioContext fails, manual stop and 18s safety cap remain active
    }

    maxTimer = setTimeout(() => {
      stopRecording();
    }, 18000);

    return { stop: stopRecording };
  } catch (err) {
    cleanupAudioGraph();
    onListeningChange?.(false);
    onError?.(friendlyMicError(err));
    return null;
  }
}

function startLegacySpeechRecognition({ lang, onListeningChange, onTranscript, onError }) {
  const SpeechRec = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
  if (!SpeechRec) {
    onError?.('Voice recording is not supported in this browser. Please allow microphone access or type your question.');
    return null;
  }
  const rec = new SpeechRec();
  rec.lang = SPEECH_LOCALE_MAP[lang] || 'en-IN';
  rec.interimResults = false;
  onListeningChange?.(true);

  rec.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript || '';
    onListeningChange?.(false);
    if (transcript) onTranscript?.(transcript);
  };
  rec.onerror = (ev) => {
    onListeningChange?.(false);
    if (ev?.error === 'not-allowed') {
      onError?.('Microphone permission denied. Please allow microphone access in your browser.');
    } else if (ev?.error === 'network') {
      onError?.('Browser speech server blocked. Please check connection or use Chrome/HTTPS.');
    } else {
      onError?.('Could not capture voice input. Please try again.');
    }
  };
  rec.onend = () => onListeningChange?.(false);

  try {
    rec.start();
    return {
      stop: () => {
        try {
          rec.stop();
        } catch {
          // ignore
        }
        onListeningChange?.(false);
      },
    };
  } catch {
    onListeningChange?.(false);
    onError?.('Could not start voice dictation.');
    return null;
  }
}

export function stopSpeaking() {
  activePlayId += 1;
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudio = null;
  }
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      window.__ksUtterance = null;
    } catch {
      // ignore
    }
  }
}

function cleanSpeechText(raw) {
  return String(raw || '')
    .replace(/[#*`_~>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitSpeechChunks(text, limit = 160) {
  const chunks = [];
  let rest = text;
  while (rest) {
    if (rest.length <= limit) {
      chunks.push(rest);
      break;
    }
    const win = rest.slice(0, limit);
    let idx = Math.max(win.lastIndexOf('। '), win.lastIndexOf('. '), win.lastIndexOf('! '), win.lastIndexOf('? '), win.lastIndexOf(' '));
    if (idx < 25) idx = limit;
    chunks.push(rest.slice(0, idx + 1).trim());
    rest = rest.slice(idx + 1).trim();
  }
  return chunks.filter(Boolean);
}

function speakWithBrowserSynthesis(text, lang, playId, onSpeakingChange, onError) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onSpeakingChange?.(false);
    onError?.('Audio playback is unavailable in this browser.');
    return;
  }
  const locale = SPEECH_LOCALE_MAP[lang] || 'en-IN';
  const chunks = splitSpeechChunks(text, 160);
  if (!chunks.length) {
    onSpeakingChange?.(false);
    return;
  }

  const pickVoice = () => {
    const voices = window.speechSynthesis.getVoices() || [];
    const base = locale.split('-')[0].toLowerCase();
    return (
      voices.find((v) => v.lang?.toLowerCase() === locale.toLowerCase()) ||
      voices.find((v) => v.lang?.toLowerCase().startsWith(base)) ||
      null
    );
  };

  let idx = 0;
  const speakNext = () => {
    if (playId !== activePlayId) return;
    if (idx >= chunks.length) {
      onSpeakingChange?.(false);
      return;
    }
    const u = new SpeechSynthesisUtterance(chunks[idx]);
    u.lang = locale;
    const matched = pickVoice();
    if (matched) u.voice = matched;
    u.rate = 0.98;
    window.__ksUtterance = u; // Prevent Chrome GC mid-speech
    u.onend = () => {
      idx += 1;
      speakNext();
    };
    u.onerror = () => {
      if (playId === activePlayId) {
        onSpeakingChange?.(false);
        onError?.('Could not play voice output on this browser.');
      }
    };
    window.speechSynthesis.speak(u);
  };

  window.speechSynthesis.cancel();
  setTimeout(speakNext, 60);
}

/**
 * Speaks AI answers aloud across all 14 Indian languages.
 * Tries backend MP3 TTS first (works reliably in Brave/Chrome/Safari without OS voice packs),
 * then falls back to chunked browser SpeechSynthesis.
 */
export async function speakText({ text, lang = 'en', onSpeakingChange, onError }) {
  const cleaned = cleanSpeechText(text);
  if (!cleaned) return;

  stopSpeaking();
  const playId = activePlayId;
  const audio = new Audio();
  activeAudio = audio;
  onSpeakingChange?.(true);

  try {
    const res = await fetch(`${API_URL}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: cleaned, language: lang || 'en' }),
    });
    if (playId !== activePlayId) return;
    if (!res.ok) throw new Error('Backend TTS unavailable');

    const mp3Blob = await res.blob();
    if (playId !== activePlayId) return;

    const url = URL.createObjectURL(mp3Blob);
    activeAudioUrl = url;
    audio.src = url;

    audio.onended = () => {
      if (playId === activePlayId) {
        stopSpeaking();
        onSpeakingChange?.(false);
      }
    };
    audio.onerror = () => {
      if (playId === activePlayId) {
        stopSpeaking();
        speakWithBrowserSynthesis(cleaned, lang, playId, onSpeakingChange, onError);
      }
    };

    await audio.play();
  } catch {
    if (playId === activePlayId) {
      speakWithBrowserSynthesis(cleaned, lang, playId, onSpeakingChange, onError);
    }
  }
}
