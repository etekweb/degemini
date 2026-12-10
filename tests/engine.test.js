// Engine tests. Fixtures are trimmed copies of real Google markup captured
// from Docs, Sheets, Slides, Drive, Gmail and Search (December 2026).
const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');

const Rules = require('../src/rules.js');
const Core = require('../src/core.js');

function setup(url, body, settings) {
  const dom = new JSDOM(`<!doctype html><html><head></head><body>${body}</body></html>`, { url });
  const { window } = dom;
  const changes = [];
  const engine = Core.createEngine({
    document: window.document,
    window,
    url,
    onChange: (s) => changes.push(s),
  });
  engine.start(settings || Rules.withDefaults(null));
  const $ = (sel) => window.document.querySelector(sel);
  // Hidden either by a data attribute (label/block rules) or by our CSS (selector rules).
  const hidden = (sel) => {
    const el = $(sel);
    assert.ok(el, `fixture is missing ${sel}`);
    if (el.closest(`[${Core.ATTR}="hidden"]`)) return true;
    const css = window.document.getElementById('degemini-style').textContent;
    return css
      .split('\n')
      .map((l) => l.replace(/^html\.degemini-on /, '').replace(/ \{.*$/, ''))
      .filter((s) => !s.startsWith('[data-degemini'))
      .some((s) => { try { return !!el.closest(s); } catch (_) { return false; } });
  };
  return { window, engine, changes, $, hidden };
}

const DOC = 'https://docs.google.com/document/d/abc/edit';
const SHEET = 'https://docs.google.com/spreadsheets/d/abc/edit';
const SLIDES = 'https://docs.google.com/presentation/d/abc/edit';
const DRIVE = 'https://drive.google.com/drive/my-drive';
const GMAIL = 'https://mail.google.com/mail/u/0/#inbox';
const CALENDAR = 'https://calendar.google.com/calendar/r';
const GEMINI = 'https://gemini.google.com/app';
const SEARCH = 'https://www.google.com/search?q=how+do+volcanoes+form';

test('detectApp maps every supported URL', () => {
  assert.equal(Core.detectApp(DOC), 'docs');
  assert.equal(Core.detectApp(SHEET), 'sheets');
  assert.equal(Core.detectApp(SLIDES), 'slides');
  assert.equal(Core.detectApp(DRIVE), 'drive');
  assert.equal(Core.detectApp(GMAIL), 'gmail');
  assert.equal(Core.detectApp(SEARCH), 'search');
  assert.equal(Core.detectApp('https://www.google.co.uk/search?q=x'), 'search');
  assert.equal(Core.detectApp('https://www.google.com.au/'), 'search');
  assert.equal(Core.detectApp(CALENDAR), 'calendar');
  assert.equal(Core.detectApp(GEMINI), 'gemini');
  assert.equal(Core.detectApp('https://keep.google.com/'), 'more');
  assert.equal(Core.detectApp('https://docs.google.com/forms/d/x/edit'), 'forms');
  assert.equal(Core.detectApp('https://www.youtube.com/watch?v=x'), 'youtube');
  assert.equal(Core.detectApp('https://m.youtube.com/'), 'youtube');
  assert.equal(Core.detectApp('https://www.google.com/maps/@1,2,3z'), 'maps');
  assert.equal(Core.detectApp('https://www.google.de/maps/place/x'), 'maps');
  assert.equal(Core.detectApp('https://photos.google.com/'), 'photos');
  assert.equal(Core.detectApp('https://www.google.cat/search?q=x'), 'search');
  assert.equal(Core.detectApp('https://music.youtube.com/'), null);
  assert.equal(Core.detectApp('not a url'), null);
});

test('labelOf normalises Docs menu labels', () => {
  const { window } = new JSDOM('');
  const mk = (html) => {
    const d = window.document.createElement('div');
    d.innerHTML = html;
    return d.firstElementChild;
  };
  assert.equal(Core.labelOf(mk('<div class="goog-menuitem">Gemini(2)</div>')), 'Gemini');
  assert.equal(Core.labelOf(mk('<div class="goog-menuitem"><span class="goog-menuitem-label">Help me write</span>New</div>')), 'Help me write');
  assert.equal(Core.labelOf(mk('<div>Define \'Testing the Gemini …\'Ctrl+Shift+Y</div>')), 'Define');
  assert.equal(Core.labelOf(mk('<button aria-label="Ask Gemini"></button>')), 'Ask Gemini');
});

test('Docs: hides the Gemini menu, sparkle button, prompt bar and menu items', () => {
  const { hidden, engine } = setup(DOC, `
    <div id="docs-menubar">
      <div id="docs-file-menu" class="menu-button goog-control" role="menuitem">File</div>
      <div id="docs-gemini-menu" class="menu-button goog-control" role="menuitem">Gemini</div>
    </div>
    <button class="ask" aria-label="Ask Gemini"></button>
    <button class="share" aria-label="Share"></button>
    <div class="kixWizBarkickWrapper WithHideTransition"><div class="appsElementsPromptBoxRoot">
      <div class="appsElementsRichTextInputContentEditable" aria-label="Write with Gemini"></div></div></div>
    <div class="goog-menu" role="menu">
      <div class="goog-menuitem cut" role="menuitem"><span class="goog-menuitem-label">Cut</span></div>
      <div class="apps-hoverable-menu-separator-container s1"></div>
      <div class="goog-menuitem refine" role="menuitem"><span class="goog-menuitem-label">Refine the selected text</span>New</div>
      <div class="apps-hoverable-menu-separator-container s2"></div>
      <div class="goog-menuitem define" role="menuitem"><span class="goog-menuitem-label">Define 'my Gemini notes'</span></div>
      <div class="goog-menuitem accept" role="menuitem">Accept Gemini suggestionCtrl+Enter</div>
    </div>`);
  assert.ok(hidden('#docs-gemini-menu'));
  assert.ok(hidden('button.ask'));
  assert.ok(hidden('.kixWizBarkickWrapper'));
  assert.ok(hidden('.refine'));
  assert.ok(hidden('.accept'));
  assert.ok(!hidden('#docs-file-menu'));
  assert.ok(!hidden('button.share'));
  assert.ok(!hidden('.cut'));
  assert.ok(!hidden('.define'), 'quoted user text containing "Gemini" must not trigger');
  const st = engine.status();
  for (const id of ['geminiMenu', 'sidePanel', 'promptBar', 'writingTools']) assert.ok(st.hidden.includes(id), id);
});

test('Docs: collapses the double separator left after removing a menu item', () => {
  const { $ } = setup(DOC, `
    <div class="goog-menu" role="menu">
      <div class="goog-menuitem" role="menuitem">Cut</div>
      <div class="apps-hoverable-menu-separator-container s1"></div>
      <div class="goog-menuitem" role="menuitem">Refine the selected text</div>
      <div class="apps-hoverable-menu-separator-container s2"></div>
      <div class="goog-menuitem" role="menuitem">Comment</div>
    </div>`);
  const marked = [$('.s1'), $('.s2')].filter((s) => s.getAttribute(Core.ATTR) === 'sep');
  assert.equal(marked.length, 1, 'exactly one of the two adjacent separators is collapsed');
});

test('Docs: never touches the document canvas', () => {
  const { hidden } = setup(DOC, `
    <div class="kix-appview-editor"><div class="kix-page">
      <button class="in-doc">Ask Gemini</button>
    </div></div>`);
  assert.ok(!hidden('.in-doc'));
});

test('Sheets: hides Summarize this data, =AI() suggestion and Help me create a table', () => {
  const { hidden } = setup(SHEET, `
    <div id="formula-bar-container">
      <div class="FormulaBarContainerGeminiSummarizeButton goog-button-disabled" role="button">
        <div class="FormulaBarContainerGeminiButtonLabel">Summarize this data</div></div></div>
    <div id="t-formula-menu" class="goog-menu" role="menu">
      <div class="goog-menuitem waffle-insert-function-row ai-standard-menu-item" role="menuitem">AI</div>
      <div class="goog-menuitem sum" role="menuitem">SUM</div></div>
    <div class="docs-tiled-sidebar"><div class="docs-tiled-sidebar-content">
      <div class="docs-gm3-filled-button building-blocks-sidekick-entrypoint-button" role="button">
        <div>Help me create a table</div></div></div></div>
    <div id="waffle-grid-container"><div role="button" class="cell-btn">Gemini</div></div>`);
  assert.ok(hidden('.FormulaBarContainerGeminiSummarizeButton'));
  assert.ok(hidden('.ai-standard-menu-item'));
  assert.ok(hidden('.building-blocks-sidekick-entrypoint-button'));
  assert.ok(!hidden('.sum'));
  assert.ok(!hidden('.cell-btn'), 'spreadsheet grid is user content');
});

test('Slides: auto-closes the Gemini start dialog and hides nudges', () => {
  const { window, hidden, engine } = setup(SLIDES, `
    <div class="goog-modalpopup getting-started-dialog-gemini" role="dialog">
      <button class="getting-started-dialog-close" aria-label="Close"></button></div>
    <div id="canvas-nudge-surface"><div class="appsElementsGenerativeAiNudgeButtonNudgeRoot">
      <div class="appsElementsGenerativeAiNudgeButtonNudgeMainButton" role="button">Create a slide</div></div></div>
    <button class="gen" aria-label="Generate an image"></button>
    <button class="theme" aria-label="Theme"></button>`);
  // The click happened during start(); re-check via the rule list.
  assert.ok(engine.status().hidden.includes('startDialog'));
  assert.ok(hidden('#canvas-nudge-surface'));
  assert.ok(hidden('button.gen'));
  assert.ok(!hidden('button.theme'));
  void window;
});

test('Slides: close button is clicked once, not repeatedly', () => {
  const dom = new JSDOM(`<body><div class="getting-started-dialog-gemini"><button class="getting-started-dialog-close"></button></div></body>`, { url: SLIDES });
  let clicks = 0;
  dom.window.document.querySelector('button').addEventListener('click', () => clicks++);
  const engine = Core.createEngine({ document: dom.window.document, window: dom.window, url: SLIDES });
  engine.start(Rules.withDefaults(null));
  engine.scan();
  engine.scan();
  assert.equal(clicks, 1);
});

test('Drive: hides Ask Gemini chip but never a folder named "Gemini Gems"', () => {
  const { hidden, $ } = setup(DRIVE, `
    <div class="chips">
      <span class="chip-wrap"><span class="inner"><button class="chip-btn"><span>Ask Gemini</span></button></span></span>
      <span class="chip-wrap2"><button class="filter">Type</button></span>
      <div role="button" class="catch" aria-label="Catch me up"></div>
    </div>
    <div role="grid"><div role="row" data-id="folder1">
      <div aria-label="Gemini Gems Folder" role="button" class="folder">Gemini Gems</div></div></div>`);
  assert.ok(hidden('.chip-btn'));
  assert.ok($('.chip-wrap').hasAttribute(Core.ATTR), 'the whole chip wrapper is removed, not just the button');
  assert.ok(hidden('.catch'));
  assert.ok(!hidden('.filter'));
  assert.ok(!hidden('.folder'), 'user files must never be hidden');
});

test('Drive: hides the Gemini popup and selected-file Gemini actions while keeping file controls', () => {
  const { engine, hidden } = setup(DRIVE, `
    <div class="appsElementsSidekickBarkickRoot">
      <div role="textbox" contenteditable="true" aria-label="Ask Gemini"></div>
      <button aria-label="Send"></button>
    </div>
    <div role="toolbar" class="file-actions">
      <button class="move" aria-label="Move"></button>
      <div class="iQnZTe SMHH7"><button>Ask Gemini</button><button>Catch me up</button></div>
    </div>
    <div role="status" class="drive-notice">Upload complete</div>`);

  assert.ok(hidden('.appsElementsSidekickBarkickRoot'));
  assert.ok(hidden('.iQnZTe.SMHH7'));
  assert.ok(!hidden('.file-actions'));
  assert.ok(!hidden('.move'));
  assert.ok(!hidden('.drive-notice'));
  assert.ok(engine.status().hidden.includes('promptBar'));
  assert.ok(engine.status().hidden.includes('driveAi'));
});

test('Drive: hides the entire floating Ask Gemini composer in the Drive layout', () => {
  const { engine, hidden } = setup(DRIVE, `
    <div role="main">
      <div role="grid"><div role="row">Example file</div></div>
      <div class="J6YAyd" jscontroller="fFpKod" jsname="NfmUmf">
        <c-wiz class="eZqYN KsAm0c rdLrVb" jscontroller="aNQLzb">
          <div class="z30iIb" jsname="ZyWged">
            <span><span><button aria-label="Expand Ask Gemini prompt bar"></button></span></span>
            <div role="textbox" contenteditable="true" aria-label="Ask Gemini"></div>
          </div>
        </c-wiz>
      </div>
      <c-wiz class="other-widget"><button>New folder</button></c-wiz>
    </div>`);

  assert.ok(hidden('c-wiz[jscontroller="aNQLzb"]'));
  assert.ok(!hidden('[role="grid"]'));
  assert.ok(!hidden('.other-widget'));
  assert.ok(engine.status().hidden.includes('promptBar'));

  engine.update(Rules.withDefaults({ features: { promptBar: false } }));
  assert.ok(!hidden('c-wiz[jscontroller="aNQLzb"]'));
});

test('Gmail: hides Help me write and Summarize this email, not email rows', () => {
  const { hidden } = setup(GMAIL, `
    <div role="dialog" class="compose">
      <div role="button" class="hmw" aria-label="Help me write"></div>
      <div role="button" class="send">Send</div></div>
    <button class="sum">Summarize this email</button>
    <div role="main"><table role="grid"><tr role="row">
      <td><span role="link" class="row-link">Ask Gemini about pricing</span></td></tr></table></div>
    <div class="a3s"><a href="https://gemini.google.com" class="body-link">Ask Gemini</a></div>`);
  assert.ok(hidden('.hmw'));
  assert.ok(hidden('.sum'));
  assert.ok(!hidden('.send'));
  assert.ok(!hidden('.row-link'), 'email list is user content');
  assert.ok(!hidden('.body-link'), 'email body is user content');
});

test('Upgrade: hides subscription prompts on supported sites and honors its own switch', () => {
  // Editors, Drive and Gmail fixtures use promotion markers from easylist/easylist#24124.
  const editorPromo = '<div id="workspace-onegoogle-pep-container"><button id="upgrade">Upgrade</button></div>';
  const layouts = [
    [DOC, editorPromo],
    [SHEET, editorPromo],
    [SLIDES, editorPromo],
    [DRIVE, '<div data-rp-onramp-input="947"><button id="upgrade" aria-label="Upgrade"></button></div>'],
    [GMAIL, '<div data-pep-id="global-pep-gmail"><span data-action-behavior="Upgrade for premium features"><button id="upgrade">Upgrade</button></span></div>'],
    [GMAIL, '<div data-pep-id="global-pep-gmail"><span data-action-behavior="?utm_campaign=upgrade_ogb"><button id="upgrade">Mettre à niveau</button></span></div>'],
    [CALENDAR, '<div class="nn5oJc"><span data-action-behavior="?utm_campaign=upgrade_ogb"><button id="upgrade">Upgrade</button></span></div>'],
    [GEMINI, '<g1-dynamic-upsell-button><button id="upgrade">Upgrade to Google AI Ultra</button></g1-dynamic-upsell-button>'],
    [GEMINI, '<button id="upgrade" data-test-id="bard-g1-dynamic-upsell-menu-button">Upgrade</button>'],
    [GEMINI, '<a id="upgrade" data-test-id="desktop-upgrade-tier2-button" href="/upgrade">Upgrade</a>'],
    [GEMINI, '<div class="adv-upsell"><button id="upgrade">Upgrade</button></div>'],
  ];
  for (const [url, promo] of layouts) {
    const { engine, hidden, window } = setup(url, '<header>' + promo + '<button id="account">Account</button></header>' +
      '<main><a id="content-link" href="/upgrade">Upgrade</a></main>');
    assert.ok(hidden('#upgrade'), url);
    assert.ok(!hidden('#account'), url);
    assert.ok(!hidden('#content-link'), url);
    assert.ok(engine.status().hidden.includes('upgradeButton'), url);

    engine.update({ features: { upgradeButton: false } });
    assert.ok(!hidden('#upgrade'), url);
    assert.ok(!engine.status().hidden.includes('upgradeButton'), url);
    window.close();
  }
});

test('Upgrade: hides the outer wrapper only on Drive', () => {
  const markup = '<header><div id="wrapper" class="Iu19ad-OkO9ve-yp5uJf-j"></div><button id="account">Account</button></header>';
  const drive = setup(DRIVE, markup);
  const gmail = setup(GMAIL, markup);
  assert.ok(drive.hidden('#wrapper'));
  assert.ok(drive.engine.status().hidden.includes('upgradeButton'));
  assert.ok(!drive.hidden('#account'));
  assert.ok(!gmail.hidden('#wrapper'));

  drive.engine.update({ features: { upgradeButton: false } });
  assert.ok(!drive.hidden('#wrapper'));
  drive.window.close();
  gmail.window.close();
});

test('Search: hides AI Overview (selector) and the AI Mode tab, keeps results', () => {
  const { hidden } = setup(SEARCH, `
    <div class="tabs"><span class="tab"><a href="/search?q=x&udm=50" class="aimode">AI Mode</a></span>
      <span class="tab2"><a href="/search?q=x" class="all">All</a></span></div>
    <div id="center_col">
      <div id="Odp5De"><div jscontroller="EYwa3d" class="aio"><div>AI Overview</div><p>Volcanoes form…</p></div></div>
      <div id="rso"><div class="g result"><a href="https://example.com"><h3>AI Overview of volcanoes</h3></a></div></div>
    </div>`);
  assert.ok(hidden('.aio'));
  assert.ok(hidden('.aimode'));
  assert.ok(!hidden('.all'));
  assert.ok(!hidden('.result'));
});

test('Search: falls back to the "AI Overview" heading when Google renames the container', () => {
  const { $ } = setup(SEARCH, `
    <div id="center_col">
      <div class="top-block"><div class="x"><div class="h">AI Overview</div><p>Generated text</p></div></div>
      <div id="rso"><div class="result"><div>AI Overview</div>An organic result</div></div>
    </div>`);
  assert.equal($('.top-block').getAttribute(Core.ATTR), 'hidden');
  assert.ok(!$('#rso').closest(`[${Core.ATTR}]`), 'organic results are never hidden');
  assert.ok(!$('.result').hasAttribute(Core.ATTR));
});

test('Search: heading fallback works in other languages', () => {
  const { $ } = setup('https://www.google.fr/search?q=volcan', `
    <div id="center_col"><div class="top-block"><div>Vue d’ensemble IA</div></div><div id="rso"></div></div>`);
  assert.equal($('.top-block').getAttribute(Core.ATTR), 'hidden');
});

const NL = 'https://www.google.nl/search?q=test&hl=nl';

// Classic layout, Dutch, as served in December 2026 (structure kept, ids and
// obfuscated attributes trimmed). Overview above #rso, marked with data-aioc;
// "AI-modus" is a <button role="link"> with no href.
const NL_CLASSIC = `
  <div role="navigation"><div class="tabs">
    <div class="WMDtKb"><button role="link" class="aimode-btn" type="button">AI-modus</button></div>
    <div role="listitem"><a href="/search?q=test" class="all">Alle</a></div>
    <div class="more"><a href="/search?q=test&udm=50" class="aimode-more">AI-modus</a></div>
  </div></div>
  <textarea name="q">test</textarea>
  <div role="main"><div id="rcnt">
    <div class="SLPe5b"><div><div id="Odp5De"><div class="Kevs9"><div id="eKIzJc">
      <div class="hdzaWe"><div jscontroller="EYwa3d" class="aio-outer">
        <div id="m-x-content"><section>
          <div data-aioc="" class="aio-content">
            <div role="heading" aria-level="2"><strong>AI-overzicht</strong></div>
            <p>Alles werkt! Waar kan ik je vandaag mee helpen?</p>
          </div>
        </section></div>
        <button class="more-btn">Meer tonen</button>
      </div></div>
    </div></div></div></div></div>
    <div id="rso">
      <div class="result"><a href="https://nos.nl/x"><h3>Heb ik corona gehad?</h3></a><span>NOS</span></div>
    </div>
  </div></div>`;

test('Search (nl, classic layout): hides the whole overview and the AI-modus button', () => {
  const { $, hidden } = setup(NL, NL_CLASSIC);
  assert.ok(hidden('.aio-content'));
  assert.ok(hidden('.more-btn'), 'the "Meer tonen" button goes with the overview');
  assert.equal($('.SLPe5b').getAttribute(Core.ATTR), 'hidden', 'climbs to the widest wrapper outside the results');
  assert.ok(hidden('.aimode-btn'));
  assert.ok(hidden('.aimode-more'));
  assert.ok(!hidden('.all'));
  assert.ok(!hidden('.result'));
  assert.ok(!$('#rso').closest(`[${Core.ATTR}]`));
  assert.ok(!$('[role="navigation"]').closest(`[${Core.ATTR}="hidden"]`), 'tab bar itself stays');
});

test('Search (signed-out layout): overview with source cards and an Ask box is hidden whole', () => {
  const { $ } = setup(SEARCH, `
    <textarea name="q">why is the sky blue</textarea>
    <div role="main">
      <div class="top"><div id="Odp5De"><div jscontroller="EYwa3d">
        <div data-aioc=""><div role="heading">AI Overview</div><p>Rayleigh scattering…</p></div>
        <div class="sources">
          <a href="https://spaceplace.nasa.gov/x"><h3>Why is the Sky Blue? | NASA Space Place</h3></a>
          <a href="https://noaa.gov/y"><h3>Why is the Sky Blue? | NESDIS</h3></a>
          <button>Show all</button>
          <div role="navigation" class="carousel-nav"><button>›</button></div>
        </div>
        <div class="ask"><textarea placeholder="Ask anything"></textarea></div>
      </div></div></div>
      <div id="center_col"><div id="rso"><div class="result"><a href="https://x.org"><h3>Blue sky</h3></a></div></div></div>
    </div>`);
  assert.equal($('.top').getAttribute(Core.ATTR), 'hidden', 'whole block incl. sources and Ask box');
  assert.ok(!$('#center_col').closest(`[${Core.ATTR}]`));
});

test('Search (mobile site): overview is its own slot inside #rso; Videos and results stay', () => {
  const { $ } = setup(SEARCH, `
    <textarea name="q">how do rainbows form</textarea>
    <div role="main"><div id="rso">
      <div class="slot"><div class="wrap"><div jscontroller="EYwa3d"><div data-aioc="">
        <div role="heading">AI Overview</div><p>A rainbow forms when…</p>
        <a href="https://noaa.gov/x"><h3>National Environmental…</h3></a><button>Show more</button>
      </div></div></div></div>
      <div class="videos"><div role="heading">Videos</div><a href="https://youtube.com/x"><h3>How Do Rainbows Form?</h3></a></div>
    </div></div>`);
  assert.equal($('.slot').getAttribute(Core.ATTR), 'hidden');
  assert.ok(!$('.videos').hasAttribute(Core.ATTR));
  assert.ok(!$('#rso').hasAttribute(Core.ATTR));
});

test('Search (nl, left-rail layout): overview inside #rso with no known markers', () => {
  const { $, hidden } = setup(NL, `
    <div class="rail"><a href="/" class="g-logo">G</a></div>
    <textarea name="q">test</textarea>
    <div role="main"><div id="rso">
      <div class="newblock"><div class="inner">
        <div role="heading" aria-level="2"><span class="sparkle"></span><strong>AI‑overzicht</strong></div>
        <p>Alles werkt!</p><button>Meer tonen</button>
      </div></div>
      <div class="result"><a href="https://nos.nl/x"><h3>Heb ik corona gehad?</h3></a></div>
      <div class="result2"><a href="https://rivm.nl/y"><h3>Testen bij klachten</h3></a></div>
    </div></div>`);
  assert.equal($('.newblock').getAttribute(Core.ATTR), 'hidden', 'stops at the child of #rso');
  assert.ok(!hidden('.result'));
  assert.ok(!hidden('.result2'));
  assert.ok(!$('#rso').hasAttribute(Core.ATTR));
});

test('Search: never hides results that merely talk about AI Overviews', () => {
  const { $, hidden } = setup(SEARCH, `
    <textarea name="q">ai overview</textarea>
    <div role="main"><div id="rso">
      <div class="r1"><a href="https://blog.google/x"><h3>AI Overview</h3></a><span>An article title that is exactly the heading</span></div>
      <div class="r2"><div role="heading">AI Overviews: what are they?</div><a href="https://x.com"><h3>Explainer</h3></a></div>
      <div class="r3"><div>AI Overview</div><a href="https://y.com"><h3>Plain text inside a result</h3></a></div>
    </div></div>`);
  for (const r of ['.r1', '.r2', '.r3']) assert.ok(!hidden(r), r);
  assert.ok(!$('[data-degemini]'), 'nothing marked at all');
});

test('Search: AI Mode is recognised in many languages, but not inside results', () => {
  const { hidden } = setup('https://www.google.de/search?q=x', `
    <div class="tabs">
      <button role="link" class="de">KI‐Modus</button>
      <a href="/search?q=x" class="fr">Mode IA</a>
      <a href="/search?q=x" class="ja">AI モード</a>
      <a href="/search?q=x" class="keep">Bilder</a>
    </div>
    <div id="rso"><div class="res"><a href="https://ai.example"><h3>AI Mode</h3></a></div></div>`);
  for (const c of ['.de', '.fr', '.ja']) assert.ok(hidden(c), c);
  assert.ok(!hidden('.keep'));
  assert.ok(!hidden('.res'));
});

test('labelOf normalises odd Unicode (NBSP, zero-width, non-breaking hyphen)', () => {
  const { window } = setup(SEARCH, '');
  const b = window.document.createElement('button');
  b.textContent = 'AI\u00a0\u200bMode';
  assert.equal(Core.labelOf(b), 'AI Mode');
  assert.ok(Rules.AI_OVERVIEW.test(Core.norm('AI\u2011overzicht')));
  // Real headings seen on Google, December 2026.
  for (const t of ['AI Overview', 'AI-overzicht', 'Übersicht mit KI', 'Aperçu IA', 'AI による概要', 'תקציר מ-AI']) {
    assert.ok(Rules.AI_OVERVIEW.test(Core.norm(t)), t);
  }
});

test('labelOf ignores icon-font glyphs and icon ligature text', () => {
  const { window } = setup(SEARCH, '');
  const d = window.document;
  const b1 = d.createElement('button'); b1.textContent = '\uf628Ask Maps';
  assert.equal(Core.labelOf(b1), 'Ask Maps');
  const b2 = d.createElement('button');
  b2.innerHTML = '<i class="google-symbols" aria-hidden="true">spark</i><span>Ask Gemini</span>';
  assert.equal(Core.labelOf(b2), 'Ask Gemini');
  const b3 = d.createElement('button');
  b3.innerHTML = '<span class="material-symbols-outlined">auto_awesome</span>Help me write';
  assert.equal(Core.labelOf(b3), 'Help me write');
});

test('Maps: hides the Ask Maps promo card and rail button (icon glyph in label), keeps places', () => {
  const { $, hidden } = setup('https://www.google.com/maps/@32.08,34.78,14z', `
    <div class="rail"><div class="rail-item"><button class="ask-rail">\uf628Ask Maps</button></div>
      <div class="rail-item2"><button class="saved">\uf1c4Saved</button></div></div>
    <div class="panel">
      <div class="recent"><div role="heading">Ask Maps Café</div><a href="/maps/place/x">Ask Maps Café, Haifa</a></div>
      <div class="card"><div><h1>Make plans with Ask Maps New!</h1></div>
        <button>Road trip itinerary with hikes</button><button class="ask-card">\uf628Ask Maps</button><button aria-label="Close">×</button></div>
      <div class="traffic"><h2>Tel Aviv-Yafo</h2><p>Heavy traffic in this area</p></div>
    </div>`);
  assert.ok(hidden('.ask-rail'));
  assert.equal($('.card').getAttribute(Core.ATTR), 'hidden');
  assert.ok(!hidden('.saved'));
  assert.ok(!hidden('.traffic'));
  assert.ok(!hidden('.recent'), 'a place called "Ask Maps Café" is not the feature');
  assert.ok(!hidden('.panel'), 'the side panel itself stays');
});

test('YouTube: hides the Ask (Gemini) button and chat panel, never video titles', () => {
  const { hidden } = setup('https://www.youtube.com/watch?v=jNQXAC9IVRw', `
    <yt-player-quick-action-buttons><button-view-model class="ytSpecButtonViewModelHost you-chat-entrypoint-button"><button aria-label="Ask">Ask</button></button-view-model>
      <button-view-model class="ytSpecButtonViewModelHost share"><button aria-label="Share">Share</button></button-view-model></yt-player-quick-action-buttons>
    <ytd-engagement-panel-section-list-renderer target-id="PAyouchat" class="chat"></ytd-engagement-panel-section-list-renderer>
    <ytd-engagement-panel-section-list-renderer target-id="engagement-panel-comments-section" class="comments"></ytd-engagement-panel-section-list-renderer>
    <yt-lockup-view-model class="rec"><h3 title="Ask Gemini anything: AI explained"><a href="/watch?v=y">Ask Gemini anything: AI explained</a></h3></yt-lockup-view-model>`);
  assert.ok(hidden('.you-chat-entrypoint-button'));
  assert.ok(hidden('.chat'));
  assert.ok(!hidden('.share'));
  assert.ok(!hidden('.comments'));
  assert.ok(!hidden('.rec'));
});

test('Forms: hides Help me create a form', () => {
  const { hidden } = setup('https://docs.google.com/forms/d/x/edit', `
    <div role="toolbar"><div role="button" class="hmc">Help me create a form</div><div role="button" class="preview">Preview</div></div>`);
  assert.ok(hidden('.hmc'));
  assert.ok(!hidden('.preview'));
});

test('Search: never hides the Google logo when a doodle links to AI Mode', () => {
  const { hidden } = setup('https://www.google.com/', `
    <div id="hplogoo"><a class="doodle" href="/search?q=x&udm=50"><img id="hplogo" alt="Google"></a></div>
    <a id="mlogo" class="mlogo" href="/search?q=x&udm=50">Google</a>
    <a class="aimode" href="/search?q=x&udm=50">AI Mode</a>`);
  assert.ok(!hidden('.doodle'));
  assert.ok(!hidden('.mlogo'));
  assert.ok(hidden('.aimode'));
});

test('Gemini extras: Try Gemini, Gmail compose icon, Drive organize chip, launcher tile, account menu', () => {
  const g = setup(GMAIL, `
    <div data-rp-placement-id="gemkick-pep-icon-callout-id" class="try">Try Gemini</div>
    <div class="bDl" command="sdt">✨</div><div class="bDl" command="send" class="send">Send</div>
    <div class="eJPjde">Summary</div>`);
  assert.ok(g.hidden('.try'));
  assert.ok(g.hidden('.bDl[command="sdt"]'));
  assert.ok(!g.hidden('.bDl[command="send"]'));
  assert.ok(g.hidden('.eJPjde'));

  const d = setup(DRIVE, `<div data-test-id="help-me-organize-chip-container" class="org"><button>Help me organize</button></div>
    <div role="toolbar"><div role="button" class="moves">Suggest file moves</div><div role="button" class="share">Share</div></div>`);
  assert.ok(d.hidden('.org'));
  assert.ok(d.hidden('.moves'));
  assert.ok(!d.hidden('.share'));

  assert.equal(Core.detectApp('https://ogs.google.com/u/0/widget/app'), 'launcher');
  const l = setup('https://ogs.google.com/u/0/widget/app', `
    <div class="LVal7b"><ul><li class="j1ei8c gem"><a data-pid="658">Gemini</a></li><li class="j1ei8c gmail"><a data-pid="23">Gmail</a></li></ul></div>
    <div class="LVal7b nq7pOb"><ul><li class="j1ei8c fav"><a data-pid="658">Gemini</a></li></ul></div>
    <div class="bwIQH plan"><span data-label="Get a Google AI plan">Get a Google AI plan</span></div>`);
  assert.ok(l.hidden('.gem'));
  assert.ok(!l.hidden('.gmail'));
  assert.ok(!l.hidden('.fav'), 'a Gemini tile the user pinned to favourites stays');
  assert.ok(l.hidden('.plan'));
});

test('YouTube extras: description AI summary, Ask questions, Ask YouTube search, AI Mode chip', () => {
  const { hidden } = setup('https://www.youtube.com/watch?v=x', `
    <div id="description"><yt-video-description-youchat-section-view-model class="askq"></yt-video-description-youchat-section-view-model>
      <div id="video-summary">AI summary</div><div id="chapters" class="chapters">Chapters</div></div>
    <div class="ytSearchboxComponentActions"><button class="ytSearchboxComponentActionsButton ask" client-ve-type="1">Ask</button></div>
    <yt-chip-cloud-chip-renderer chip-style="STYLE_AI_MODE_CHIP" class="chip">Ask YouTube</yt-chip-cloud-chip-renderer>
    <yt-chip-cloud-chip-renderer chip-style="STYLE_DEFAULT" class="chip2">Shorts</yt-chip-cloud-chip-renderer>`);
  assert.ok(hidden('.askq'));
  assert.ok(hidden('#video-summary'));
  assert.ok(!hidden('.chapters'));
  assert.ok(hidden('.ask'));
  assert.ok(hidden('.chip'));
  assert.ok(!hidden('.chip2'));
});

test('a selector the browser rejects never stops the scan', () => {
  const s = Rules.withDefaults({ customSelectors: 'div:unknown-pseudo(x)', customLabels: 'Make it pop' });
  const { hidden } = setup(DOC, `<div role="button" class="pop">Make it pop</div>`, s);
  assert.ok(hidden('.pop'));
});

test('settings: app and feature toggles turn rules off', () => {
  const s = Rules.withDefaults({ apps: { docs: false } });
  const off = setup(DOC, `<div id="docs-gemini-menu" role="menuitem">Gemini</div>`, s);
  assert.ok(!off.hidden('#docs-gemini-menu'));
  assert.equal(off.engine.status().active, false);

  const s2 = Rules.withDefaults({ features: { geminiMenu: false } });
  const off2 = setup(DOC, `<div id="docs-gemini-menu" role="menuitem">Gemini</div><button class="a" aria-label="Ask Gemini"></button>`, s2);
  assert.ok(!off2.hidden('#docs-gemini-menu'));
  assert.ok(off2.hidden('button.a'));

  const s3 = Rules.withDefaults({ enabled: false });
  const off3 = setup(DOC, `<button class="a" aria-label="Ask Gemini"></button>`, s3);
  assert.ok(!off3.hidden('button.a'));
});

test('settings: custom labels and custom selectors', () => {
  const s = Rules.withDefaults({
    customLabels: 'Magic thing\n// comment',
    customSelectors: '.my-ai-thing\n:::invalid\n// .ignored',
  });
  const { hidden, engine } = setup(DOC, `
    <button class="m">Magic thing</button><button class="n">Not magic</button>
    <div class="my-ai-thing"></div><div class="ignored"></div>`, s);
  assert.ok(hidden('.m'));
  assert.ok(!hidden('.n'));
  assert.ok(hidden('.my-ai-thing'));
  assert.ok(!hidden('.ignored'));
  assert.ok(engine.status().hidden.includes('custom'));
});

test('peek shows everything again and back', () => {
  const { window, engine } = setup(DOC, `<button class="a" aria-label="Ask Gemini"></button>`);
  const html = window.document.documentElement;
  assert.ok(html.classList.contains(Core.ON_CLASS));
  engine.setPeek(true);
  assert.ok(!html.classList.contains(Core.ON_CLASS));
  assert.equal(engine.status().peeking, true);
  engine.setPeek(false);
  assert.ok(html.classList.contains(Core.ON_CLASS));
});

test('highlight mode outlines instead of hiding', () => {
  const s = Rules.withDefaults({ mode: 'highlight' });
  const { window } = setup(DOC, `<button aria-label="Ask Gemini"></button>`, s);
  const css = window.document.getElementById('degemini-style').textContent;
  assert.match(css, /outline: 2px dashed/);
  assert.match(css, /\[data-degemini="sep"\] \{ display: none/);
});

test('reacts to UI that appears later (MutationObserver)', async () => {
  const { window, $ } = setup(DOC, `<div id="root"></div>`);
  $('#root').innerHTML = '<div class="goog-menu" role="menu"><div class="goog-menuitem late" role="menuitem">Help me write</div></div>';
  await new Promise((r) => window.setTimeout(r, 60));
  assert.equal($('.late').getAttribute(Core.ATTR), 'hidden');
});

test('withDefaults fills in rules added in newer versions', () => {
  const s = Rules.withDefaults({ features: { sidePanel: false }, apps: { gmail: false } });
  assert.equal(s.features.sidePanel, false);
  assert.equal(s.features.aiOverview, true);
  assert.equal(s.features.webOnly, false, 'opt-in rule defaults off');
  assert.equal(s.apps.gmail, false);
  assert.equal(s.apps.search, true);
});
