import React, { useState, useRef, useEffect } from 'react';
import { Mic, Square, Volume2, VolumeX, Sparkles, Headphones } from 'lucide-react';
import { apiStream } from '../api/client';
import { startVoiceCapture, speakText, stopSpeaking } from '../utils/voice';

export default function VaniMandiPage({
  lang,
  activeLangObj,
  t,
  voiceKioskMode,
  setVoiceKioskMode,
  weatherSummary,
  vaniQuery,
  setVaniQuery,
  vaniAnswer,
  setVaniAnswer,
  onNotify,
}) {
  const [messages, setMessages] = useState([
    {
      role: 'ai',
      text: `${activeLangObj.native}: ${t.vaniSub}`,
    },
  ]);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [speakingIdx, setSpeakingIdx] = useState(-1);
  const recorderRef = useRef(null);

  useEffect(() => () => {
    recorderRef.current?.stop();
    stopSpeaking();
  }, []);

  const askVani = async (rawQ) => {
    const q = (rawQ ?? vaniQuery).trim();
    if (!q || loading) return;
    stopSpeaking();
    setSpeakingIdx(-1);
    setVaniQuery(q);
    const nextHistory = [...messages, { role: 'user', text: q }];
    setMessages([...nextHistory, { role: 'ai', text: '' }]);
    setLoading(true);
    setVaniAnswer('');

    let accumulated = '';
    await apiStream(
      '/api/vani-advisor/stream',
      {
        query: q,
        language: lang,
        history: nextHistory.slice(-6),
        weather_context: weatherSummary || '',
      },
      (tok) => {
        accumulated += tok;
        setVaniAnswer(accumulated);
        setMessages((prev) => {
          const copy = [...prev];
          copy[copy.length - 1] = { role: 'ai', text: accumulated };
          return copy;
        });
      },
      (fullText) => {
        const finalTxt = (fullText || accumulated || t.heroSub).trim();
        setVaniAnswer(finalTxt);
        setMessages((prev) => {
          const copy = [...prev];
          copy[copy.length - 1] = { role: 'ai', text: finalTxt };
          return copy;
        });
        setLoading(false);
        if (voiceKioskMode) {
          speakText({ text: finalTxt, lang, onSpeakingChange: (on) => setSpeakingIdx(on ? nextHistory.length : -1) });
        }
      },
      (err) => {
        const fallback = accumulated || `${activeLangObj.native}: ${err?.message || 'Could not stream advisor response.'}`;
        setVaniAnswer(fallback);
        setMessages((prev) => {
          const copy = [...prev];
          copy[copy.length - 1] = { role: 'ai', text: fallback };
          return copy;
        });
        setLoading(false);
      }
    );
  };

  // Sync external quick-ask questions cleanly when triggered from TabRichShowcase
  const lastExternalRef = useRef('');
  useEffect(() => {
    if (vaniAnswer && vaniAnswer !== lastExternalRef.current && !loading) {
      lastExternalRef.current = vaniAnswer;
    }
  }, [vaniAnswer, loading]);

  const handleMic = async () => {
    if (listening && recorderRef.current) {
      recorderRef.current.stop();
      recorderRef.current = null;
      return;
    }
    stopSpeaking();
    setSpeakingIdx(-1);
    recorderRef.current = await startVoiceCapture({
      lang,
      onListeningChange: setListening,
      onTranscribingChange: setTranscribing,
      onTranscript: (text) => {
        setVaniQuery(text);
        askVani(text);
      },
      onError: (msg) => onNotify('error', msg),
    });
  };

  const toggleSpeak = (idx, text) => {
    if (speakingIdx === idx) {
      stopSpeaking();
      setSpeakingIdx(-1);
      return;
    }
    speakText({
      text,
      lang,
      onSpeakingChange: (on) => setSpeakingIdx(on ? idx : -1),
      onError: (msg) => onNotify('error', msg),
    });
  };

  return (
    <section className="w-full max-w-[1600px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-3 sm:pt-6 space-y-4">
      <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] p-4 sm:p-8 shadow-sm space-y-4 sm:space-y-5">
        <div className="border-b border-[#F0ECE4] pb-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-[#EAF5EE] text-[#1B6B3A] text-[10px] sm:text-[11px] font-bold uppercase">
              {activeLangObj.native} ({activeLangObj.label}) &bull; Multi-Turn Streaming AI
            </span>
            <h2 className="text-xl sm:text-3xl font-extrabold mt-1">{t.vani}</h2>
            <p className="text-xs sm:text-sm text-[#5B645F] mt-1">{t.vaniSub}</p>
          </div>
          <button
            type="button"
            onClick={() => setVoiceKioskMode(!voiceKioskMode)}
            className={`px-4 py-2 rounded-full border text-xs font-extrabold inline-flex items-center gap-1.5 transition ${
              voiceKioskMode ? 'bg-[#D95D24] border-[#D95D24] text-white' : 'bg-[#FAF8F5] border-[#DCD7CD] text-[#1A1F1C]'
            }`}
          >
            <Headphones className="w-3.5 h-3.5" /> Voice-Guided Auto-Read: {voiceKioskMode ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-bold uppercase text-[#6B726E]">{t.vaniQuickTitle}</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {[t.vaniQ1, t.vaniQ2, t.vaniQ3, t.vaniQ4].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => askVani(q)}
                className="text-left p-3.5 rounded-2xl bg-[#FAF8F5] hover:bg-[#EAF5EE] border border-[#E8E4DC] hover:border-[#1B6B3A] text-xs font-semibold transition"
              >
                &ldquo;{q}&rdquo;
              </button>
            ))}
          </div>
        </div>

        <div className="bg-[#FAF8F5] border border-[#E8E4DC] rounded-3xl p-4 sm:p-5 max-h-96 overflow-y-auto space-y-3">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`p-4 rounded-2xl text-sm leading-relaxed ${
                m.role === 'user'
                  ? 'bg-[#1B6B3A] text-white ml-auto max-w-2xl'
                  : 'bg-white border border-[#CBE7D5] text-[#1A1F1C] mr-auto max-w-3xl space-y-2'
              }`}
            >
              <div className="whitespace-pre-line">{m.text || (loading && idx === messages.length - 1 ? `${t.thinking} (${activeLangObj.native})` : '')}</div>
              {m.role === 'ai' && m.text && (
                <button
                  type="button"
                  onClick={() => toggleSpeak(idx, m.text)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-extrabold transition ${
                    speakingIdx === idx
                      ? 'bg-[#D95D24] border-[#D95D24] text-white'
                      : 'bg-[#FAF8F5] border-[#CBE7D5] text-[#1B6B3A] hover:bg-[#1B6B3A] hover:text-white'
                  }`}
                >
                  {speakingIdx === idx ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  {speakingIdx === idx ? (t.stopSpeaking || 'Stop Audio') : t.listenAloud}
                </button>
              )}
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            askVani(vaniQuery);
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <input
            value={vaniQuery}
            onChange={(e) => setVaniQuery(e.target.value)}
            placeholder={t.vaniInputPh}
            className="flex-1 min-w-0 px-4 py-3 rounded-2xl border-2 border-[#DCD7CD] focus:border-[#1B6B3A] text-base sm:text-sm focus:outline-none"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleMic}
              disabled={loading || transcribing}
              className={`px-4 py-3.5 rounded-2xl border text-sm font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition ${
                listening
                  ? 'bg-[#D95D24] text-white border-[#D95D24] animate-pulse'
                  : transcribing
                    ? 'bg-[#FFF0E8] text-[#B85422] border-[#FDBA74]'
                    : 'bg-[#FAF8F5] border-[#DCD7CD] text-[#1A1F1C] hover:border-[#1B6B3A]'
              }`}
            >
              {listening ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-4 h-4" />}
              <span>
                {listening
                  ? (t.listeningStop || t.listening)
                  : transcribing
                    ? (t.transcribing || 'Transcribing...')
                    : t.speakBtn}
              </span>
            </button>
            <button
              type="submit"
              disabled={loading || listening || transcribing}
              className="flex-1 sm:flex-none px-6 py-3.5 rounded-2xl bg-[#1B6B3A] hover:bg-[#14522C] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" />
              {loading ? t.thinking : t.askAi}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
