/* ================================================================
   LinguaFlow v2.1 — Frontend Application
   Fixes: SVG flags (flag-icons), inline search in trigger,
          Enter = select first result, auto-translate
   ================================================================ */
'use strict';

// ── DOM refs ───────────────────────────────────────────────────
const srcTrigger  = document.getElementById('srcTrigger');
const srcInput    = document.getElementById('srcInput');
const srcFlag     = document.getElementById('srcFlag');
const srcDropdown = document.getElementById('srcDropdown');
const srcList     = document.getElementById('srcList');

const tgtTrigger  = document.getElementById('tgtTrigger');
const tgtInput    = document.getElementById('tgtInput');
const tgtFlag     = document.getElementById('tgtFlag');
const tgtDropdown = document.getElementById('tgtDropdown');
const tgtList     = document.getElementById('tgtList');

const swapBtn       = document.getElementById('swapBtn');
const sourceTextEl  = document.getElementById('sourceText');
const outputArea    = document.getElementById('outputArea');
const translateBtn  = document.getElementById('translateBtn');
const clearBtn      = document.getElementById('clearBtn');
const copyBtn       = document.getElementById('copyBtn');
const pasteBtn      = document.getElementById('pasteBtn');
const speakSrcBtn   = document.getElementById('speakSrcBtn');
const speakOutBtn   = document.getElementById('speakOutBtn');
const charCountEl   = document.getElementById('charCount');
const wordCountEl   = document.getElementById('wordCount');
const copyStatus    = document.getElementById('copyStatus');
const detectNotice  = document.getElementById('detectNotice');
const langCountEl   = document.getElementById('langCount');
const toastStack    = document.getElementById('toastStack');
const apiUsedEl     = document.getElementById('apiUsed');

// ── State ──────────────────────────────────────────────────────
let languages         = [];
let srcSelected       = { code: 'en',   name: 'English' };
let tgtSelected       = { code: 'en',   name: 'English' };
let translatedText    = '';
let isTranslating     = false;
let autoTranslateTimer= null;
const AUTO_DELAY      = 800;   // ms debounce
let openSide          = null;
let detectedLang      = null;

// ── Language code → BCP-47 (for Web Speech API) ───────────────
const BCP47 = {
  en:'en-US', es:'es-ES', fr:'fr-FR', de:'de-DE', it:'it-IT',
  pt:'pt-BR', ru:'ru-RU', zh:'zh-CN', ja:'ja-JP', ko:'ko-KR',
  ar:'ar-SA', hi:'hi-IN', bn:'bn-IN', te:'te-IN', ta:'ta-IN',
  tr:'tr-TR', nl:'nl-NL', pl:'pl-PL', sv:'sv-SE', da:'da-DK',
  fi:'fi-FI', no:'nb-NO', cs:'cs-CZ', sk:'sk-SK', hu:'hu-HU',
  ro:'ro-RO', uk:'uk-UA', vi:'vi-VN', th:'th-TH', id:'id-ID',
  ms:'ms-MY', tl:'fil-PH',he:'he-IL', fa:'fa-IR', ur:'ur-PK',
  sw:'sw-KE', am:'am-ET', el:'el-GR', hr:'hr-HR', lt:'lt-LT',
  lv:'lv-LV', et:'et-EE', sl:'sl-SI', bg:'bg-BG', sr:'sr-RS',
  sq:'sq-AL', hy:'hy-AM', ka:'ka-GE', az:'az-AZ', kk:'kk-KZ',
  uz:'uz-UZ', my:'my-MM', km:'km-KH', si:'si-LK', ne:'ne-NP',
  is:'is-IS', ga:'ga-IE', cy:'cy-GB', mt:'mt-MT', be:'be-BY',
  mn:'mn-MN', lo:'lo-LA', mk:'mk-MK', so:'so-SO', ps:'ps-AF',
  ku:'ku', pa:'pa-IN', gu:'gu-IN', mr:'mr-IN', ml:'ml-IN',
  kn:'kn-IN', or:'or-IN', as:'as-IN',
};

