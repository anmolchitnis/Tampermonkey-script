// ==UserScript==
// @name         CRE Smart Search – FINAL WORKING VERSION
// @namespace    http://tampermonkey.net/
// @version      10.0
// @description  Handles obfuscation + raw "search-all" correctly.
// @match        https://content-risk-engine-iad.iad.proxy.amazon.com/rule-management/search*
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  /* --------------------------------------------------------------
    1️⃣  CONFIGURATION – Tuned for YOUR exact UI
    -------------------------------------------------------------- */
  const CONFIG = {
    // ✅ UNIQUE selector for the Keyword textarea (uses placeholder)
    keywordSelector: 'textarea.rule-search-text-input-box[placeholder="e.g corona,trump etc. Enter a new line separated list"]',

    // Fields to clear in RAW mode (plural names from payload)
    clearFieldsWhenRaw: [
      'marketplaces',
      'processes',
      'policies',
      'adComponents'
    ],

    // Obfuscation schema
    obfuscationSchema: [
      { pattern: /ck/gi, replacement: '*'},
      { pattern: /ss/gi, replacement: '¢'},
      { pattern: /at/gi, replacement: '@'},
      { pattern: /ex/gi, replacement: '€'}
    ],

    // Characters to escape
    escapedChars: [
      '\\', '*', '!', '@', '#', '$', '%', '&', '\'', '(', ')',
      '-', '.', '/', ':', ';', '<', '=', '>', '?', '[',
      ']', '^', '`', '{', '|', '}', '~',
      '¡', '¢', '£', '¤', '¥', '¦', '§', '¨', '©', '«',
      '¬', '®', '¯', '°', '±'
    ]
  };

  /* --------------------------------------------------------------
    2️⃣  STATE
    -------------------------------------------------------------- */
  let isObfuscatedMode = true;

  /* --------------------------------------------------------------
    3️⃣  HELPER FUNCTIONS
    -------------------------------------------------------------- */

  /** Escape special chars */
  function escapeForBackend(txt) {
    let result = txt.replace(/\\/g, '\\\\'); // Escape \ first
    CONFIG.escapedChars.forEach(ch => {
      if (ch === '\\') return;
      const esc = ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      result = result.split(ch).join(`\\${ch}`);
    });
    return result;
  }

  /** Apply obfuscation schema */
  function obfuscateKeyword(plain) {
    let txt = plain.toLowerCase();
    CONFIG.obfuscationSchema.forEach(r => {
      txt = txt.replace(r.pattern, r.replacement);
    });
    return txt;
  }

  /* --------------------------------------------------------------
    4️⃣  UI – Toggle Button (Correctly Placed After Keyword)
    -------------------------------------------------------------- */
  function createToggleButton() {
    const btn = document.createElement('button');
    btn.textContent = '🔍 Obfuscated ON';
    Object.assign(btn.style, {
      marginLeft: '10px',
      padding: '5px 10px',
      cursor: 'pointer',
      backgroundColor: '#e74c3c',
      color: 'white',
      border: 'none',
      borderRadius: '4px',
      zIndex: '9999'
    });

    btn.addEventListener('click', () => {
      isObfuscatedMode = !isObfuscatedMode;
      btn.textContent = isObfuscatedMode ? '🔍 Obfuscated ON' : '🔍 Raw ON';
      btn.style.backgroundColor = isObfuscatedMode ? '#e74c3c' : '#2ecc71';
      console.log(`[CRE] Mode: ${isObfuscatedMode ? 'Obfuscated' : 'Raw'}`);
    });
    return btn;
  }

  /* Insert button AFTER the Keyword textarea */
  function insertButton() {
    const kw = document.querySelector(CONFIG.keywordSelector);
    if (!kw) {
      console.warn('[CRE] Keyword textarea not found yet.');
      return;
    }

    // Remove any existing button to avoid duplicates
    const existingBtn = kw.parentElement.querySelector('.cre-toggle-btn');
    if (existingBtn) existingBtn.remove();

    const btn = createToggleButton();
    btn.classList.add('cre-toggle-btn'); // Unique class
    kw.insertAdjacentElement('afterend', btn);
    console.log('[CRE] Toggle button inserted after Keyword.');
  }

  /* --------------------------------------------------------------
    5️⃣  INTERCEPT fetch() – CORRECT PAYLOAD STRUCTURE
    -------------------------------------------------------------- */
  (function patchFetch() {
    const originalFetch = window.fetch;
    window.fetch = async function (url, options = {}) {
      const isSearch = url.includes('/rule-management/search') && options.method === 'POST';

      if (isSearch && options.body) {
        try {
          const payload = JSON.parse(options.body);

          // ✅ Get raw keyword from matchCriteria.keyword
          const rawKeyword = payload.matchCriteria?.keyword || '';

          let transformed = rawKeyword;
          if (isObfuscatedMode) {
            transformed = obfuscateKeyword(rawKeyword);
            transformed = escapeForBackend(transformed);
          } else {
            transformed = escapeForBackend(rawKeyword);
            // ✅ Clear fields (set to empty arrays)
            CONFIG.clearFieldsWhenRaw.forEach(field => {
              payload[field] = [];
            });
          }

          // ✅ Write to the CORRECT nested property
          payload.matchCriteria.keyword = transformed;

          options.body = JSON.stringify(payload);
          console.log('[CRE] ▶️ Sending:', JSON.parse(options.body));
        } catch (e) {
          console.error('[CRE] ❌ Failed to modify request', e);
        }
      }

      return originalFetch(url, options);
    };
  })();

  /* --------------------------------------------------------------
    6️⃣  INITIALIZE – Wait for Keyword Textarea
    -------------------------------------------------------------- */
  const observer = new MutationObserver(() => {
    if (document.querySelector(CONFIG.keywordSelector)) {
      insertButton();
      observer.disconnect();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
})();
