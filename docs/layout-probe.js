// DeGemini 2.3.0 layout probe. Paste into the browser console on a Google page.
// Changes nothing; prints a report with no URLs, search terms or result text.
/*
 * DeGemini rule catalogue.
 *
 * Every Gemini / AI feature DeGemini knows about lives here, so supporting a
 * new piece of Google UI is usually a one-line change. Each rule has:
 *
 *   id         stable key used in settings (never rename once shipped)
 *   apps       which Google apps it applies to (see APPS below)
 *   title      shown in the options page
 *   selectors  CSS selectors hidden with `display: none` (instant, no flicker)
 *   selectorsByApp  extra CSS selectors keyed by app id
 *   labels     regexes tested against a button / menu item / tab label, for
 *              UI whose class names are obfuscated. Anchored at the start so
 *              they never match arbitrary text.
 *   blocks     { anchors, heading } — find a block from marker selectors or
 *              its heading text and hide the widest wrapper around it that
 *              holds no search results (used for Search's AI Overview)
 *   close      selectors of a close button to click, for modal dialogs where
 *              hiding would leave a dark backdrop behind
 *   defaultOn  false for opt-in rules
 *
 * Selectors marked [stevo] are adapted from Stevo's AI Blocklist
 * (https://github.com/Stevoisiak/Stevos-AI-Blocklist, MIT, © 2026 Stevoisiak);
 * see NOTICE.
 *
 * Labels are only matched on actionable controls, and never inside
 * documents, spreadsheets, slides, file lists, email lists or search results,
 * so a file or email called "Gemini notes" is never touched.
 */