function bcp47(code) { return BCP47[code] || code; }

// ── ① TTS — Text To Speech (Indian-preference, clear & slow) ──
let currentUtterance = null;
let speakingBtn      = null;

/* Indian-language codes (script is from India) */
const INDIAN_LANGS = new Set([
  'hi','te','ta','bn','mr','gu','kn','ml','pa','or','as','ne','ur','si',
]);

/* Known Indian English & Indian-language voice name fragments */
const INDIAN_VOICE_HINTS = [
  'ravi','heera','neerja','prabhat','aditi','kajal',
  'india','hindi','telugu','tamil','bengali','marathi',
  'gujarati','kannada','malayalam','punjabi','urdu',
];

/**
 * Smart voice picker:
 *  1. For English → prefers Indian English voices (en-IN, Ravi, Heera…)
 *  2. For Indian scripts → exact locale, then any India voice
 *  3. Fallback: best language prefix match
 */
function getBestVoice(langCode) {
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const bcp     = bcp47(langCode);
  const bcpLow  = bcp.toLowerCase();
  const codeLow = langCode.toLowerCase();
  const isEn    = codeLow === 'en' || codeLow === 'auto';

  // ── English: try Indian English voices first ──────────────────
  if (isEn) {
    // Named Indian voices (MS Neural: Ravi, Heera, Neerja, Aditi…)
    const namedIndian = voices.find(v =>
      v.lang.toLowerCase().startsWith('en') &&
      INDIAN_VOICE_HINTS.some(h => v.name.toLowerCase().includes(h))
    );
    if (namedIndian) return namedIndian;

    // en-IN locale
    const enIN = voices.find(v => v.lang.toLowerCase() === 'en-in');
    if (enIN) return enIN;

    // Any en-IN prefix
    const enINPrefix = voices.find(v => v.lang.toLowerCase().startsWith('en-in'));
    if (enINPrefix) return enINPrefix;
  }

  // ── Indian scripts: exact BCP-47, then any India variant ─────
  if (INDIAN_LANGS.has(codeLow)) {
    const exact = voices.find(v => v.lang.toLowerCase() === bcpLow);
    if (exact) return exact;

    const prefixed = voices.find(v => v.lang.toLowerCase().startsWith(codeLow));
    if (prefixed) return prefixed;

    // Some browsers list Hindi as 'hi' with no region
    const any = voices.find(v => v.lang.toLowerCase().includes(codeLow));
    if (any) return any;
  }

  // ── General fallback: exact → prefix match ────────────────────
  return (
    voices.find(v => v.lang.toLowerCase() === bcpLow) ||
    voices.find(v => v.lang.toLowerCase().startsWith(bcpLow)) ||
    voices.find(v => v.lang.toLowerCase().startsWith(codeLow)) ||
    null
  );
}

function speakText(text, langCode, btn) {
  if (!window.speechSynthesis) {
    showToast('❌ Text-to-speech not supported in this browser', 'error');
    return;
  }

  // Toggle: clicking while speaking → stop
  if (btn.classList.contains('speaking')) { stopSpeech(); return; }
  stopSpeech();

  function _doSpeak() {
    const utterance  = new SpeechSynthesisUtterance(text);
    utterance.lang   = bcp47(langCode === 'auto' ? 'en' : langCode);
    utterance.rate   = 0.82;   // clear & unhurried
    utterance.pitch  = 1.0;
    utterance.volume = 1.0;

    const voice = getBestVoice(langCode === 'auto' ? 'en' : langCode);
    if (voice) {
      utterance.voice = voice;
      utterance.lang  = voice.lang;  // override with exact voice locale
    }

    utterance.onstart = () => {
      currentUtterance = utterance;
      speakingBtn      = btn;
      setSpeakBtnSpeaking(btn, true);
    };
    utterance.onend = utterance.onerror = () => {
      setSpeakBtnSpeaking(btn, false);
      currentUtterance = null;
      speakingBtn      = null;
    };

    window.speechSynthesis.speak(utterance);
  }

  // Voices may not be loaded yet on first call — retry once after load
  const voices = window.speechSynthesis.getVoices();
  if (voices.length) {
    _doSpeak();
  } else {
    window.speechSynthesis.onvoiceschanged = () => {
      window.speechSynthesis.onvoiceschanged = null;
      _doSpeak();
    };
    // Trigger voice load in Chrome
    window.speechSynthesis.getVoices();
  }
}

