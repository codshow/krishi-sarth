import { useEffect } from 'react';

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'TEXTAREA', 'INPUT', 'SVG']);
const MEM_CACHE = new Map();
const ORIG_MAP = new WeakMap();
const WRITTEN_MAP = new WeakMap();
const TRACKED_NODES = new Set();
const ORIG_PH_MAP = new WeakMap();
const WRITTEN_PH_MAP = new WeakMap();
const TRACKED_INPUTS = new Set();

function loadLangCache(lang) {
  if (MEM_CACHE.has(lang)) return MEM_CACHE.get(lang);
  let obj = {};
  try {
    const raw = localStorage.getItem(`ks_dom_tr_v3_${lang}`);
    if (raw) obj = JSON.parse(raw) || {};
  } catch {}
  MEM_CACHE.set(lang, obj);
  return obj;
}

function saveLangCache(lang, obj) {
  MEM_CACHE.set(lang, obj);
  try {
    localStorage.setItem(`ks_dom_tr_v3_${lang}`, JSON.stringify(obj));
  } catch {}
}

function shouldSkipText(trimmed) {
  if (!trimmed || trimmed.length < 2 || trimmed.length > 260) return true;
  if (!/[A-Za-z]{2,}/.test(trimmed)) return true;
  if (/@|https?:\/\/|localhost:\d+/i.test(trimmed)) return true;
  if (/^[\d\s₹Rs.,:%+\-–—•/()]+$/i.test(trimmed)) return true;
  if (/^KS-[A-Z0-9-]+$/i.test(trimmed)) return true;
  return false;
}

function restoreOriginals() {
  for (const node of Array.from(TRACKED_NODES)) {
    if (!node.isConnected) {
      TRACKED_NODES.delete(node);
      continue;
    }
    const orig = ORIG_MAP.get(node);
    const written = WRITTEN_MAP.get(node);
    if (orig && written && node.nodeValue === written) {
      node.nodeValue = orig;
      WRITTEN_MAP.delete(node);
    }
  }
  for (const el of Array.from(TRACKED_INPUTS)) {
    if (!el.isConnected) {
      TRACKED_INPUTS.delete(el);
      continue;
    }
    const orig = ORIG_PH_MAP.get(el);
    const written = WRITTEN_PH_MAP.get(el);
    if (orig && written && el.getAttribute('placeholder') === written) {
      el.setAttribute('placeholder', orig);
      WRITTEN_PH_MAP.delete(el);
    }
  }
}

export function useDomAutoTranslate(lang, activeTab, apiUrl = '') {
  useEffect(() => {
    restoreOriginals();
    if (!lang || lang === 'en') {
      return undefined;
    }

    let cancelled = false;
    let timer = null;
    let isTranslating = false;
    let needsRescan = false;

    const collectAndTranslate = async () => {
      if (cancelled) return;
      if (isTranslating) {
        needsRescan = true;
        return;
      }
      isTranslating = true;
      needsRescan = false;

      try {
        const cache = loadLangCache(lang);
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const pendingNodes = [];
        const pendingInputs = [];
        const uniqueStrings = new Set();

        let current;
        while ((current = walker.nextNode())) {
          const parent = current.parentElement;
          if (!parent) continue;
          if (SKIP_TAGS.has(parent.tagName)) continue;
          if (parent.closest('[data-no-translate="true"]')) continue;

          const rawVal = current.nodeValue || '';
          const trimmed = rawVal.trim();
          if (!trimmed) continue;

          if (WRITTEN_MAP.get(current) === rawVal) continue;
          if (shouldSkipText(trimmed)) continue;

          if (!ORIG_MAP.has(current)) {
            ORIG_MAP.set(current, rawVal);
          }
          const origRaw = ORIG_MAP.get(current);
          const origTrimmed = origRaw.trim();
          TRACKED_NODES.add(current);

          const cachedTr = cache[origTrimmed];
          if (cachedTr && cachedTr !== origTrimmed) {
            const lead = origRaw.match(/^\s*/)?.[0] || '';
            const trail = origRaw.match(/\s*$/)?.[0] || '';
            const finalStr = `${lead}${cachedTr}${trail}`;
            if (current.nodeValue !== finalStr) {
              current.nodeValue = finalStr;
              WRITTEN_MAP.set(current, finalStr);
            }
          } else {
            pendingNodes.push({ node: current, origRaw, origTrimmed });
            uniqueStrings.add(origTrimmed);
          }
        }

        // Also translate input/textarea placeholders (non-email, non-code)
        document.querySelectorAll('input[placeholder], textarea[placeholder]').forEach((el) => {
          if (el.closest('[data-no-translate="true"]')) return;
          const ph = (el.getAttribute('placeholder') || '').trim();
          if (!ph || WRITTEN_PH_MAP.get(el) === ph || shouldSkipText(ph)) return;
          if (!ORIG_PH_MAP.has(el)) ORIG_PH_MAP.set(el, ph);
          const origPh = ORIG_PH_MAP.get(el);
          TRACKED_INPUTS.add(el);
          const cachedTr = cache[origPh];
          if (cachedTr && cachedTr !== origPh) {
            el.setAttribute('placeholder', cachedTr);
            WRITTEN_PH_MAP.set(el, cachedTr);
          } else {
            pendingInputs.push({ el, origPh });
            uniqueStrings.add(origPh);
          }
        });

        const missing = Array.from(uniqueStrings);
        if (missing.length === 0 || cancelled) return;

        for (let i = 0; i < missing.length; i += 35) {
          if (cancelled) break;
          const batch = missing.slice(i, i + 35);
          const res = await fetch(`${apiUrl}/api/translate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ language: lang, texts: batch }),
          });
          if (!res.ok) continue;
          const data = await res.json().catch(() => null);
          const trs = data?.translations;
          if (!Array.isArray(trs) || trs.length !== batch.length) continue;

          let updatedCache = false;
          batch.forEach((origStr, idx) => {
            const trVal = String(trs[idx] || '').trim();
            if (trVal && trVal !== origStr) {
              cache[origStr] = trVal;
              updatedCache = true;
            }
          });
          if (updatedCache) saveLangCache(lang, cache);
        }

        if (cancelled) return;
        for (const item of pendingNodes) {
          if (!item.node.isConnected) continue;
          const trVal = cache[item.origTrimmed];
          if (!trVal || trVal === item.origTrimmed) continue;
          const lead = item.origRaw.match(/^\s*/)?.[0] || '';
          const trail = item.origRaw.match(/\s*$/)?.[0] || '';
          const finalStr = `${lead}${trVal}${trail}`;
          item.node.nodeValue = finalStr;
          WRITTEN_MAP.set(item.node, finalStr);
        }
        for (const item of pendingInputs) {
          if (!item.el.isConnected) continue;
          const trVal = cache[item.origPh];
          if (!trVal || trVal === item.origPh) continue;
          item.el.setAttribute('placeholder', trVal);
          WRITTEN_PH_MAP.set(item.el, trVal);
        }
      } catch {
        // silent fallback to existing UI text
      } finally {
        isTranslating = false;
        if (!cancelled && needsRescan) {
          needsRescan = false;
          schedulePass(80);
        }
      }
    };

    const schedulePass = (delay = 140) => {
      clearTimeout(timer);
      timer = setTimeout(collectAndTranslate, delay);
    };

    schedulePass(80);

    const observer = new MutationObserver(() => {
      if (isTranslating) {
        needsRescan = true;
      } else {
        schedulePass(140);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      cancelled = true;
      clearTimeout(timer);
      observer.disconnect();
      restoreOriginals();
    };
  }, [lang, activeTab, apiUrl]);
}