(function (root) {
  'use strict';

  const APPS = [
    { id: 'search', title: 'Google Search' },
    { id: 'gmail', title: 'Gmail' },
    { id: 'docs', title: 'Google Docs' },
    { id: 'sheets', title: 'Google Sheets' },
    { id: 'slides', title: 'Google Slides' },
    { id: 'drive', title: 'Google Drive' },
    { id: 'calendar', title: 'Google Calendar' },
    { id: 'gemini', title: 'Google Gemini' },
    { id: 'forms', title: 'Google Forms' },
    { id: 'more', title: 'Keep, Chat, Meet & Classroom' },
    { id: 'maps', title: 'Google Maps' },
    { id: 'youtube', title: 'YouTube' },
    { id: 'photos', title: 'Google Photos' },
    { id: 'launcher', title: 'Google app launcher & account menu' },
  ];

  const WORKSPACE = ['gmail', 'docs', 'sheets', 'slides', 'drive', 'calendar', 'forms', 'more'];
  const EDITORS = ['docs', 'sheets', 'slides'];

  /**
   * Turn a list of names into one anchored, case-insensitive regex that
   * tolerates any mix of spaces, hyphens (incl. Unicode dashes) and
   * apostrophes between words: "AI-overzicht" = "AI overzicht" = "AI‑overzicht".
   */
  function namesRegex(names) {
    const sep = "[\\s\\-\u2010-\u2015\u2212'\u2019]*";
    const alt = names
      .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').split(/[\s\-\u2010-\u2015'\u2019]+/).join(sep))
      .join('|');
    return new RegExp('^(?:' + alt + ')\\s*:?$', 'i');
  }

  // Google Search's "AI Overview" heading in the interface languages we know.
  // Matched against whole, normalised heading text only, never inside results.
  const AI_OVERVIEW_NAMES = [
    'AI Overview', 'AI Overviews',
    'AI-overzicht',                                   // Dutch
    'Übersicht mit KI', 'KI-Übersicht',               // German
    "Vue d'ensemble IA", 'Aperçu IA', 'Aperçu généré par IA', // French
    'Visión general creada por IA', 'Resumen creado con IA', 'Resumen de IA', // Spanish
    'Panoramica IA', 'Panoramica AI', 'Panoramica creata dall\'IA', // Italian
    'Visão geral criada por IA', 'Visão geral de IA',  // Portuguese
    'Przegląd od AI', 'Podsumowanie AI',              // Polish
    'AI-översikt', 'AI-oversigt', 'KI-oversikt', 'AI-oversikt', 'AI-yleiskatsaus', // Nordic
    'Přehled od AI', 'Prehľad od AI',                 // Czech, Slovak
    'Prezentare generală generată de AI',             // Romanian
    'MI-áttekintés', 'AI-áttekintés',                 // Hungarian
    'Επισκόπηση AI', 'Επισκόπηση από AI',             // Greek
    'Обзор от ИИ', 'Огляд від ШІ',                    // Russian, Ukrainian
    'AI Genel Bakış', 'Yapay Zeka Genel Bakışı',      // Turkish
    'תקציר מ-AI', 'סקירה כללית של AI', 'סקירה של AI', // Hebrew
    'نظرة عامة بالذكاء الاصطناعي',                     // Arabic
    'एआई से खास जानकारी', 'AI से खास जानकारी',          // Hindi
    'Ikhtisar AI', 'Ringkasan AI',                    // Indonesian
    'Ringkasan AI', 'Gambaran Keseluruhan AI',        // Malay
    'Tổng quan do AI tạo',                            // Vietnamese
    'ภาพรวมโดย AI',                                   // Thai
    'AI による概要',                                   // Japanese
    'AI 개요',                                         // Korean
    'AI 摘要', 'AI 概览', 'AI 概覽',                    // Chinese
  ];
  const AI_OVERVIEW = namesRegex(AI_OVERVIEW_NAMES);

  // The "AI Mode" tab/button in the same languages.
  const AI_MODE = namesRegex([
    'AI Mode', 'AI-modus', 'KI-Modus', 'Mode IA', 'Modo IA', 'Modalità AI', 'Modalità IA',
    'Tryb AI', 'AI-läge', 'AI-tilstand', 'KI-modus', 'AI-modus', 'AI-tila', 'Režim AI',
    'Modul AI', 'Modul IA', 'MI mód', 'AI mód', 'Λειτουργία AI', 'Режим ИИ', 'Режим ШІ',
    'AI Modu', 'Yapay Zeka Modu', 'מצב AI', 'وضع الذكاء الاصطناعي', 'एआई मोड', 'AI मोड',
    'Mode AI', 'Chế độ AI', 'โหมด AI', 'AI モード', 'AI 모드', 'AI 模式',
  ]);

  const RULES = [
    // ── Everywhere in Workspace ─────────────────────────────────────────
    {
      id: 'sidePanel',
      apps: WORKSPACE,
      title: '"Ask Gemini" sparkle button and the Gemini side panel',
      selectors: [
        'button[aria-label="Ask Gemini"]',
        '[class*="appsElementsSidekickEntryPoint"]',
        '.appsElementsSidekickRoot',
        '.docsSidekickSideSheetRoot',
        // [stevo] Docs/Drive header Gemini buttons, Drive PDF viewer, Gmail/Chat header, Classroom sidebar
        '#docs-sidekick-button-container',
        '#docs-sidekick-gen-ai-promo-button-container',
        '#viewer-sidekick-button',
        '#WWNEkf',
        '#bPjCde',
        '.e5IPTd',
        '[role="menuitem"][href="/ai"]',
      ],
      labels: [/^ask gemini\b/i],
    },
    {
      id: 'writingTools',
      apps: ['gmail', ...EDITORS, 'forms'],
      title: '"Help me write", "Refine", "Polish" and Gemini suggestion items',
      selectors: [
        // [stevo] floating Help me write / Refine, Slides AI button, Gmail compose icon and prompt, Forms Help me create
        '.superfab-aitextgeneratormenu-button',
        '.inlineFabBubbleContainerRefineButtonContainer',
        '.appsSketchyPluginsFloatingToolbarFloatingToolbarComponentGenerativeAiButton',
        '.bDl[command="sdt"]',
        '.jKzJCd',
        '[data-action-id="freebird-open-help-me-ask-from-icon"]',
        '[role="menuitem"]:has(> [data-action-id="freebird-open-help-me-ask-from-icon"])',
      ],
      labels: [
        /^help me (write|create|organi[sz]e|visuali[sz]e|schedule)\b/i,
        /^refine\b/i,
        /^polish\b/i,
        /^(accept|reject)( all)? gemini suggestions?\b/i,
        /^gemini (search )?settings\b/i,
        /^help me visuali[sz]e\b/i,
        /^beautify this slide\b/i,
      ],
    },

    // ── Docs / Sheets / Slides ──────────────────────────────────────────
    {
      id: 'geminiMenu',
      apps: EDITORS,
      title: '"Gemini" menu in the menu bar',
      selectors: [
        '#docs-gemini-menu',
        // [stevo] Tools > Gemini
        '.apps-menuitem:has(.goog-menuitem-label[aria-label="Gemini 2"])',
      ],
      labels: [/^gemini$/i],
    },
    {
      id: 'promptBar',
      apps: [...EDITORS, 'drive'],
      title: 'Gemini prompt bar at the bottom of the page',
      selectors: [
        '.kixWizBarkickWrapper',
        '.kixWizBarkickContainer',
        '[class*="appsElementsSidekickBarkick"]',
        // Drive's floating Ask Gemini composer (collapsed and expanded).
        '[jsname="NfmUmf"] > c-wiz[jscontroller="aNQLzb"]',
      ],
      labels: [
        /^write with gemini\b/i,
        /^(show|hide|expand|collapse) (the )?gemini (bottom )?bar\b/i,
      ],
    },
    {
      id: 'aiNudges',
      apps: EDITORS,
      title: 'Floating AI nudges ("Create a slide", "Help me create a table"…)',
      selectors: [
        '[class*="appsElementsGenerativeAiNudge"]',
        '[class*="GenerativeaiNudges"]',
        '#canvas-nudge-surface',
        '.building-blocks-sidekick-entrypoint-button',
        // [stevo] Slides generate-slide rail/button, AI table promo
        '#content-library-rail-slide-generation-element',
        '#openSidekickForSlideGenerationButton',
        '.building-blocks-promo-container',
      ],
      labels: [/^create a slide$/i, /^help me create a table\b/i],
    },
    {
      id: 'startDialog',
      apps: EDITORS,
      title: 'Gemini "Let\'s start creating" dialog on new files (closed automatically)',
      selectors: [
        // [stevo] Forms Gemini popup on new form
        '[jsname="Vjwl5e"]:has(#getting-started-dialog-navigation-view)',
      ],
      labels: [],
      close: ['.getting-started-dialog-gemini .getting-started-dialog-close'],
    },
    {
      id: 'imageGen',
      apps: ['slides', 'docs'],
      title: '"Generate an image" buttons',
      selectors: [],
      labels: [/^generate (an )?image\b/i, /^create image\b/i],
    },
    {
      id: 'sheetsAi',
      apps: ['sheets'],
      title: '"Summarize this data" button and the =AI() function suggestion',
      selectors: [
        '.FormulaBarContainerGeminiSummarizeButton', '.ai-standard-menu-item',
        // [stevo] Gemini formula fix/generate, AI column
        '.geminiFixButtonWrapper',
        '.waffle-unified-formula-help-gemini-button-only',
        '.waffleGriddySuggestionsBubbleGeminiUi',
        '.extendTableControlsOverlayIconContainer:has(> .extendTableControlsOverlayColumnsmithIcon)',
      ],
      labels: [/^summari[sz]e this data\b/i],
    },

    // ── Drive ───────────────────────────────────────────────────────────
    {
      id: 'driveAi',
      apps: ['drive'],
      title: 'Gemini file actions, "Help me organize" and AI Overview search',
      selectors: [
        'button[aria-label="AI Overview search"]',
        // [stevo] Gemini actions within the selected-file toolbar
        '.iQnZTe.SMHH7',
        // [stevo] AI Overview search icon/results, Help me organize, audio overview
        '.p5rLxe.HBDJjb',
        '[data-test-id="help-me-organize-chip-container"]',
        '[data-target="aioButton"]',
        '.De8rPe',
        '.TLiyPe',
        'button[aria-label="Create an audio overview"]',
      ],
      labels: [
        /^catch me up\b/i,
        /^suggest file names?\b/i,
        /^summari[sz]e (this )?(file|folder|document)s?\b/i,
        /^suggest file moves\b/i,
        /^create an audio overview\b/i,
      ],
    },

    // ── Gmail ───────────────────────────────────────────────────────────
    {
      id: 'gmailSummary',
      apps: ['gmail', 'more'],
      title: '"Summarize this email" cards and buttons',
      selectors: [
        // [stevo] Gmail summary card, Gmail search AI overview, Chat "Summarize with Gemini" modal
        '.eJPjde',
        '.JLWipf',
        '.SDFSsb.oMuP2d:has([role="dialog"][data-promotype="19"])',
      ],
      labels: [
        /^summari[sz]e (this )?(email|thread|conversation)\b/i,
        /^summari[sz]e with gemini\b/i,
      ],
    },

    // ── Google Search ───────────────────────────────────────────────────
    {
      id: 'aiOverview',
      apps: ['search'],
      title: 'AI Overviews at the top of search results',
      selectors: [
        'div[jscontroller="EYwa3d"]',
        '#Odp5De:has(div[jscontroller="EYwa3d"])',
        // [stevo] AI-generated topic descriptions
        '[data-attrid="VisualDigestGeneratedDescription"]',
        '[data-attrid="VisualDigestGeneratedResult"]',
      ],
      labels: [],
      // Found from Google's own markers first (any language, any layout),
      // then from the heading; both climb to the widest wrapper that holds
      // no search results, search box or navigation.
      blocks: [{ anchors: ['[data-aioc]', 'div[jscontroller="EYwa3d"]'], heading: AI_OVERVIEW }],
    },
    {
      id: 'aiMode',
      apps: ['search'],
      title: '"AI Mode" tab and buttons',
      selectors: [
        // Never the Google logo/doodle, which sometimes links to AI Mode.
        'a[href*="udm=50"]:not(:has(#hplogo)):not(#mlogo):not(#hplogoo a)',
        // [stevo] AI Mode button in the search bar, tools below it, promo, sidebar
        '.plR5qb:not(.VzUPFe.Sw4CSc.PHjFye)',
        '[role="listitem"]:has(.olrp5b)',
        '[role="button"][data-azi][jsname="pLYtdd"]',
        '[role="button"][data-azi][jsname="KrqAEf"]',
        '[role="button"][data-azi][jsname="aG66rb"]',
        '[jscontroller="DyTeib"]',
        'button[data-lhsb="new"]',
        '#aim-lhs-panel-threads-view-container',
        '.aim-lhs-panel-container [jsname="gGP3ve"]',
        '.aim-lhs-panel-container .Vt1EGb',
      ],
      labels: [
        AI_MODE, /^dive deeper in ai mode\b/i,
        /^ai mode history\b/i,
      ],
    },
    // ── Promos, everywhere ──────────────────────────────────────────────
    {
      id: 'geminiPromos',
      apps: [...WORKSPACE, 'search', 'maps', 'launcher'],
      title: '"Try Gemini" callouts, Gemini upsell banners and the Gemini app tile',
      // [stevo] adapted from Stevo's AI Blocklist (MIT), see NOTICE
      selectors: [
        '[data-rp-placement-id="gemkick-pep-icon-callout-id"]',
        'div[data-container-id$=":growth_promo_banner:growth_promo_banner"]:has([data-action-behavior*="one.google.com/ai"])',
        '[data-dialog-id]:has([href="https://support.google.com/drive?p=gemini_drive_pdf"])',
        '.j6o35e:has([aria-label="You now have promotional access to audio overviews in Drive"])',
        '.javascriptMaterialdesignGm3WizDialog-dialog--sheet:has([src="https://www.gstatic.com/apps/upsell/sheets_magic_drag_without_toolbar.png"])',
        // App launcher (⋮⋮⋮): the Gemini tile, unless the user pinned it to favourites.
        '.LVal7b:not(.nq7pOb) .j1ei8c:has(> [data-pid="658"])',
        // Account menu: "Get a Google AI plan".
        '.bwIQH:has([data-label="Get a Google AI plan"])',
      ],
      labels: [/^try gemini\b/i, /^get a google ai plan\b/i],
    },
    {
      id: 'upgradeButton',
      apps: ['gmail', ...EDITORS, 'drive', 'calendar', 'gemini'],
      title: '"Upgrade" subscription button',
      selectors: [
        // Workspace editor, Drive, Gmail and Calendar promotion containers.
        '#workspace-onegoogle-pep-container',
        '[data-rp-onramp-input="947"]',
        '[data-pep-id="global-pep-gmail"]:has(> [data-action-behavior*="utm_campaign=upgrade_ogb"])',
        '[data-pep-id="global-pep-gmail"]:has(> [data-action-behavior*="Upgrade for premium features"])',
        '.nn5oJc:has([data-action-behavior*="utm_campaign=upgrade_ogb"])',
        // Google Gemini plan upsells.
        'g1-dynamic-upsell-button',
        '.adv-upsell',
        '[data-test-id="desktop-upgrade-tier2-button"]',
        '[data-test-id="bard-g1-dynamic-upsell-menu-button"]',
      ],
      selectorsByApp: {
        drive: ['.Iu19ad-OkO9ve-yp5uJf-j'],
      },
    },

    // ── Maps, YouTube, Photos ───────────────────────────────────────────
    {
      id: 'mapsAi',
      apps: ['maps'],
      title: '"Ask Maps" (Gemini in Maps) button and promo card',
      selectors: [
        // [stevo] rail, settings, dialog, Gemini review summary
        '[jsaction="navigationrail.askMaps"]',
        'li:has(> [jsaction="settings.askGemini"])',
        '[role="dialog"][aria-label="Ask anything about anywhere"]',
        '.elaCHf[data-report-this-summary-url]',
        '.AyRUI:has(+ .elaCHf[data-report-this-summary-url])',
      ],
      labels: [/^ask maps$/i],
      blocks: [{ card: /\bwith ask maps\b|^ask maps$/i }],
    },
    {
      id: 'youtubeAsk',
      apps: ['youtube'],
      title: '"Ask" (Gemini) button under videos and its chat panel',
      selectors: [
        'button-view-model.you-chat-entrypoint-button',
        '.you-chat-entrypoint-button',
        'ytd-engagement-panel-section-list-renderer[target-id="PAyouchat"]',
        // [stevo] Ask button wrapper, Ask questions / AI summary in description, Ask about this video, AI summaries, Ask YouTube search, live chat summary
        'yt-button-view-model:has(> .you-chat-entrypoint-button)',
        'yt-video-description-youchat-section-view-model',
        '#video-summary',
        'ytm-expandable-metadata-renderer:has(.expandableMetadataRendererCollapsedLeftSectionSummary)',
        '.ytp-suggested-action-badge[aria-label="Ask about this video"]',
        'ytd-expandable-metadata-renderer[has-video-summary]',
        '[chip-style="STYLE_AI_MODE_CHIP"]',
        '.ytSearchboxComponentActions > .ytSearchboxComponentActionsButton[client-ve-type]',
        '.ytSearchboxComponentAiSuggestionsContainer',
        'ytd-talk-to-recs-flow-renderer',
        'yt-live-chat-banner-manager:has(yt-live-chat-banner-chat-summary-renderer)',
      ],
      labels: [],
    },
    {
      id: 'photosAi',
      apps: ['photos'],
      title: '"Ask Photos" (Gemini search) and AI editing suggestions',
      selectors: [],
      labels: [/^ask photos\b/i, /^help me edit\b/i],
    },
    {
      id: 'webOnly',
      apps: ['search'],
      title: 'Always open the classic "Web" results view (no AI, no widgets)',
      description: 'Adds udm=14 to Google searches. Off by default because it also removes image, video and news carousels.',
      selectors: [],
      labels: [],
      defaultOn: false,
    },
  ];

  const DEFAULT_SETTINGS = {
    enabled: true,
    mode: 'hide', // 'hide' | 'highlight'
    apps: Object.fromEntries(APPS.map((a) => [a.id, true])),
    features: Object.fromEntries(RULES.map((r) => [r.id, r.defaultOn !== false])),
    customSelectors: '',
    customLabels: '',
    showBadge: true,
  };

  /** Fill in anything missing from stored settings (new rules, new apps). */
  function withDefaults(stored) {
    const s = stored && typeof stored === 'object' ? stored : {};
    return {
      ...DEFAULT_SETTINGS,
      ...s,
      apps: { ...DEFAULT_SETTINGS.apps, ...(s.apps || {}) },
      features: { ...DEFAULT_SETTINGS.features, ...(s.features || {}) },
    };
  }

  const api = { RULES, APPS, DEFAULT_SETTINGS, withDefaults, AI_OVERVIEW, AI_MODE, namesRegex };
  root.DeGeminiRules = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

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