function stopSpeech() {
  window.speechSynthesis && window.speechSynthesis.cancel();
  if (speakingBtn) { setSpeakBtnSpeaking(speakingBtn, false); speakingBtn = null; }
  currentUtterance = null;
}

function setSpeakBtnSpeaking(btn, on) {
  btn.classList.toggle('speaking', on);
  if (on) {
    btn.innerHTML = `
      <span class="wave-bars">
        <span class="wave-bar"></span><span class="wave-bar"></span>
        <span class="wave-bar"></span><span class="wave-bar"></span>
        <span class="wave-bar"></span>
      </span>
      <span>Stop</span>`;
    btn.title = 'Stop speaking';
  } else {
    btn.innerHTML = '<i class="fa-solid fa-volume-high"></i><span>Listen</span>';
    btn.title = btn.id === 'speakSrcBtn' ? 'Listen to source text' : 'Listen to translation';
  }
}


// Wire speak buttons
if (speakSrcBtn) {
  speakSrcBtn.addEventListener('click', () => {
    const text = sourceTextEl.value.trim();
    if (!text) return;
    speakText(text, srcSelected.code === 'auto' ? 'en' : srcSelected.code, speakSrcBtn);
  });
}

if (speakOutBtn) {
  speakOutBtn.addEventListener('click', () => {
    if (!translatedText) return;
    speakText(translatedText, tgtSelected.code, speakOutBtn);
  });
}


// ── Language code → ISO 3166-1 alpha-2 (for flag-icons) ───────
const COUNTRY_MAP = {
  en:'gb', es:'es', fr:'fr', de:'de', it:'it', pt:'br', ru:'ru',
  zh:'cn', ja:'jp', ko:'kr', ar:'sa', hi:'in', bn:'bd', te:'in',
  ta:'in', tr:'tr', nl:'nl', pl:'pl', sv:'se', da:'dk', fi:'fi',
  no:'no', cs:'cz', sk:'sk', hu:'hu', ro:'ro', uk:'ua', vi:'vn',
  th:'th', id:'id', ms:'my', tl:'ph', he:'il', fa:'ir', ur:'pk',
  sw:'ke', am:'et', yo:'ng', zu:'za', af:'za', el:'gr', hr:'hr',
  lt:'lt', lv:'lv', et:'ee', sl:'si', bg:'bg', sr:'rs', mk:'mk',
  sq:'al', hy:'am', ka:'ge', az:'az', kk:'kz', uz:'uz', ky:'kg',
  mn:'mn', my:'mm', km:'kh', lo:'la', si:'lk', ne:'np', is:'is',
  ga:'ie', cy:'gb', mt:'mt', lb:'lu', be:'by', tk:'tm', jv:'id',
  su:'id', ceb:'ph', ny:'mw', mg:'mg', so:'so', ha:'ng', ig:'ng',
  xh:'za', st:'za', ps:'af', ku:'iq', pa:'in', gu:'in', mr:'in',
  ml:'in', kn:'in', or:'in', as:'in',
};


// Return the HTML to put inside .lp-flag or .li-flag
function flagHtml(code) {
  if (code === 'auto') return '<i class="fa-solid fa-magnifying-glass" style="color:var(--txt-3);font-size:.9rem"></i>';
  const cc = COUNTRY_MAP[code];
  if (cc) return `<span class="fi fi-${cc}"></span>`;
  return '<i class="fa-solid fa-globe" style="color:var(--txt-3);font-size:.9rem"></i>';
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
}

