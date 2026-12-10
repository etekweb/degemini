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