// Layout report for a Google page, appended to rules.js + core.js by
// scripts/build.mjs to make docs/layout-probe.js. Paste that file into the
// browser console on a Google page. It changes nothing on the page and prints
// a short JSON report: page structure and what DeGemini would hide. It never
// includes URLs, search terms, result text or anything you typed.
(function () {
  const Rules = globalThis.DeGeminiRules;
  const Core = globalThis.DeGemini;
  const doc = document;
  const app = Core.detectApp(location.href);
  const rules = Core.activeRules(Rules.withDefaults(null), app);
  const vis = (e) => !!(e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
  const tag = (e) =>
    e.tagName.toLowerCase() +
    (e.id && !/^_|\d{3}/.test(e.id) ? '#' + e.id : '') +
    (e.getAttribute('role') ? '[role=' + e.getAttribute('role') + ']' : '') +
    (e.getAttribute('jscontroller') ? '[jsc=' + e.getAttribute('jscontroller') + ']' : '') +
    (e.getAttribute('jsname') ? '[jsn=' + e.getAttribute('jsname') + ']' : '') +
    (e.hasAttribute('data-aioc') ? '[data-aioc]' : '');
  const path = (e, stop) => { const out = []; for (let n = e; n && n !== stop && n !== doc.body; n = n.parentElement) out.push(tag(n)); return out.reverse(); };

  const report = {
    degemini: '2.3.0',
    app,
    lang: doc.documentElement.lang,
    width: innerWidth,
    mobile: /Android|iPhone|Mobile/.test(navigator.userAgent),
    installed: doc.documentElement.classList.contains(Core.ON_CLASS),
    page: { rso: !!doc.querySelector('#rso'), main: !!doc.querySelector('[role="main"]'), centerCol: !!doc.querySelector('#center_col') },
    rules: {},
  };

  for (const rule of rules) {
    const r = { selectors: {}, labels: [], blocks: [] };
    for (const sel of rule.selectors || []) {
      const n = doc.querySelectorAll(sel).length;
      if (n) r.selectors[sel] = n;
    }
    if (rule.labels && rule.labels.length) {
      for (const el of doc.querySelectorAll(Core.CONTROLS)) {
        const label = Core.labelOf(el);
        if (!Core.matchLabel(label, [rule])) continue;
        r.labels.push({ label, el: tag(el), href: el.hasAttribute('href'), userContent: !!el.closest(Core.USER_CONTENT), visible: vis(el) });
      }
    }
    for (const b of rule.blocks || []) {
      const anchorSel = (b.anchors || []).join(',');
      const starts = [...(anchorSel ? doc.querySelectorAll(anchorSel) : [])];
      const heads = [...doc.querySelectorAll(Core.HEADING)].filter((h) => { const t = Core.norm(h.textContent); return t.length <= 60 && b.heading && b.heading.test(t); });
      const blocks = new Map();
      for (const s of starts.concat(heads)) { const blk = Core.blockFor(s, anchorSel); if (blk) blocks.set(blk, s); }
      const inBlock = (e) => [...blocks.keys()].some((k) => k.contains(e));
      r.blocks.push({
        anchors: starts.length,
        headings: heads.map((h) => Core.norm(h.textContent)),
        headingPaths: heads.slice(0, 3).map((h) => path(h, doc.querySelector('[role="main"]')).slice(-12)),
        found: [...blocks.keys()].map((k) => ({ el: tag(k), parent: k.parentElement ? tag(k.parentElement) : null, height: Math.round(k.getBoundingClientRect().height), visible: vis(k) })),
        leftoverHeadings: heads.filter((h) => !inBlock(h)).length,
      });
    }
      if (Object.keys(r.selectors).length || r.labels.length || r.blocks.some((x) => x.anchors || x.headings.length)) report.rules[rule.id] = r;
  }

  // Possible misses: visible AI-looking short texts that no rule covers.
  const AIish = /\b(AI|KI|IA|Gemini|ИИ|ШІ)\b|AI\s?(モード|による)|תקציר מ-AI/;
  const hints = new Set();
  for (const el of doc.querySelectorAll(Core.CONTROLS + ',' + Core.HEADING)) {
    // Only what is actually on screen: hidden or collapsed UI isn't a miss.
    if (!vis(el) || el.closest(Core.USER_CONTENT) || el.closest('[data-degemini]')) continue;
    const t = Core.norm(el.getAttribute('aria-label') || el.textContent);
    if (t.length <= 40 && AIish.test(t)) hints.add(t + ' ← ' + tag(el));
    if (hints.size >= 15) break;
  }
  report.unmatchedAiLooking = [...hints].filter((h) => !Object.values(report.rules).some((r) => r.labels.some((l) => h.startsWith(l.label))));

  const json = JSON.stringify(report, null, 1);
  try { if (typeof copy === 'function') copy(json); } catch (_) {}
  console.log('%cDeGemini layout report (copied to clipboard if your browser allows):', 'font-weight:bold');
  console.log(json);
  return report;
})();