// Bold-highlight matching substring
function highlight(text, query) {
  if (!query) return escapeHtml(text);
  const re = new RegExp(`(${escapeRegex(query)})`, 'gi');
  return escapeHtml(text).replace(re, '<mark>$1</mark>');
}

// ── ① Star Canvas ─────────────────────────────────────────────
(function initStars() {
  const canvas = document.getElementById('starCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let stars = [];

  function resize() {
    canvas.width  = window.innerWidth;
    canvas.height = window.innerHeight;
  }

  function makeStars(n = 80) {
    stars = Array.from({ length: n }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() * 1.2 + 0.2,
      a: Math.random(),
      da:(Math.random() - 0.5) * 0.006,
      vx:(Math.random() - 0.5) * 0.12,
      vy:(Math.random() - 0.5) * 0.12,
    }));
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    stars.forEach(s => {
      s.a += s.da;
      if (s.a > 1) s.da = -Math.abs(s.da);
      if (s.a < 0) s.da =  Math.abs(s.da);
      s.x += s.vx; s.y += s.vy;
      if (s.x < 0) s.x = canvas.width;
      if (s.x > canvas.width)  s.x = 0;
      if (s.y < 0) s.y = canvas.height;
      if (s.y > canvas.height) s.y = 0;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(180,170,255,${s.a * 0.55})`;
      ctx.fill();
    });
    requestAnimationFrame(draw);
  }

  resize(); makeStars(); draw();
  window.addEventListener('resize', () => { resize(); makeStars(); });
})();

// ── ② Fetch Languages ──────────────────────────────────────────
async function fetchLanguages() {
  try {
    const res  = await fetch('/api/languages');
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed');

    languages = data.languages
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(l => ({ code: l.language, name: l.name }));

    langCountEl.textContent = languages.length + '+';

    // Update flag display for defaults
    setTriggerDisplay('src', srcSelected);
    setTriggerDisplay('tgt', tgtSelected);

    showToast('✅ ' + languages.length + ' languages ready', 'success');
  } catch (err) {
    showToast('❌ ' + err.message, 'error');
  }
}

// ── ③ Set trigger display (flag + input value) ─────────────────
function setTriggerDisplay(side, lang) {
  const flagEl  = side === 'src' ? srcFlag : tgtFlag;
  const inputEl = side === 'src' ? srcInput : tgtInput;
  flagEl.innerHTML  = flagHtml(lang.code);
  inputEl.value     = lang.name;
}

// ── ④ Build filtered dropdown list ────────────────────────────
function buildList(side, query = '') {
  const listEl   = side === 'src' ? srcList : tgtList;
  const selected = side === 'src' ? srcSelected : tgtSelected;

  const base = side === 'src'
    ? [{ code: 'auto', name: 'Detect Language' }, ...languages]
    : languages;

  const q = query.trim().toLowerCase();
  const filtered = q
    ? base.filter(l =>
        l.name.toLowerCase().includes(q) ||
        l.code.toLowerCase().startsWith(q))
    : base;

  listEl.innerHTML = '';

  if (filtered.length === 0) {
    listEl.innerHTML = `<li class="lp-empty">No match for "<em>${escapeHtml(query)}</em>"</li>`;
    return;
  }

  filtered.forEach(lang => {
    const li = document.createElement('li');
    li.className = 'lp-item' + (lang.code === selected.code ? ' selected' : '');
    li.tabIndex  = -1;
    li.dataset.code = lang.code;
    li.setAttribute('role', 'option');
    li.setAttribute('aria-selected', String(lang.code === selected.code));
    li.innerHTML = `
      <span class="li-flag">${flagHtml(lang.code)}</span>
      <span class="li-name">${highlight(lang.name, query)}</span>`;
    li.addEventListener('mousedown', e => {
      e.preventDefault(); // prevent blur on input
      pickLang(side, lang);
      closeDropdown(side);
    });
    listEl.appendChild(li);
  });
}

// ── ⑤ Pick a language ─────────────────────────────────────────
function pickLang(side, lang) {
  if (side === 'src') {
    srcSelected = lang;
    detectedLang = null;
  } else {
    tgtSelected = lang;
  }

  setTriggerDisplay(side, lang);

  // Re-translate if there's text
  if (sourceTextEl.value.trim()) scheduleAutoTranslate();
}

// ── ⑥ Open / Close dropdown ───────────────────────────────────
function openDropdown(side) {
  if (openSide && openSide !== side) closeDropdown(openSide);
  openSide = side;

  const trigger  = side === 'src' ? srcTrigger  : tgtTrigger;
  const dropdown = side === 'src' ? srcDropdown : tgtDropdown;
  const inputEl  = side === 'src' ? srcInput    : tgtInput;
  const flagEl   = side === 'src' ? srcFlag     : tgtFlag;

  trigger.setAttribute('aria-expanded', 'true');
  dropdown.classList.add('open');

  // Hide the flag icon inside the trigger when searching
  if (flagEl) {
    flagEl.style.display = 'none';
  }

  // Make input editable and clear for searching
  inputEl.removeAttribute('readonly');
  inputEl.value = '';
  inputEl.placeholder = 'Search language…';
  inputEl.focus();

  buildList(side, '');
}

function closeDropdown(side) {
  if (!side) return;
  const trigger  = side === 'src' ? srcTrigger  : tgtTrigger;
  const dropdown = side === 'src' ? srcDropdown : tgtDropdown;
  const inputEl  = side === 'src' ? srcInput    : tgtInput;
  const selected = side === 'src' ? srcSelected : tgtSelected;
  const flagEl   = side === 'src' ? srcFlag     : tgtFlag;

  trigger.setAttribute('aria-expanded', 'false');
  dropdown.classList.remove('open');

  // Restore display name & make readonly again
  inputEl.setAttribute('readonly', '');
  
  if (side === 'src' && selected.code === 'auto' && detectedLang) {
    inputEl.value = `${detectedLang.name} - Detected`;
    srcFlag.innerHTML = flagHtml(detectedLang.code);
  } else {
    inputEl.value = selected.name;
    flagEl.innerHTML = flagHtml(selected.code);
  }

  // Show flag icon again when dropdown closes
  if (flagEl) {
    flagEl.style.display = '';
  }

  if (openSide === side) openSide = null;
}

function toggleDropdown(side) {
  const dropdown = side === 'src' ? srcDropdown : tgtDropdown;
  dropdown.classList.contains('open') ? closeDropdown(side) : openDropdown(side);
}

// ── ⑦ Keyboard nav inside input ───────────────────────────────
function handleInputKey(e, side) {
  const listEl  = side === 'src' ? srcList : tgtList;
  const inputEl = side === 'src' ? srcInput : tgtInput;
  const items   = [...listEl.querySelectorAll('.lp-item')];
  if (!items.length) return;

  const focused = listEl.querySelector('.lp-item.focused');
  let idx = focused ? items.indexOf(focused) : -1;

  if (e.key === 'ArrowDown') {
    e.preventDefault();
    idx = Math.min(idx + 1, items.length - 1);
    updateFocus(items, idx);

  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    idx = Math.max(idx - 1, 0);
    updateFocus(items, idx);

  } else if (e.key === 'Enter') {
    e.preventDefault();
    // Pick focused item, or if none → pick first in list
    const target = focused || items[0];
    if (target) {
      const code = target.dataset.code;
      const lang = (side === 'src'
        ? [{ code:'auto', name:'Detect Language' }, ...languages]
        : languages
      ).find(l => l.code === code);
      if (lang) { pickLang(side, lang); closeDropdown(side); }
    }

  } else if (e.key === 'Escape') {
    closeDropdown(side);
    (side === 'src' ? srcTrigger : tgtTrigger).focus();
  }
}

function updateFocus(items, idx) {
  items.forEach(el => el.classList.remove('focused'));
  if (idx >= 0 && idx < items.length) {
    items[idx].classList.add('focused');
    items[idx].scrollIntoView({ block: 'nearest' });
  }
}

// ── ⑧ Wire up trigger clicks & input events ───────────────────
srcTrigger.addEventListener('click', () => toggleDropdown('src'));
tgtTrigger.addEventListener('click', () => toggleDropdown('tgt'));

srcInput.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!srcDropdown.classList.contains('open')) openDropdown('src');
});
tgtInput.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!tgtDropdown.classList.contains('open')) openDropdown('tgt');
});

srcInput.addEventListener('input', () => buildList('src', srcInput.value));
tgtInput.addEventListener('input', () => buildList('tgt', tgtInput.value));

srcInput.addEventListener('keydown', e => handleInputKey(e, 'src'));
tgtInput.addEventListener('keydown', e => handleInputKey(e, 'tgt'));

// Close on outside click
document.addEventListener('click', e => {
  if (!e.target.closest('#srcPicker')) closeDropdown('src');
  if (!e.target.closest('#tgtPicker')) closeDropdown('tgt');
});

// ── ⑨ Auto-Translate debounce ─────────────────────────────────
function scheduleAutoTranslate() {
  clearTimeout(autoTranslateTimer);
  if (!sourceTextEl.value.trim()) return;
  if (isTranslating) return;
  autoTranslateTimer = setTimeout(() => translate(true), AUTO_DELAY);
}

// ── ⑩ Translate ───────────────────────────────────────────────
async function translate(silent = false) {
  const text = sourceTextEl.value.trim();
  if (!text) {
    if (!silent) { shake(sourceTextEl); showToast('✏️ Enter some text first', 'info'); }
    return;
  }
  if (srcSelected.code !== 'auto' && srcSelected.code === tgtSelected.code) {
    if (!silent) showToast('⚠️ Source and target are the same language', 'info');
    return;
  }

  clearTimeout(autoTranslateTimer);
  setLoading(true);
  setOutputTranslating();
  stopSpeech();   // stop any speech before new translation

  try {
    const res  = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        sourceLang: srcSelected.code,
        targetLang: tgtSelected.code,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Translation failed');

    translatedText = data.translatedText;
    setOutput(translatedText, 'result');
    if (apiUsedEl) apiUsedEl.textContent = data.apiUsed ? `via ${data.apiUsed}` : '';

    if (data.detectedSourceLanguage && srcSelected.code === 'auto') {
      const det = languages.find(l => l.code === data.detectedSourceLanguage);
      if (det) {
        detectedLang = det;
        srcFlag.innerHTML = flagHtml(det.code);
        srcInput.value = `${det.name} - Detected`;
        
        const label = `<span class="li-flag">${flagHtml(det.code)}</span> ${det.name}`;
        detectNotice.innerHTML = `Detected: ${label}`;
        detectNotice.classList.add('visible');
      } else {
        detectedLang = null;
        detectNotice.innerHTML = `Detected: ${data.detectedSourceLanguage}`;
        detectNotice.classList.add('visible');
      }
    } else {
      detectedLang = null;
      detectNotice.innerHTML = '';
      detectNotice.classList.remove('visible');
    }

    const wc = translatedText.split(/\s+/).filter(Boolean).length;
    wordCountEl.textContent = `${wc} word${wc !== 1 ? 's' : ''}`;
    copyBtn.disabled     = false;
    speakOutBtn.disabled = false;   // enable listen on output

  } catch (err) {
    translatedText = '';
    setOutput(err.message, 'error');
    copyBtn.disabled = true;
    if (!silent) showToast('❌ ' + err.message, 'error');
  } finally {
    setLoading(false);
  }
}

// ── ⑪ Output helpers ──────────────────────────────────────────
function setOutput(text, type = null) {
  wordCountEl.textContent  = '';
  if (apiUsedEl) apiUsedEl.textContent = '';
  copyBtn.disabled         = true;
  speakOutBtn.disabled     = true;
  stopSpeech();

  if (type === null) {
    outputArea.innerHTML = `
      <div class="empty-state" id="emptyState">
        <div class="empty-icon"><i class="fa-solid fa-language"></i></div>
        <p>Your translation will appear here</p>
        <span>Start typing — translation happens automatically</span>
      </div>`;
    detectNotice.innerHTML  = '';
    detectNotice.classList.remove('visible');
    return;
  }
  if (type === 'result') {
    outputArea.innerHTML = `<div class="result-text">${escapeHtml(text).replace(/\n/g,'<br>')}</div>`;
  } else {
    outputArea.innerHTML = `
      <div class="error-content">
        <i class="fa-solid fa-triangle-exclamation"></i>
        <p>${escapeHtml(text)}</p>
      </div>`;
  }
}

function setOutputTranslating() {
  outputArea.innerHTML = `
    <div class="translating-state">
      <span class="ts-dot"></span>
      <span class="ts-dot"></span>
      <span class="ts-dot"></span>
    </div>`;
  wordCountEl.textContent = '';
  if (apiUsedEl) apiUsedEl.textContent = '';
  copyBtn.disabled = true;
}

// ── ⑫ Loading state ───────────────────────────────────────────
function setLoading(on) {
  isTranslating = on;
  translateBtn.disabled = on;
  translateBtn.classList.toggle('loading', on);
}

// ── ⑬ Copy ────────────────────────────────────────────────────
async function handleCopy() {
  if (!translatedText) return;
  try {
    await navigator.clipboard.writeText(translatedText);
  } catch {
    const ta = Object.assign(document.createElement('textarea'), {
      value: translatedText, style: 'position:fixed;opacity:0',
    });
    document.body.appendChild(ta); ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }
  copyBtn.classList.add('copied');
  copyBtn.innerHTML = '<i class="fa-solid fa-check"></i><span>Copied!</span>';
  copyStatus.textContent = '✓ Copied to clipboard';
  copyStatus.classList.add('show');
  showToast('📋 Translation copied!', 'success');
  setTimeout(() => {
    copyBtn.classList.remove('copied');
    copyBtn.innerHTML = '<i class="fa-regular fa-copy"></i><span>Copy</span>';
    copyStatus.classList.remove('show');
  }, 2500);
}

// ── ⑭ Swap ────────────────────────────────────────────────────
function handleSwap() {
  if (srcSelected.code === 'auto') {
    showToast('⚠️ Select a source language first to swap', 'info');
    return;
  }
  swapBtn.classList.add('spin');
  setTimeout(() => swapBtn.classList.remove('spin'), 400);

  const prevSrc = { ...srcSelected };
  const prevTgt = { ...tgtSelected };
  pickLang('src', prevTgt);
  pickLang('tgt', prevSrc);

  if (translatedText) {
    sourceTextEl.value = translatedText;
    translatedText = '';
    detectNotice.classList.remove('visible');
    updateCharCount();
  }
}

// ── ⑮ Clear ───────────────────────────────────────────────────
function handleClear() {
  clearTimeout(autoTranslateTimer);
  sourceTextEl.value = '';
  updateCharCount();
  setOutput(null);
  translatedText = '';
  detectNotice.classList.remove('visible');
  sourceTextEl.focus();
}

// ── ⑯ Paste ───────────────────────────────────────────────────
async function handlePaste() {
  try {
    const t = await navigator.clipboard.readText();
    sourceTextEl.value = t;
    updateCharCount();
    showToast('📋 Pasted!', 'success');
  } catch {
    showToast('⚠️ Allow clipboard access or use Ctrl+V', 'info');
  }
}

// ── ⑰ Character counter + auto-translate trigger ──────────────
function updateCharCount() {
  const n = sourceTextEl.value.length;
  
  // Auto-resize height to prevent scrollbars
  sourceTextEl.style.height = 'auto';
  sourceTextEl.style.height = sourceTextEl.scrollHeight + 'px';

  if (n === 0) {
    charCountEl.style.display = 'none';
    charCountEl.textContent = '';
  } else {
    charCountEl.style.display = '';
    charCountEl.textContent = `${n.toLocaleString()} character${n !== 1 ? 's' : ''}`;
  }
  charCountEl.className   = 'char-counter';

  // Enable/disable source speak button
  speakSrcBtn.disabled = (n === 0);

  if (n === 0) {
    clearTimeout(autoTranslateTimer);
    translatedText = '';
    setOutput(null);
    detectNotice.innerHTML = '';
    detectNotice.classList.remove('visible');
    copyBtn.disabled = true;
    detectedLang = null;
    if (srcSelected.code === 'auto') {
      setTriggerDisplay('src', srcSelected);
    }
  } else {
    scheduleAutoTranslate();
  }
}

// ── ⑱ Shake ───────────────────────────────────────────────────
function shake(el) {
  el.style.animation = 'none';
  el.offsetHeight;
  const s = document.createElement('style');
  s.textContent = `@keyframes _sk{0%,100%{transform:translateX(0)}20%{transform:translateX(-7px)}40%{transform:translateX(7px)}60%{transform:translateX(-4px)}80%{transform:translateX(4px)}}`;
  document.head.appendChild(s);
  el.style.animation = '_sk .4s ease';
  setTimeout(() => { el.style.animation = ''; document.head.removeChild(s); }, 420);
}

// ── ⑲ Toast ───────────────────────────────────────────────────
function showToast(msg, type = 'info') {
  const t = document.createElement('div');
  t.className = `toast-item t-${type}`;
  t.textContent = msg;
  toastStack.appendChild(t);
  setTimeout(() => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 300);
  }, 3000);
}

// ── ⑳ Global keyboard shortcuts ───────────────────────────────
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    if (!isTranslating) translate(false);
  }
  if (e.key === 'Escape' && document.activeElement === sourceTextEl) handleClear();
  if (e.altKey && e.key.toLowerCase() === 's') { e.preventDefault(); handleSwap(); }
});

// ── Wire events ────────────────────────────────────────────────
translateBtn.addEventListener('click', () => translate(false));
swapBtn.addEventListener('click', handleSwap);
clearBtn.addEventListener('click', handleClear);
copyBtn.addEventListener('click', handleCopy);
pasteBtn.addEventListener('click', handlePaste);
sourceTextEl.addEventListener('input', updateCharCount);

// ── Init ───────────────────────────────────────────────────────
updateCharCount();
fetchLanguages();

// ── Theme Toggle ───────────────────────────────────────────────
const themeToggle = document.getElementById('themeToggle');
const currentTheme = localStorage.getItem('theme') || 'light';

if (currentTheme === 'dark') {
  document.documentElement.setAttribute('data-theme', 'dark');
  themeToggle.innerHTML = '<i class="fa-solid fa-sun"></i>';
  themeToggle.title = 'Toggle light mode';
} else {
  document.documentElement.setAttribute('data-theme', 'light');
  themeToggle.innerHTML = '<i class="fa-regular fa-moon"></i>';
  themeToggle.title = 'Toggle dark mode';
}

themeToggle.addEventListener('click', () => {
  let theme = document.documentElement.getAttribute('data-theme');
  if (theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'light');
    localStorage.setItem('theme', 'light');
    themeToggle.innerHTML = '<i class="fa-regular fa-moon"></i>';
    themeToggle.title = 'Toggle dark mode';
    showToast('☀️ Light mode active', 'success');
  } else {
    document.documentElement.setAttribute('data-theme', 'dark');
    localStorage.setItem('theme', 'dark');
    themeToggle.innerHTML = '<i class="fa-solid fa-sun"></i>';
    themeToggle.title = 'Toggle light mode';
    showToast('🌙 Dark mode active', 'success');
  }
});
