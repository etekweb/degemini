/*
 * DeGemini engine. Pure DOM code with no extension APIs, so it runs the
 * same in the browser and in the jsdom unit tests.
 */
(function (root) {
  'use strict';

  const Rules =
    root.DeGeminiRules || (typeof require === 'function' ? require('./rules.js') : null);

  const ON_CLASS = 'degemini-on';
  const ATTR = 'data-degemini';          // "hidden" | "sep"
  const RULE_ATTR = 'data-degemini-rule'; // which rule hid it
  const STYLE_ID = 'degemini-style';

  // Controls whose label we inspect.
  const CONTROLS = [
    'button',
    'a[href]',
    '[role="link"]',
    '[role="button"]',
    '[role="menuitem"]',
    '[role="menuitemcheckbox"]',
    '[role="tab"]',
    '[role="option"]',
    '.goog-menuitem',
  ].join(',');

  // Never look inside user content: the document canvas, spreadsheet grid,
  // slide canvas, file lists, or anything editable.
  const USER_CONTENT = [
    '[contenteditable="true"]',
    '.kix-appview-editor',
    '.kix-page',
    '#waffle-grid-container',
    '.grid-container',
    '#workspace-container',
    '.punch-viewer-content',
    '[role="grid"]',
    '[role="row"]',
    '[role="gridcell"]',
    '[role="treeitem"]',
    '[role="listitem"]',
    '[data-id]',
    '#rso',            // Google Search organic results
    '.a3s',            // Gmail message body
    '[role="main"] table',
  ].join(',');

  // Every domain in https://www.google.com/supported_domains (google.cat included).
  const SEARCH_HOST = /^(www\.)?google\.([a-z]{2,3}|co\.[a-z]{2}|com\.[a-z]{2})$/;

  const SEPARATOR = '.goog-menuseparator, .apps-hoverable-menu-separator-container, [role="separator"]';
  const MENU = '.goog-menu, [role="menu"]';

  /**
   * Normalise UI text: Unicode compatibility forms (NBSP → space, full-width
   * letters), zero-width characters dropped, whitespace collapsed.
   */
  function norm(s) {
    return String(s || '')
      .normalize('NFKC')
      .replace(/[\u200b-\u200f\u2060\ufeff]/g, '')
      // Icon-font glyphs (Private Use Area), e.g. Maps' "\uf628Ask Maps".
      .replace(/[\ue000-\uf8ff]|[\u{f0000}-\u{10fffd}]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /** Which Google app a URL belongs to, or null. */
  function detectApp(url) {
    let u;
    try { u = new URL(url); } catch (_) { return null; }
    const h = u.hostname;
    if (SEARCH_HOST.test(h)) return u.pathname.startsWith('/maps') ? 'maps' : 'search';
    if (h === 'maps.google.com') return 'maps';
    if (h === 'www.youtube.com' || h === 'm.youtube.com') return 'youtube';
    if (h === 'photos.google.com') return 'photos';
    if (h === 'ogs.google.com') return 'launcher'; // app launcher & account menu frames
    if (h === 'classroom.google.com') return 'more';
    if (h === 'mail.google.com') return 'gmail';
    if (h === 'drive.google.com') return 'drive';
    if (h === 'calendar.google.com') return 'calendar';
    if (h === 'gemini.google.com') return 'gemini';
    if (h === 'keep.google.com' || h === 'chat.google.com' || h === 'meet.google.com') return 'more';
    if (h !== 'docs.google.com') return null;
    if (u.pathname.startsWith('/document')) return 'docs';
    if (u.pathname.startsWith('/spreadsheets')) return 'sheets';
    if (u.pathname.startsWith('/presentation')) return 'slides';
    if (u.pathname.startsWith('/forms')) return 'forms';
    return null;
  }

  /**
   * Visible label of a control, normalised: whitespace collapsed and any
   * quoted user text removed (e.g. `Define "my Gemini notes"`).
   */
  // Icon elements whose text is a ligature name ("spark", "auto_awesome"),
  // not part of the label.
  const ICON = '[aria-hidden="true"], .material-icons, .material-icons-extended, [class*="material-symbols"], .google-symbols, .google-material-icons, svg';

  /** Text of `el` without the text of icon elements inside it. */
  function visibleText(el) {
    if (!el.ownerDocument || !el.querySelector || !el.querySelector(ICON)) return el.textContent || '';
    let out = '';
    const walker = el.ownerDocument.createTreeWalker(el, 4 /* SHOW_TEXT */);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      const p = t.parentElement;
      if (p && p !== el && p.closest(ICON) && el.contains(p.closest(ICON))) continue;
      out += t.nodeValue + ' ';
    }
    return out;
  }

  function labelOf(el) {
    const labelNode = el.querySelector && el.querySelector('.goog-menuitem-label');
    const raw =
      el.getAttribute('aria-label') ||
      (labelNode && labelNode.textContent) ||
      el.getAttribute('data-tooltip') ||
      visibleText(el) ||
      '';
    return norm(raw)
      .replace(/(['"‘“]).*?(['"’”…]|$)/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      // Docs glues submenu arrows, shortcuts, mnemonics and badges onto the
      // label: "Refine the selected textNew►", "Accept Gemini suggestionCtrl+Enter",
      // "Gemini(2)", "Help me writeNew".
      .replace(/[►▸›▶]+$/, '')
      .replace(/(Ctrl|Alt|Shift|Cmd|Meta|⌘|⌥|⇧)\s*\+.*$/, '')
      .replace(/\s*\([A-Z0-9]\)$/i, '')
      .replace(/(New|Beta|Premium|Updated)$/, '')
      .trim();
  }

  /** The first rule whose label patterns match, among `rules`. */
  function matchLabel(label, rules) {
    if (!label || label.length > 80) return null;
    for (const rule of rules) {
      for (const re of rule.labels || []) if (re.test(label)) return rule;
    }
    return null;
  }

  /** querySelectorAll that never throws (a selector one browser rejects is skipped). */
  function qsa(doc, sel) {
    try { return doc.querySelectorAll(sel); } catch (_) { return []; }
  }

  function isValidSelector(doc, sel) {
    try { doc.createDocumentFragment().querySelector(sel); return true; } catch (_) { return false; }
  }

  function parseCustomSelectors(doc, text) {
    return String(text || '')
      .split('\n')
      .map((s) => s.trim())
      .filter((s) => s && !s.startsWith('//') && !s.startsWith('#!'))
      .filter((s) => isValidSelector(doc, s));
  }

  function appEnabled(settings, app) {
    return !!(settings.enabled && app && settings.apps[app] !== false);
  }

  function activeRules(settings, app) {
    if (!appEnabled(settings, app)) return [];
    return Rules.RULES
      .filter((r) => r.apps.includes(app) && settings.features[r.id] !== false)
      .map((rule) => {
        const appSelectors = rule.selectorsByApp?.[app];
        return appSelectors ? { ...rule, selectors: [...(rule.selectors || []), ...appSelectors] } : rule;
      });
  }

  function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /** User-supplied labels ("one per line") become a pseudo-rule. */
  function customLabelRule(text) {
    const labels = String(text || '')
      .split('\n')
      .map((s) => s.trim())
      .filter((s) => s && !s.startsWith('//'))
      .map((s) => new RegExp('^' + escapeRegExp(s) + '\\b', 'i'));
    return labels.length ? { id: 'custom', selectors: [], labels } : null;
  }

  const HIDE = 'display: none !important;';
  const HIGHLIGHT =
    'outline: 2px dashed #e8453c !important; outline-offset: -2px !important;' +
    ' opacity: .55 !important; background: rgba(232,69,60,.08) !important;';

  /** Build the stylesheet for the currently active rules. */
  function buildCss(rules, customSelectors, mode) {
    const decl = mode === 'highlight' ? HIGHLIGHT : HIDE;
    const sels = rules.flatMap((r) => r.selectors || []).concat(customSelectors || []);
    const lines = sels.map((s) => `html.${ON_CLASS} ${s} { ${decl} }`);
    lines.push(`html.${ON_CLASS} [${ATTR}="hidden"] { ${decl} }`);
    // Collapsed separators are always hidden, even in highlight mode.
    lines.push(`html.${ON_CLASS} [${ATTR}="sep"] { ${HIDE} }`);
    return lines.join('\n');
  }

  // What an AI block's wrapper must never swallow on Google Search.
  const RESULTS = [
    '#rso', '#botstuff', 'a h3', '[role="navigation"]', 'form[role="search"]',
    'textarea[name="q"]', 'input[name="q"]', 'footer',
  ].join(',');
  const HEADING = '[role="heading"], h1, h2, h3, h4, h5, h6';
  // Page structure a block may never contain (an AI block may contain its
  // own cited links, so "a h3" alone is fine inside it).
  const STRUCTURE = '#rso, #botstuff, [role="navigation"], form[role="search"], textarea[name="q"], input[name="q"], footer';

  /** Does `parent` hold any RESULTS element outside `node`? */
  function holdsResults(parent, node) {
    for (const r of parent.querySelectorAll(RESULTS)) {
      if (!node.contains(r) && !r.contains(node)) return true;
    }
    return parent.matches('#rso');
  }

  /**
   * For Search's AI Overview: from a marker or heading inside the block, climb
   * to the widest ancestor that holds no search results, search box or
   * navigation, i.e. the AI block itself. Works whether the block sits above
   * the results or inside #rso. Returns null if nothing sensible is found.
   */
  function blockFor(start, anchorSel) {
    const doc = start.ownerDocument;
    // Start from the outermost known container, so the block's own
    // cited-source cards (links with titles) and nav count as part of it.
    if (anchorSel) for (let a = start.closest(anchorSel); a; a = a.parentElement && a.parentElement.closest(anchorSel)) start = a;
    // A result's own title/link, the search box, navigation or anything typeable.
    if (start.closest('a[href], textarea, input, select, [contenteditable], [role="navigation"], form, script, style')) return null;
    let node = start;
    for (;;) {
      const p = node.parentElement;
      if (!p || p === doc.body || p === doc.documentElement) break;
      if (p.matches('[role="main"]') || holdsResults(p, node)) break;
      node = p;
    }
    if (node === doc.body || node.matches('[role="main"]') || node.matches(RESULTS)) return null;
    // Structure inside `start` (e.g. the overview's own source carousel nav)
    // belongs to the block; anything else means we climbed too far.
    for (const x of node.querySelectorAll(STRUCTURE)) if (!start.contains(x)) return null;
    return node;
  }

  /**
   * After removing menu items a menu can end up with two separators in a row,
   * or one at the very top/bottom. Hide those. Docs toggles separators itself,
   * so recompute from scratch each time.
   */
  function tidySeparators(doc, win) {
    const menus = new Set();
    for (const el of doc.querySelectorAll(`[${ATTR}="hidden"]`)) {
      const p = el.parentElement;
      if (p && p.querySelector(':scope > ' + SEPARATOR.split(', ').join(', :scope > '))) menus.add(p);
    }
    for (const menu of menus) {
      for (const s of menu.querySelectorAll(`:scope > [${ATTR}="sep"]`)) s.removeAttribute(ATTR);
      let last = null;
      for (const child of menu.children) {
        if (isHidden(child, win)) continue;
        if (child.matches(SEPARATOR) && (!last || last.matches(SEPARATOR))) {
          child.setAttribute(ATTR, 'sep');
          continue;
        }
        last = child;
      }
      if (last && last.matches(SEPARATOR)) last.setAttribute(ATTR, 'sep');
    }
  }

  function isHidden(el, win) {
    if (el.hasAttribute(ATTR)) return true;
    if (el.style && el.style.display === 'none') return true;
    const cs = win && win.getComputedStyle ? win.getComputedStyle(el) : null;
    return !!cs && cs.display === 'none';
  }

  /**
   * Climb from a matched control to the widest wrapper that holds nothing but
   * it (e.g. Drive's chip around the "Ask Gemini" button), so no empty pill
   * is left behind. Stops at menus, toolbars and anything with other content.
   */
  function wrapperOf(el) {
    const text = el.textContent.trim();
    let node = el;
    for (let i = 0; i < 3; i++) {
      const p = node.parentElement;
      if (!p || p === el.ownerDocument.body) break;
      if (p.matches(MENU + ', [role="toolbar"], [role="menubar"], [role="dialog"]')) break;
      if (p.textContent.trim() !== text || p.children.length > 1) break;
      node = p;
    }
    return node;
  }

  function createEngine({ document: doc, window: win, url, onChange }) {
    const app = detectApp(url);
    const htmlEl = doc.documentElement;
    let settings = Rules.withDefaults(null);
    let rules = [];
    let labelRules = [];
    let customSelectors = [];
    let peeking = false;
    let pending = false;
    let lastReport = '';
    const closed = new WeakSet();
    const found = new Map(); // rule id -> number of elements matched

    function on() {
      return rules.length + customSelectors.length + labelRules.length > 0 && !peeking;
    }

    function ensureStyle() {
      let style = doc.getElementById(STYLE_ID);
      if (!style) {
        style = doc.createElement('style');
        style.id = STYLE_ID;
        (doc.head || htmlEl).appendChild(style);
      }
      const css = buildCss(rules, customSelectors, settings.mode);
      if (style.textContent !== css) style.textContent = css;
    }

    function clearMarks() {
      for (const el of doc.querySelectorAll(`[${ATTR}]`)) {
        el.removeAttribute(ATTR);
        el.removeAttribute(RULE_ATTR);
      }
    }

    function mark(el, ruleId) {
      if (el.hasAttribute(ATTR)) return;
      el.setAttribute(ATTR, 'hidden');
      el.setAttribute(RULE_ATTR, ruleId);
      found.set(ruleId, (found.get(ruleId) || 0) + 1);
    }

    function report() {
      const hidden = [...found.keys()].sort();
      const key = hidden.join(',') + '|' + peeking + '|' + on();
      if (key === lastReport) return;
      lastReport = key;
      if (onChange) onChange({ app, active: on(), peeking, hidden });
    }

    function scan() {
      if (!on()) return report();

      // 1. Label-matched controls.
      if (labelRules.length) {
        for (const el of doc.querySelectorAll(CONTROLS)) {
          if (el.hasAttribute(ATTR) || el.closest(USER_CONTENT)) continue;
          const rule = matchLabel(labelOf(el), labelRules);
          if (rule) mark(wrapperOf(el), rule.id);
        }
      }

      // 2. Selector rules: CSS does the hiding; just record what matched.
      for (const rule of rules) {
        if (found.has(rule.id)) continue;
        for (const sel of rule.selectors || []) {
          const n = qsa(doc, sel).length;
          if (n) { found.set(rule.id, n); break; }
        }
      }
      if (!found.has('custom')) {
        const n = customSelectors.reduce((acc, s) => acc + qsa(doc, s).length, 0);
        if (n) found.set('custom', n);
      }

      // 3. Blocks (Search's AI Overview), found from markers, then headings.
      for (const rule of rules) {
        if (!rule.blocks) continue;
        for (const b of rule.blocks) {
          let got = false;
          if (b.card) { cardBlocks(rule, b); continue; }
          const anchorSel = (b.anchors || []).join(',');
          const take = (el) => {
            if (el.closest(`[${ATTR}]`)) { got = true; return; }
            const block = blockFor(el, anchorSel);
            if (block) { mark(block, rule.id); got = true; }
          };
          for (const sel of b.anchors || []) for (const el of qsa(doc, sel)) take(el);
          if (got || !b.heading) continue;
          // Real headings first; they may sit inside #rso in newer layouts.
          for (const h of doc.querySelectorAll(HEADING)) {
            const t = norm(h.textContent);
            if (t.length <= 60 && b.heading.test(t)) take(h);
          }
          if (got || found.has(rule.id)) continue;
          // Last resort: any short text node outside the organic results.
          const walker = doc.createTreeWalker(doc.body || htmlEl, 4 /* SHOW_TEXT */);
          for (let t = walker.nextNode(); t; t = walker.nextNode()) {
            const v = t.nodeValue;
            if (v.length > 60 || !b.heading.test(norm(v))) continue;
            const h = t.parentElement;
            if (h && !h.closest('#rso')) take(h);
          }
        }
      }

      // 4. Dialogs we close instead of hide.
      for (const rule of rules) {
        for (const sel of rule.close || []) {
          for (const btn of qsa(doc, sel)) {
            if (closed.has(btn)) continue;
            closed.add(btn);
            found.set(rule.id, (found.get(rule.id) || 0) + 1);
            btn.click();
          }
        }
      }

      tidySeparators(doc, win);
      report();
    }

    /**
     * Promo cards ("Make plans with Ask Maps"): from a heading matching
     * b.card, climb to the smallest ancestor that also holds a control
     * matching one of the rule's labels, and hide that whole card.
     */
    function cardBlocks(rule, b) {
      for (const h of doc.querySelectorAll(HEADING)) {
        const t = norm(h.textContent);
        if (t.length > 80 || !b.card.test(t) || h.closest(`[${ATTR}]`) || h.closest(USER_CONTENT) || h.closest('a[href]')) continue;
        let n = h;
        for (let i = 0; i < 10 && n && n !== doc.body; i++, n = n.parentElement) {
          // A promo card is small and has one heading; give up rather than
          // swallow a panel that happens to contain the button elsewhere.
          if (n !== h && ([...n.querySelectorAll(HEADING)].some((x) => x !== h && !h.contains(x)) || norm(n.textContent).length > 400)) break;
          const hit = [...n.querySelectorAll(CONTROLS)].some((c) => matchLabel(labelOf(c), [rule]));
          if (hit) { mark(n, rule.id); break; }
        }
      }
    }

    function schedule() {
      if (pending) return;
      pending = true;
      const raf = win.requestAnimationFrame ? win.requestAnimationFrame.bind(win) : (f) => win.setTimeout(f, 16);
      raf(() => { pending = false; scan(); });
    }

    const observer = new win.MutationObserver((mutations) => {
      if (!on()) return;
      // Menus open by flipping style/class; ignore other attribute churn
      // (e.g. the blinking cursor) to keep idle CPU at zero.
      for (const m of mutations) {
        if (m.type === 'childList' || (m.target.nodeType === 1 && m.target.closest(MENU + ', [role="dialog"]'))) {
          return schedule();
        }
      }
    });

    function apply() {
      rules = activeRules(settings, app);
      const enabledHere = appEnabled(settings, app);
      customSelectors = enabledHere ? parseCustomSelectors(doc, settings.customSelectors) : [];
      const custom = enabledHere ? customLabelRule(settings.customLabels) : null;
      labelRules = rules.filter((r) => r.labels && r.labels.length).concat(custom ? [custom] : []);

      htmlEl.classList.toggle(ON_CLASS, on());
      ensureStyle();
      clearMarks();
      found.clear();
      observer.disconnect();
      if (on()) {
        observer.observe(htmlEl, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['style', 'class', 'aria-hidden'],
        });
      }
      scan();
    }

    return {
      app,
      start(initial) { settings = Rules.withDefaults(initial); apply(); },
      update(next) { settings = Rules.withDefaults(next); apply(); },
      setPeek(v) { peeking = !!v; lastReport = ''; apply(); },
      isPeeking() { return peeking; },
      status() { return { app, active: on(), peeking, hidden: [...found.keys()].sort() }; },
      scan,
      stop() { observer.disconnect(); htmlEl.classList.remove(ON_CLASS); clearMarks(); },
    };
  }

  const api = {
    createEngine, detectApp, labelOf, visibleText, matchLabel, activeRules, buildCss, blockFor, norm,
    CONTROLS, USER_CONTENT, HEADING,
    parseCustomSelectors, customLabelRule, ON_CLASS, ATTR, RULE_ATTR,
  };
  root.DeGemini = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
