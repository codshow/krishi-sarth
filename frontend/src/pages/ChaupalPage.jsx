import React, { useEffect, useState, useRef } from 'react';
import { MessageSquare, Mic, Square, Volume2, VolumeX, ThumbsUp, Send } from 'lucide-react';
import { apiFetch } from '../api/client';
import { startVoiceCapture, speakText, stopSpeaking } from '../utils/voice';

export default function ChaupalPage({ lang, userSession, onOpenAuth, onNotify }) {
  const [posts, setPosts] = useState([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [replyMap, setReplyMap] = useState({});
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [speakingPostId, setSpeakingPostId] = useState(null);
  const recRef = useRef(null);

  const loadPosts = () => {
    apiFetch('/api/chaupal')
      .then((d) => setPosts(d.posts || []))
      .catch(() => {});
  };

  useEffect(() => {
    loadPosts();
    return () => {
      recRef.current?.stop();
      stopSpeaking();
    };
  }, []);

  const handleVoicePost = async () => {
    if (listening && recRef.current) {
      recRef.current.stop();
      recRef.current = null;
      return;
    }
    recRef.current = await startVoiceCapture({
      lang,
      onListeningChange: setListening,
      onTranscribingChange: setTranscribing,
      onTranscript: (txt) => {
        setContent((prev) => (prev ? `${prev} ${txt}` : txt));
        if (!title.trim()) setTitle(txt.slice(0, 64));
      },
      onError: (msg) => onNotify('error', msg),
    });
  };

  const handleCreatePost = async (e) => {
    e.preventDefault();
    if (!userSession?.token) {
      onOpenAuth('farmer');
      return;
    }
    if (!title.trim() || !content.trim()) return;
    try {
      const d = await apiFetch('/api/chaupal', {
        method: 'POST',
        body: JSON.stringify({ title: title.trim(), content: content.trim(), language: lang, audio_hint: 'voice/text post' }),
      });
      setPosts((prev) => [d.post, ...prev]);
      setTitle('');
      setContent('');
      onNotify('success', 'Posted to Village Chaupal!');
    } catch (err) {
      onNotify('error', err.message);
    }
  };

  const handleLike = async (postId) => {
    try {
      const d = await apiFetch(`/api/chaupal/${postId}/like`, { method: 'POST' });
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, likes: d.post.likes } : p)));
    } catch {}
  };

  const handleReply = async (postId) => {
    if (!userSession?.token) {
      onOpenAuth('farmer');
      return;
    }
    const text = (replyMap[postId] || '').trim();
    if (!text) return;
    try {
      const d = await apiFetch(`/api/chaupal/${postId}/reply`, {
        method: 'POST',
        body: JSON.stringify({ content: text, language: lang }),
      });
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, replies: [...(p.replies || []), d.reply] } : p))
      );
      setReplyMap((prev) => ({ ...prev, [postId]: '' }));
    } catch (err) {
      onNotify('error', err.message);
    }
  };

  const toggleSpeakPost = (post) => {
    if (speakingPostId === post.id) {
      stopSpeaking();
      setSpeakingPostId(null);
      return;
    }
    speakText({
      text: `${post.title}. ${post.content}`,
      lang: post.language || lang,
      onSpeakingChange: (on) => setSpeakingPostId(on ? post.id : null),
    });
  };

  return (
    <section className="w-full max-w-[1600px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-3 sm:pt-6 space-y-4">
      <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] p-4 sm:p-8 shadow-sm space-y-5">
        <div className="border-b border-[#F0ECE4] pb-3.5">
          <span className="px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-[#EAF5EE] text-[#1B6B3A] text-[10px] sm:text-[11px] font-bold uppercase">Voice-Enabled Community</span>
          <h2 className="text-xl sm:text-3xl font-extrabold mt-1 flex items-center gap-2">
            <MessageSquare className="w-6 h-6 sm:w-7 sm:h-7 text-[#1B6B3A] shrink-0" /> Kisan Voice Chaupal Forum
          </h2>
          <p className="text-xs sm:text-sm text-[#5B645F] mt-1">
            Record or write regional crop tips, pest fixes &amp; vehicle-sharing calls — listen aloud in any browser.
          </p>
        </div>

        <form onSubmit={handleCreatePost} className="p-3 sm:p-4 rounded-2xl bg-[#FAF8F5] border border-[#E8E4DC] space-y-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Topic (e.g. Onion storage or PMKSY drip)" className="w-full px-3 py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs sm:text-sm font-semibold" />
          <textarea rows={2} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Speak or write your tip for fellow farmers..." className="w-full px-3 py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs sm:text-sm" />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleVoicePost}
              disabled={transcribing}
              className={`px-3.5 py-2 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 ${
                listening ? 'bg-[#D95D24] border-[#D95D24] text-white animate-pulse' : 'bg-white border-[#DCD7CD] text-[#1A1F1C]'
              }`}
            >
              {listening ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-3.5 h-3.5" />}
              {listening ? 'Stop' : transcribing ? 'Transcribing...' : 'Voice Note'}
            </button>
            <button type="submit" className="px-5 py-2 rounded-full bg-[#1B6B3A] text-white text-xs font-extrabold">
              Post &rarr;
            </button>
          </div>
        </form>

        <div className="space-y-4">
          {posts.map((p) => (
            <div key={p.id} className="p-5 rounded-3xl border border-[#E8E4DC] bg-[#FAF8F5] space-y-3">
              <div className="flex flex-wrap justify-between items-start gap-2">
                <div>
                  <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#DCD7CD] text-[10px] font-bold uppercase text-[#1B6B3A]">
                    {p.author_name} &bull; {p.language?.toUpperCase()}
                  </span>
                  <h3 className="text-base font-extrabold text-[#1A1F1C] mt-1">{p.title}</h3>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => toggleSpeakPost(p)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1 border ${
                      speakingPostId === p.id ? 'bg-[#D95D24] border-[#D95D24] text-white' : 'bg-white border-[#CBE7D5] text-[#1B6B3A]'
                    }`}
                  >
                    {speakingPostId === p.id ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    {speakingPostId === p.id ? 'Stop' : 'Listen'}
                  </button>
                  <button type="button" onClick={() => handleLike(p.id)} className="px-3 py-1.5 rounded-full bg-white border border-[#DCD7CD] text-xs font-bold inline-flex items-center gap-1">
                    <ThumbsUp className="w-3.5 h-3.5 text-[#1B6B3A]" /> {p.likes}
                  </button>
                </div>
              </div>
              <p className="text-sm text-[#3F4642] leading-relaxed">{p.content}</p>
              <div className="space-y-2 pl-3 border-l-2 border-[#CBE7D5]">
                {p.replies?.map((r) => (
                  <div key={r.id} className="text-xs bg-white p-2.5 rounded-xl border border-[#E8E4DC]">
                    <b>{r.author_name}:</b> {r.content}
                  </div>
                ))}
                <div className="flex gap-1.5 sm:gap-2 min-w-0">
                  <input
                    value={replyMap[p.id] || ''}
                    onChange={(e) => setReplyMap((prev) => ({ ...prev, [p.id]: e.target.value }))}
                    placeholder="Write a helpful reply..."
                    className="flex-1 min-w-0 px-3 py-1.5 rounded-full border border-[#DCD7CD] bg-white text-xs"
                  />
                  <button type="button" onClick={() => handleReply(p.id)} className="px-3 py-1.5 rounded-full bg-[#1B6B3A] text-white text-xs font-bold inline-flex items-center gap-1 shrink-0">
                    <Send className="w-3 h-3" /> Reply
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
