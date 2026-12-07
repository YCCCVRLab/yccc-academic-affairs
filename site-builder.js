(() => {
  const $ = id => document.getElementById(id);
  let sb = null, actor = null, pages = [], settings = null, activeSlug = null, editingNew = false;
  let activeBlocks = [], selectedBlock = -1, settingsMode = false, dirty = false, device = 'desktop';
  let frame = null, previewScroll = 0, dragBlock = null, dragCard = null, previewLinks = false, scrollToNewBlock = false;
  let docMode = false, docRange = null, docToolbarWired = false;
  let collab = null, collabReady = false, collabTimer = null, pendingDraft = null, localEditedSinceRemote = false;
  let historyTarget = null, historyRows = [], lastSavedAt = null;
  let trackPresence = () => {};
  let queueLiveDraft = () => {};
  const collabTopic = 'aa-site-builder';
  const collabKey = (globalThis.crypto?.randomUUID?.() || ('sb-' + Math.random().toString(36).slice(2)));
  const adminBase = new URL('./', location.href);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const cleanUrl = (value, allowHash = true) => {
    const raw = String(value || '').trim();
    if (allowHash && (raw.startsWith('#/') || raw.startsWith('#main-content') || raw.startsWith('mailto:') || raw.startsWith('tel:'))) return raw;
    try { const u = new URL(raw, location.href); return ['https:', 'http:'].includes(u.protocol) ? u.href : ''; } catch { return ''; }
  };
  const safeHtml = html => {
    const doc = new DOMParser().parseFromString('<body>' + String(html || '') + '</body>', 'text/html');
    doc.querySelectorAll('script,object,embed,form,svg,math,base,meta,link').forEach(n => n.remove());
    doc.body.querySelectorAll('*').forEach(el => [...el.attributes].forEach(a => {
      const name = a.name.toLowerCase(), value = a.value.trim();
      if (name.startsWith('on') || name === 'srcdoc' || name === 'contenteditable' || name === 'draggable') el.removeAttribute(a.name);
      else if (['href', 'src', 'xlink:href'].includes(name) && value && !value.startsWith('#') && !value.startsWith('/') && !value.startsWith('./') && !value.startsWith('../') && !/^https?:|^mailto:|^tel:/i.test(value)) el.removeAttribute(a.name);
    }));
    return doc.body.innerHTML;
  };
  const clean = html => window.AA_SiteCMS?.cleanHtml ? window.AA_SiteCMS.cleanHtml(html) : safeHtml(html);
  const renderBlockHtml = block => window.AA_SiteCMS?.renderBlock ? window.AA_SiteCMS.renderBlock(block) : (['legacy_html', 'rich_text'].includes(block.type) ? clean(block.html) : '');
  const safeUrl = (value, embed = false) => window.AA_SiteCMS?.safeUrl ? window.AA_SiteCMS.safeUrl(value, embed) : cleanUrl(value);
  const status = (message, error = false) => {
    const e = $('sbStatus'); if (!e) return;
    e.textContent = message; e.style.background = error ? '#fff0ef' : '#eef4f7'; e.style.color = error ? '#9b1c1c' : '';
  };
  const setSaveLocation = message => {
    const e = $('sbSaveLocation'); if (e) e.textContent = message;
  };
  const defaultSettings = () => ({
    organization_name: 'York County Community College', site_name: 'Academic Affairs',
    hero_eyebrow: 'York County Community College', hero_title: 'Academic Affairs',
    hero_description: 'Faculty resources, teaching support, academic information, forms, policies, and professional learning.',
    hero_image_url: '', logo_url: 'https://www.nsnsports.net/wp-content/uploads/MascotLogoStack.png',
    theme: { navy: '#0a2240', blue: '#00a0df', gold: '#c6b784', gray: '#b1b1b1', page: '#f5f6f7', panel: '#ffffff', banner_variant: 'clean', hide_banner: false, compact_banner: false, hide_banner_college_name: false, hide_banner_logo: false, hide_banner_title: false, home_cards_minimal: false, home_cards_colorless: false, hide_home_nav: false, show_page_sidebar: true, show_link_columns: true, show_module_cards: true, scroll_sections: true, scrollbar_track: '#0a2240', scrollbar_thumb: '#c6b784', scrollbar_thumb_hover: '#d8c993', scrollbar_transparent_track: false },
    footer_name: 'York County Community College', footer_label: 'Academic Affairs',
    footer_links: [
      { label: 'YCCC Home', url: 'https://www.yccc.edu/' },
      { label: 'Virtual Campus', url: 'https://virtual.yccc.edu/home' },
      { label: 'Student Success Commons', url: 'https://virtual.yccc.edu/ssc' },
      { label: 'YCCC Library', url: 'https://virtual.yccc.edu/library' },
      { label: 'MCCS', url: 'https://mymccs.me.edu/ICS/MCCS_Policies/' },
      { label: 'Directory', url: 'https://www.yccc.edu/' },
      { label: 'Accessibility resources', url: '#/teaching-excellence/accessibility' },
      { label: 'Contact Academic Affairs', url: 'mailto:acrampton@mainecc.edu' }
    ]
  });
  const bannerVariants = [
    { value: 'campus', label: 'Campus photo', note: 'Original school background' },
    { value: 'branded', label: 'Branded text', note: '2024 navy/gold text hero' },
    { value: 'classic', label: 'Original image', note: 'Gold divider beside logo' },
    { value: 'clean', label: 'Clean image', note: 'No divider, extra top space' },
    { value: 'plain', label: 'White minimal', note: 'Logo and black text on white' }
  ];
  const bannerAsset = (file, version) => new URL('assets/' + file, adminBase).href + '?v=' + version;
  const bannerCampusAsset = bannerAsset('academic-affairs-banner-campus.jpg', '20261104-1');
  const bannerPlainLogo = bannerAsset('yccc-banner-logo.png', '20261106-2');
  const bannerAssetSet = variant => variant === 'classic'
    ? { desktop: bannerAsset('academic-affairs-banner-classic.svg', '20261104-1'), mobile: bannerAsset('academic-affairs-banner-classic-mobile.svg', '20261104-1') }
    : { desktop: bannerAsset('academic-affairs-banner.svg', '20261104-2'), mobile: bannerAsset('academic-affairs-banner-mobile.svg', '20261105-2') };
  const normalizeBannerVariant = value => bannerVariants.some(v => v.value === value) ? value : 'clean';
  const hexColor = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value || '') ? value : fallback;
  const scrollbarColorsFor = theme => ({
    track: hexColor(theme.scrollbar_track, '#0a2240'),
    thumb: hexColor(theme.scrollbar_thumb, '#c6b784'),
    hover: hexColor(theme.scrollbar_thumb_hover, '#d8c993')
  });
  const scrollbarPresets = [
    { value: 'gold-navy', label: 'Gold thumb · dark blue track' },
    { value: 'blue-gold', label: 'Blue thumb · gold track' },
    { value: 'navy-gold', label: 'Dark blue thumb · gold track' }
  ];
  const scrollbarPresetColors = (preset, theme) => {
    const navy = hexColor(theme.navy, '#0a2240'), gold = hexColor(theme.gold, '#c6b784'), blue = hexColor(theme.blue, '#00a0df');
    if (preset === 'gold-navy') return { track: navy, thumb: gold, hover: '#d8c993' };
    if (preset === 'blue-gold') return { track: gold, thumb: blue, hover: '#007eaf' };
    if (preset === 'navy-gold') return { track: gold, thumb: navy, hover: '#0e4d7e' };
    return null;
  };
  const scrollbarPresetFor = theme => {
    const current = scrollbarColorsFor(theme);
    return scrollbarPresets.find(preset => {
      const colors = scrollbarPresetColors(preset.value, theme);
      return colors && ['track', 'thumb', 'hover'].every(key => colors[key].toLowerCase() === current[key].toLowerCase());
    })?.value || 'custom';
  };
  const bannerThumb = variant => variant === 'plain'
    ? '<span class="sb-banner-thumb-plain">Academic Affairs</span>'
    : variant === 'branded'
      ? '<span>YCCC</span>'
      : variant === 'campus'
        ? '<span class="sb-banner-thumb-label">Academic Affairs</span>'
        : `<img src="${esc(bannerAssetSet(variant).desktop)}" alt="">`;
  const bannerThumbStyle = variant => variant === 'campus'
    ? ` style="background-image:url('${esc(bannerCampusAsset)}')"`
    : '';
  const bannerMarkup = (source, variant) => {
    const title = source.hero_title || 'Academic Affairs';
    const description = source.hero_description || '';
    if (variant === 'branded') {
      return `<section class="hero hero-brand is-branded" data-banner-variant="branded" aria-labelledby="hero-title"><div class="hero-content"><div class="hero-brand-badge" aria-hidden="true"><img src="https://www.yccc.edu/app/themes/yccc/dist/img/logo_emblem.png" alt="" width="144" height="144"></div><p class="eyebrow">${esc(source.hero_eyebrow || 'York County Community College')}</p><h1 id="hero-title">${esc(title)}</h1><p>${esc(description)}</p></div></section>`;
    }
    if (variant === 'campus') {
      return `<section class="hero hero-brand is-campus" data-banner-variant="campus" aria-labelledby="hero-title"><div class="hero-content"><p class="eyebrow">${esc(source.hero_eyebrow || 'York County Community College')}</p><h1 id="hero-title">${esc(title)}</h1><p>${esc(description)}</p></div></section>`;
    }
    if (variant === 'plain') {
      return `<section class="hero hero-brand is-plain" data-banner-variant="plain" aria-labelledby="hero-title"><div class="hero-content"><img class="hero-plain-logo" src="${esc(bannerPlainLogo)}" alt="York County Community College"><div class="hero-plain-copy"><p class="eyebrow">${esc(source.hero_eyebrow || 'York County Community College')}</p><h1 id="hero-title">${esc(title)}</h1><p>${esc(description)}</p></div></div></section>`;
    }
    const assets = bannerAssetSet(variant);
    return `<section class="hero hero-brand" data-banner-variant="${variant}" aria-labelledby="hero-title"><h1 class="sr-only" id="hero-title">${esc(title)}</h1><picture class="hero-brand-picture"><source media="(max-width: 900px)" srcset="${esc(assets.mobile)}" type="image/svg+xml"><img class="hero-brand-image" src="${esc(assets.desktop)}" alt="${esc(description)}" loading="eager" decoding="async"></picture></section>`;
  };
  const siteSettings = () => settings || defaultSettings();
  const currentPage = () => pages.find(p => p.slug === activeSlug) || null;
  const pageRoute = page => page.is_home || page.slug === 'home' ? '#/' : '#/' + ((page.parent_slug ? page.parent_slug + '/' : '') + page.slug);
  const order = (a, b) => (Number(a.page_order) || 0) - (Number(b.page_order) || 0) || String(a.title || '').localeCompare(String(b.title || ''));
  const homeCardPages = () => pages.filter(p => !p.parent_slug && !p.is_home && p.show_home_card).sort(order);
  const routeFromHref = href => {
    const raw = String(href || '').trim();
    if (!raw.startsWith('#/')) return '';
    const path = raw.slice(2).split(/[?#]/)[0].replace(/^\/+|\/+$/g, '');
    if (!path) return 'home';
    const exact = pages.find(p => p.slug === path || pageRoute(p).slice(2) === path);
    if (exact) return exact.slug;
    const last = path.split('/').pop();
    return pages.find(p => p.slug === last)?.slug || '';
  };

  const blockDefaults = type => {
    if (type === 'embed') return { type, url: '', title: 'Embedded content', height: 480, caption: '' };
    if (type === 'image') return { type, url: '', alt: '', caption: '', link: '' };
    if (type === 'heading') return { type, text: 'Section heading', level: 2, eyebrow: '' };
    if (type === 'callout') return { type, title: 'Important information', text: '', tone: 'info', link: '', link_label: '' };
    if (['links', 'cards', 'faq'].includes(type)) return { type, title: type === 'faq' ? 'Frequently asked questions' : '', category: 'General', items: [] };
    return { type: 'rich_text', html: '<p>Start writing here.</p>' };
  };
  const blockPalette = [['rich_text', 'Text'], ['heading', 'Heading'], ['callout', 'Callout'], ['links', 'Links'], ['cards', 'Cards'], ['faq', 'FAQ'], ['image', 'Image'], ['embed', 'Embed']];
  const blockName = type => ({ legacy_html: 'Existing content', rich_text: 'Text', links: 'Link list', cards: 'Card grid', faq: 'FAQ', embed: 'Embed', image: 'Image', heading: 'Heading', callout: 'Callout' }[type] || type);
  const addBlockMarkup = () => `<div class="sb-add-zone" data-sb-add-zone><button type="button" class="sb-add-button" data-sb-add-toggle aria-expanded="false"><span aria-hidden="true">+</span> Add content</button><div class="sb-add-menu" data-sb-add-menu hidden><p>Add a section at the end of this page.</p>${blockPalette.map(([type, label]) => `<button type="button" data-sb-add-block="${type}">${esc(label)}</button>`).join('')}</div></div>`;

  const buildShell = () => {
    const root = $('siteBuilderApp'); if (!root) return;
    root.innerHTML = `
      <div class="builder-shell">
        <div class="builder-head">
          <div><p class="builder-kicker">Academic Affairs</p><h2 class="builder-title">Site Builder</h2><p class="builder-subtitle">Drag sections and home cards by the ⠿ handle. Click text to edit it. Use + Add content at the bottom of the page to add a section. Links and buttons stay inactive in edit mode; switch to Preview links when you want to test them. Changes stay private until you publish.</p><p class="sb-storage-note">Changes are saved in Supabase: pages in <code>aa_site_pages</code>, branding and footer in <code>aa_site_settings</code>. The public site reads only published pages.</p></div>
          <div class="sb-actions"><button id="sbDocOpen" type="button" class="sb-button sb-doc-open">Document editor</button><button id="sbHistory" type="button" class="sb-button">History</button><button id="sbTemplate" type="button" class="sb-button">Template &amp; embed</button><button id="sbViewSite" type="button" class="sb-button">View site</button><button id="sbFullscreen" type="button" class="sb-button" aria-pressed="false">Full screen</button><button id="sbSaveDraft" type="button" class="sb-button">Save draft</button><button id="sbPublish" type="button" class="sb-button primary">Publish</button></div>
        </div>
        <div id="sbStatus" class="builder-status" role="status">Loading site content…</div>
        <div class="sb-builder-meta"><span id="sbSaveLocation" class="sb-save-location">Storage: Supabase · loading…</span><span id="sbCollabState" class="sb-collab-state" title="Live editor presence and draft sync">Live collaboration: connecting…</span></div>
        <div id="sbLiveNotice" class="sb-live-notice" hidden><span></span><button id="sbApplyRemote" type="button">Apply live edits</button><button id="sbDismissRemote" type="button">Dismiss</button></div>
        <div id="sbSidePanel" class="sb-side-panel hidden" role="dialog" aria-modal="false" aria-labelledby="sbSideTitle"><div class="sb-side-head"><h3 id="sbSideTitle">History</h3><button id="sbSideClose" type="button" aria-label="Close panel">×</button></div><div id="sbSideBody" class="sb-side-body"></div></div>
        <div class="builder-layout">
          <aside class="builder-tree"><h3>Pages</h3><p class="sb-muted">Pages follow the same sections and nav as the public site.</p><div class="builder-actions"><button id="sbNewSection" type="button">New section</button><button id="sbNewPage" type="button">New page</button><button id="sbSiteSettings" type="button">Site settings</button></div><div id="sbTreeList"></div></aside>
          <div class="builder-editor">
            <div class="sb-page-head"><div><p class="builder-kicker" id="sbPageKicker">Page</p><h3 id="sbPageTitle">Loading…</h3><p class="sb-muted" id="sbPageMeta"></p></div><div class="sb-actions"><button id="sbPageSettings" type="button" class="sb-button">Page settings</button></div></div>
            <div class="sb-canvas">
              <div class="sb-toolbar"><div class="sb-toolbar-label">Page content</div><div class="sb-toolbar-right"><button id="sbPreviewLinks" type="button" class="sb-mode-toggle" aria-pressed="false" title="When off, links and buttons select their section instead of navigating. Turn on to test them.">Preview links</button><div class="sb-device" id="sbDevice"><button type="button" data-device="desktop" class="active">Desktop</button><button type="button" data-device="tablet">Tablet</button><button type="button" data-device="phone">Phone</button></div></div></div>
              <div class="sb-workspace"><div class="sb-frame-wrap" id="sbFrameWrap" data-device="desktop"><iframe id="sbPreview" class="sb-frame" title="Editable page preview"></iframe></div><aside class="sb-inspector" id="sbInspector"></aside></div>
            </div>
          </div>
        </div>
        <div id="sbDocEditor" class="sb-doc" hidden aria-label="Academic Affairs site document editor">
          <header class="doc-bar">
            <div class="doc-brand">
              <span class="doc-mark" aria-hidden="true">AA</span>
              <span class="doc-brand-text"><strong>Academic Affairs</strong><small>Site document editor</small></span>
              <span class="doc-route" id="sbDocRoute">#/</span>
            </div>
            <label class="doc-switch"><span>Document</span><select id="sbDocPageSelect"></select></label>
            <div class="doc-bar-actions">
              <button type="button" class="doc-btn ghost" id="sbDocHistoryOpen" title="See and restore earlier saved versions">Version history</button>
              <span class="doc-state" id="sbDocSaveState">Saved</span>
              <button type="button" class="doc-btn" id="sbDocSaveDraft">Save draft</button>
              <button type="button" class="doc-btn primary" id="sbDocPublish">Publish</button>
              <button type="button" class="doc-btn ghost" id="sbDocClose">Close</button>
            </div>
          </header>
          <nav class="doc-tabs" role="tablist" aria-label="Editor tabs">
            <button type="button" role="tab" data-doc-tab="home" aria-selected="true" class="is-active">Home</button>
            <button type="button" role="tab" data-doc-tab="insert" aria-selected="false">Insert</button>
            <button type="button" role="tab" data-doc-tab="design" aria-selected="false">Design</button>
            <button type="button" role="tab" data-doc-tab="page" aria-selected="false">Page</button>
            <span class="doc-tabs-hint">Click anything in the page — text, a card, the banner, a header or sidebar link — to edit, move, or remove it.</span>
          </nav>
          <div class="doc-ribbon" role="toolbar" aria-label="Document tools">
            <div class="doc-ribbon-panel" data-doc-tab-panel="home">
            <div class="doc-group">
              <div class="doc-row">
                <button type="button" id="sbDocUndo" data-doc-command="undo" title="Undo (Ctrl+Z)" aria-label="Undo">↶</button>
                <button type="button" id="sbDocRedo" data-doc-command="redo" title="Redo (Ctrl+Shift+Z)" aria-label="Redo">↷</button>
              </div>
            </div>
            <div class="doc-group">
              <div class="doc-row">
                <label class="doc-select"><span>Style</span><select id="sbDocStyle" aria-label="Paragraph style"><option value="p">Normal text</option><option value="h2">Heading</option><option value="h3">Subheading</option></select></label>
              </div>
            </div>
            <div class="doc-group">
              <div class="doc-row">
                <button type="button" data-doc-command="bold" title="Bold (Ctrl+B)" aria-label="Bold"><strong>B</strong></button>
                <button type="button" data-doc-command="italic" title="Italic (Ctrl+I)" aria-label="Italic"><em>I</em></button>
                <button type="button" data-doc-command="underline" title="Underline (Ctrl+U)" aria-label="Underline"><u>U</u></button>
                <button type="button" data-doc-command="strikeThrough" title="Strikethrough" aria-label="Strikethrough"><s>S</s></button>
                <span class="doc-swatches" aria-label="Text color">
                  <button type="button" class="doc-swatch" data-doc-color="#0a2240" style="background:#0a2240" title="Navy text" aria-label="Navy text"></button>
                  <button type="button" class="doc-swatch" data-doc-color="#007eaf" style="background:#007eaf" title="Blue text" aria-label="Blue text"></button>
                  <button type="button" class="doc-swatch" data-doc-color="#8a7638" style="background:#8a7638" title="Gold text" aria-label="Gold text"></button>
                  <button type="button" class="doc-swatch" data-doc-color="#26323b" style="background:#26323b" title="Dark text" aria-label="Dark text"></button>
                </span>
              </div>
            </div>
            <div class="doc-group">
              <div class="doc-row">
                <button type="button" data-doc-align="left" title="Align left" aria-label="Align left">Left</button>
                <button type="button" data-doc-align="center" title="Center" aria-label="Center">Center</button>
                <button type="button" data-doc-align="right" title="Align right" aria-label="Align right">Right</button>
                <button type="button" data-doc-list="unordered" title="Bulleted list" aria-label="Bulleted list">•</button>
                <button type="button" data-doc-list="ordered" title="Numbered list" aria-label="Numbered list">1.</button>
                <button type="button" data-doc-link title="Add a link (Ctrl+K)">Link</button>
                <button type="button" data-doc-command="unlink" title="Remove the link" aria-label="Remove the link">Remove link</button>
                <button type="button" data-doc-command="removeFormat" title="Clear formatting">Clear formatting</button>
              </div>
            </div>
            <div class="doc-group">
              <div class="doc-row">
                <button type="button" id="sbDocInsertBtn" aria-expanded="false" aria-haspopup="true">+ Insert section</button>
                <button type="button" data-doc-block-action="up" title="Move section up (Alt+↑)" aria-label="Move section up">↑</button>
                <button type="button" data-doc-block-action="down" title="Move section down (Alt+↓)" aria-label="Move section down">↓</button>
                <button type="button" data-doc-block-action="duplicate" title="Duplicate section" aria-label="Duplicate section">⧉</button>
                <button type="button" data-doc-block-action="move" title="Move this section to another page">Move to…</button>
                <button type="button" data-doc-block-action="delete" title="Remove section" aria-label="Remove section">Remove</button>
              </div>
            </div>
          </div>
            <div class="doc-ribbon-panel" data-doc-tab-panel="insert" hidden>${docInsertRibbon()}</div>
            <div class="doc-ribbon-panel" data-doc-tab-panel="design" hidden>${docDesignRibbon()}</div>
            <div class="doc-ribbon-panel" data-doc-tab-panel="page" hidden>${docPageRibbon()}</div>
          </div>
          <div class="doc-insert-menu" id="sbDocInsertMenu" hidden role="menu" aria-label="Insert a section"></div>
          <div class="doc-main">
            <aside class="doc-rail">
              <div class="doc-rail-block">
                <div class="doc-rail-head"><h3>Documents</h3><span id="sbDocDocCount"></span></div>
                <input id="sbDocSearch" type="search" placeholder="Search pages" aria-label="Search pages" autocomplete="off">
                <div class="doc-docs" id="sbDocDocs"></div>
              </div>
              <div class="doc-rail-block doc-rail-outline">
                <div class="doc-rail-head"><h3>Sections</h3><span id="sbDocSectionCount"></span></div>
                <div class="doc-outline" id="sbDocOutline"></div>
                <button type="button" class="doc-add" id="sbDocAddSection">+ Add a section</button>
              </div>
            </aside>
            <div class="doc-stage" id="sbDocStage">
              <div class="doc-stage-inner">
                <div class="doc-sheet"><iframe id="sbDocFrame" class="doc-frame" title="Page content — click any section to edit it"></iframe></div>
                <p class="doc-paper-note">Shown with the public site styles. Drag the ⠿ handle to reorder a section.</p>
              </div>
            </div>
            <aside class="doc-panel" id="sbDocPanel" aria-label="Section settings"></aside>
          </div>
          <footer class="doc-status">
            <span id="sbDocWords">0 words</span>
            <span id="sbDocSelection">Page · click anything to edit it</span>
            <span id="sbDocPagePos">Page 1 of 1</span>
            <span class="doc-status-spacer"></span>
            <span id="sbDocNotice" role="status"></span>
            <span class="doc-zoom" aria-label="Zoom"><button type="button" data-doc-zoom="out" title="Zoom out">−</button><button type="button" data-doc-zoom="fit" id="sbDocZoomLabel" title="Fit the page to the window">Fit</button><button type="button" data-doc-zoom="in" title="Zoom in">+</button></span>
            <span class="doc-shortcuts">Ctrl+Z undo · Alt+↑/↓ move · Ctrl+S save</span>
          </footer>
          <div class="doc-dialog" id="sbDocDialog" hidden role="dialog" aria-modal="true" aria-labelledby="sbDocDialogTitle">
            <form class="doc-dialog-card" id="sbDocDialogForm">
              <h3 id="sbDocDialogTitle">Add a link</h3>
              <div id="sbDocDialogFields"></div>
              <div class="doc-dialog-actions">
                <button type="button" class="doc-btn ghost-dark" id="sbDocDialogCancel">Cancel</button>
                <button type="submit" class="doc-btn primary-dark" id="sbDocDialogApply">Apply</button>
              </div>
            </form>
          </div>
          <div class="doc-history" id="sbDocHistoryView" hidden role="dialog" aria-modal="true" aria-labelledby="sbDocHistoryTitle">
            <div class="doc-history-card">
              <header class="doc-history-head">
                <div><h3 id="sbDocHistoryTitle">Version history</h3><p id="sbDocHistoryMeta">Saved versions of this page, newest first.</p></div>
                <button type="button" class="doc-history-close" id="sbDocHistoryClose" aria-label="Close version history">×</button>
              </header>
              <div class="doc-history-list" id="sbDocHistoryList"></div>
              <footer class="doc-history-foot">
                <p id="sbDocHistoryHint">Choose a version to restore it.</p>
                <div class="doc-history-actions">
                  <button type="button" class="doc-btn ghost-dark" id="sbDocHistoryCancel">Close</button>
                  <button type="button" class="doc-btn primary-dark" id="sbDocHistoryRestore" disabled>Restore this version</button>
                </div>
              </footer>
            </div>
          </div>
        </div>
      </div>`;
    $('sbViewSite').onclick = () => window.open(new URL('index.html', adminBase).href, '_blank', 'noopener');
    $('sbHistory').onclick = openHistory;
    $('sbTemplate').onclick = openTemplatePanel;
    $('sbSideClose').onclick = closeSidePanel;
    $('sbApplyRemote').onclick = applyPendingDraft;
    $('sbDismissRemote').onclick = () => { pendingDraft = null; setLiveNotice(''); };
    $('sbSaveDraft').onclick = () => savePage(false);
    $('sbPublish').onclick = () => savePage(true);
    $('sbFullscreen').onclick = toggleFullscreen;
    $('sbPreviewLinks').onclick = togglePreviewLinks;
    syncPreviewModeButton();
    $('sbNewSection').onclick = () => startDraft(null, true);
    $('sbNewPage').onclick = () => startDraft(currentRoot(), false);
    $('sbSiteSettings').onclick = editSettings;
    $('sbPageSettings').onclick = () => selectBlock(-1);
    $('sbDocOpen').onclick = openDocumentEditor;
    $('sbDocClose').onclick = closeDocumentEditor;
    $('sbDocSaveDraft').onclick = () => saveDocument(false);
    $('sbDocPublish').onclick = () => saveDocument(true);
    $('sbDocHistoryOpen').onclick = docOpenVersions;
    $('sbDocHistoryClose').onclick = docCloseVersions;
    $('sbDocHistoryCancel').onclick = docCloseVersions;
    $('sbDocHistoryRestore').onclick = docRestorePickedVersion;
    $('sbDocHistoryView').addEventListener('click', event => { if (event.target === event.currentTarget) docCloseVersions(); });
    $('sbDocPageSelect').onchange = event => {
      if (!docMode) return;
      const slug = event.target.value;
      if (slug && slug !== activeSlug) navigateTo(slug);
      const select = $('sbDocPageSelect'); if (select && docMode) select.value = activeSlug || '';
    };
    wireDocEditor();
    // The component palette lives at the bottom of the page preview.

    $('sbDevice').onclick = event => {
      const b = event.target.closest('[data-device]'); if (!b) return;
      device = b.dataset.device; $('sbFrameWrap').dataset.device = device;
      $('sbDevice').querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b));
    };
  };

  const renderTree = () => {
    const tree = $('sbTreeList'); if (!tree) return;
    tree.replaceChildren();
    const makeButton = (page, indent) => {
      const line = document.createElement('div'); line.className = 'builder-tree-item'; line.style.marginLeft = (indent * 13) + 'px';
      const b = document.createElement('button'); b.type = 'button'; b.textContent = (page.published ? '' : '◌ ') + (page.nav_label || page.title || page.slug);
      b.setAttribute('aria-current', page.slug === activeSlug ? 'page' : 'false'); b.onclick = () => navigateTo(page.slug);
      line.append(b);
      const up = document.createElement('button'); up.type = 'button'; up.textContent = '↑'; up.title = 'Move up'; up.className = 'tree-add'; up.onclick = () => movePage(page, -1);
      const down = document.createElement('button'); down.type = 'button'; down.textContent = '↓'; down.title = 'Move down'; down.className = 'tree-add'; down.onclick = () => movePage(page, 1);
      line.append(up, down); tree.append(line);
    };
    const home = pages.find(p => p.is_home || p.slug === 'home'); if (home) makeButton(home, 0);
    const roots = pages.filter(p => !p.parent_slug && !p.is_home).sort(order);
    roots.forEach(root => { makeButton(root, 0); pages.filter(p => p.parent_slug === root.slug).sort(order).forEach(child => makeButton(child, 1)); });
    pages.filter(p => p.parent_slug && !pages.some(q => q.slug === p.parent_slug)).forEach(p => makeButton(p, 0));
  };

  const updatePageHead = () => {
    const kicker = $('sbPageKicker'), title = $('sbPageTitle'), meta = $('sbPageMeta');
    const save = $('sbSaveDraft'), publish = $('sbPublish'); if (!title) return;
    if (settingsMode) {
      kicker.textContent = 'Site-wide settings'; title.textContent = 'Branding, hero, and footer'; meta.textContent = 'Changes apply across the public site.';
      meta.classList.remove('is-dirty'); save?.classList.add('hidden'); publish?.classList.add('hidden'); setSaveLocation('Storage: Supabase → aa_site_settings'); return;
    }
    save?.classList.remove('hidden'); publish?.classList.remove('hidden');
    const page = currentPage();
    if (!page) { kicker.textContent = 'Page'; title.textContent = 'Choose a page'; meta.textContent = ''; setSaveLocation('Storage: Supabase · choose a page'); save?.classList.add('hidden'); publish?.classList.add('hidden'); return; }
    kicker.textContent = editingNew ? 'New page' : (page.is_home ? 'Home page' : 'Page');
    title.textContent = page.title || 'Untitled page';
    const route = page.is_home ? '#/' : '#/' + ((page.parent_slug ? page.parent_slug + '/' : '') + (page._draftSlug || page.slug));
    meta.textContent = (editingNew ? 'Not saved yet' : (page.published ? 'Published' : 'Draft')) + ' · ' + route + ' · ' + activeBlocks.length + (activeBlocks.length === 1 ? ' section' : ' sections') + (dirty ? ' · Unsaved changes' : '');
    meta.classList.toggle('is-dirty', dirty);
    setSaveLocation('Storage: Supabase → aa_site_pages · ' + (page._draftSlug || page.slug));
  };
  const markDirty = () => {
    if (!currentPage() && !settingsMode) return;
    localEditedSinceRemote = true;
    queueLiveDraft();
    if (dirty) { updatePageHead(); return; }
    dirty = true; updatePageHead();
  };
  const currentRoot = () => { const page = currentPage(); if (!page || page.is_home) return null; return page.parent_slug || page.slug; };
  const uniqueSlug = base => { let slug = base, n = 2; while (pages.some(p => p.slug === slug)) slug = base + '-' + n++; return slug; };

  const confirmLeave = () => {
    if (docMode) {
      syncDocEdits();
      const page = currentPage();
      if (page) page.blocks = clone(activeBlocks);
      return true;
    }
    if (!dirty && !editingNew) return true;
    if (!dirty && editingNew) { pages = pages.filter(p => p !== currentPage()); editingNew = false; return true; }
    if (!confirm(editingNew ? 'Discard this new page?' : 'Discard unsaved changes to this page?')) return false;
    if (editingNew) { pages = pages.filter(p => p !== currentPage()); editingNew = false; }
    dirty = false; return true;
  };
  const navigateTo = slug => {
    if (slug === activeSlug) { settingsMode = false; selectBlock(-1); return; }
    const target = pages.find(p => p.slug === slug); if (!target) { status('That page is not in the Site Builder yet.', true); return; }
    if (!confirmLeave()) return;
    settingsMode = false; openPage(target);
  };
  const openPage = (page, isNew = false) => {
    if (!page) return;
    activeSlug = page.slug; editingNew = isNew; settingsMode = false; selectedBlock = -1; dirty = false; previewScroll = 0;
    activeBlocks = JSON.parse(JSON.stringify(page.blocks || []));
    renderTree(); updatePageHead(); renderPreview(); renderInspector();
    if (docMode) renderDocumentEditor();
    trackPresence();
  };
  const editSettings = () => {
    if (!settings) settings = defaultSettings();
    settingsMode = true; selectedBlock = -1; updateSelection(); renderInspector(); updatePageHead();
    trackPresence();
  };
  const startDraft = (parent, isSection) => {
    if (!confirmLeave()) return;
    const slug = uniqueSlug(isSection ? 'new-section' : 'new-page');
    const page = {
      slug, _draftSlug: slug, parent_slug: parent || null, page_order: pages.filter(p => (p.parent_slug || null) === (parent || null) && !p.is_home).length,
      title: isSection ? 'New section' : 'New page', nav_label: isSection ? 'New section' : 'New page', summary: '', category: parent || '', icon: '', accent: 'navy', panel_color: '',
      home_links: [], content_type: isSection ? 'landing' : 'standard', blocks: [], is_home: false, show_in_nav: !!isSection, show_home_card: !!isSection, published: false
    };
    pages.push(page); openPage(page, true);
    setTimeout(() => $('pTitle')?.select(), 0);
  };

  const refreshData = async (announce = true) => {
    const [p, s] = await Promise.all([
      sb.from('aa_site_pages').select('*').order('page_order').order('title'),
      sb.from('aa_site_settings').select('*').eq('singleton', true).maybeSingle()
    ]);
    if (p.error) throw p.error; if (s.error) throw s.error;
    pages = p.data || []; settings = s.data || defaultSettings();
    renderTree();
    if (!pages.length) {
      activeSlug = null; activeBlocks = []; updatePageHead(); renderPreview(); renderInspector();
      status('No pages are in the Site Builder yet. Apply the site-builder migration, then reload.', true); return;
    }
    const target = (activeSlug && pages.find(x => x.slug === activeSlug)) || pages.find(x => x.is_home) || pages[0];
    openPage(target);
    if (announce) status('Loaded ' + pages.length + ' pages. Changes stay private until published.');
  };

  const bgStyle = value => /^#[0-9a-f]{6}$/i.test(value || '') ? value : '';
  const homeCardHtml = (page, index) => {
    const accent = String(page.accent || 'navy').replace(/[^a-z0-9_-]/gi, '') || 'navy';
    const panel = bgStyle(page.panel_color);
    const style = panel ? ` style="background-color:${panel}"` : '';
    const links = (page.home_links || []).slice(0, 3).map(item => {
      const url = safeUrl(item.url) || ('#/' + page.slug);
      return `<li><a href="${esc(url)}"><span>${esc(item.label || item.title || 'Open page')}</span><b>›</b></a></li>`;
    }).join('');
    return `<article class="resource-card ${accent} sb-home-card" data-sb-card="${esc(page.slug)}" data-card-index="${index}"${style}>
      <span class="sb-card-handle" draggable="true" title="Drag card to reorder" aria-hidden="true">⠿</span>
      <a class="card-banner-link" href="#/${esc(page.slug)}" aria-label="${esc(page.title)}"><div class="card-banner"><span class="card-icon">${esc(page.icon || '•')}</span><h3>${esc(page.title)}</h3></div></a>
      <div class="card-content"${style}><p>${esc(page.summary || '')}</p><ul class="quick-links">${links}</ul></div>
    </article>`;
  };
  const hydrateHomeCards = doc => {
    const host = doc.querySelector('.sb-home-content') || doc.querySelector('.route-home-content'); if (!host) return;
    let grid = host.querySelector('.portal-resource-grid') || host.querySelector('.resource-grid');
    if (!grid) { grid = doc.createElement('div'); grid.className = 'resource-grid portal-resource-grid'; host.append(grid); }
    grid.replaceChildren();
    const cards = homeCardPages();
    if (!cards.length) { grid.innerHTML = '<div class="sb-empty-home">No pages are marked “Show as a home page card.” Open a page’s settings to add it.</div>'; return; }
    grid.innerHTML = cards.map(homeCardHtml).join('');
  };

  const previewCss = `
    body.sb-preview{min-width:0}.sb-preview .route-home-content{display:block!important}
    .sb-preview .sb-preview-block{position:relative;outline:1px dashed transparent;outline-offset:4px;transition:outline-color .15s}
    .sb-preview .sb-preview-block:hover{outline-color:rgba(0,126,175,.55)}
    .sb-preview .sb-preview-block.is-selected{outline:2px solid #007eaf;outline-offset:5px}
    .sb-preview .sb-preview-block.is-dragging{opacity:.45}
    .sb-preview .sb-preview-block.is-drop-target{outline:2px dashed #c6b784;outline-offset:7px}
    .sb-preview .sb-block-tools{position:absolute;z-index:40;top:-12px;left:8px;display:flex;align-items:center;gap:5px;padding:3px 7px;background:#0a2240;color:#fff;border-radius:4px;box-shadow:0 2px 8px rgba(10,34,64,.22);opacity:0;transition:opacity .15s;font:11px/1.2 Arial,sans-serif}
    .sb-preview .sb-preview-block:hover>.sb-block-tools,.sb-preview .sb-preview-block.is-selected>.sb-block-tools{opacity:1}
    .sb-preview .sb-drag-handle{cursor:grab;font-size:14px;letter-spacing:1px;user-select:none}
    .sb-preview .sb-block-label{white-space:nowrap;font-weight:700;letter-spacing:.2px}
    .sb-preview .sb-block-delete{width:19px;height:19px;margin-left:2px;padding:0;border:0;border-radius:3px;background:rgba(255,255,255,.14);color:#fff;font:700 15px/1 Arial,sans-serif;cursor:pointer}
    .sb-preview .sb-block-delete:hover{background:#b42318;color:#fff}
    .sb-preview .sb-block-delete:focus-visible{outline:2px solid #fff;outline-offset:1px}
    .sb-preview .sb-add-zone{margin:24px 0 4px;padding:12px;border:1px dashed #b9c8d0;border-radius:8px;background:#f8fbfc}
    .sb-preview .sb-add-button{display:flex;width:100%;align-items:center;justify-content:center;gap:7px;padding:12px 14px;border:1px dashed #8fb3c2;border-radius:6px;background:#fff;color:#0a2240;font:700 14px Arial,sans-serif;cursor:pointer}
    .sb-preview .sb-add-button:hover{border-color:#007eaf;background:#eef8fc}
    .sb-preview .sb-add-button span{font-size:22px;line-height:1}
    .sb-preview .sb-add-menu{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-top:10px;padding-top:10px;border-top:1px solid #d9e3e8}
    .sb-preview .sb-add-menu[hidden]{display:none}
    .sb-preview .sb-add-menu p{grid-column:1/-1;margin:0 0 2px;color:#5d6a74;font:12px/1.4 Arial,sans-serif}
    .sb-preview .sb-add-menu button{padding:8px 6px;border:1px solid #c8d3d9;border-radius:4px;background:#fff;color:#26323b;font:700 12px Arial,sans-serif;cursor:pointer}
    .sb-preview .sb-add-menu button:hover{border-color:#007eaf;background:#eef8fc;color:#0a2240}
    @media(max-width:600px){.sb-preview .sb-add-menu{grid-template-columns:repeat(2,minmax(0,1fr))}}
    .sb-preview .sb-block-content{min-height:28px;border-radius:3px;transition:background .15s}
    .sb-preview .sb-block-content[contenteditable="true"]{cursor:text}
    .sb-preview .sb-block-content[contenteditable="true"]:focus{outline:2px dashed #00a0df;outline-offset:5px;background:rgba(0,160,223,.035)}
    .sb-preview .sb-home-content .section-title[contenteditable="true"]{cursor:text;border-radius:3px}
    .sb-preview .sb-home-content .section-title[contenteditable="true"]:focus{outline:2px dashed #00a0df;outline-offset:5px}
    .sb-preview .sb-home-card{position:relative}
    .sb-preview .sb-home-card .sb-card-handle{position:absolute;z-index:30;top:7px;right:7px;display:flex;width:24px;height:24px;align-items:center;justify-content:center;background:#0a2240;color:#fff;border-radius:4px;box-shadow:0 2px 7px rgba(10,34,64,.25);cursor:grab;opacity:0;transition:opacity .15s;font:14px/1 Arial,sans-serif;user-select:none}
    .sb-preview .sb-home-card:hover .sb-card-handle{opacity:1}
    .sb-preview .sb-home-card.is-card-dragging{opacity:.45}
    .sb-preview .sb-home-card.is-card-drop{outline:2px dashed #c6b784;outline-offset:3px}
    .sb-preview .sb-empty-home{grid-column:1/-1;padding:24px;border:1px dashed #b9c8d0;border-radius:8px;background:#f8fbfc;color:#5d6a74;text-align:center;font-size:14px}
    .sb-preview .sb-added-heading{margin:0 0 10px;color:#0a2240;font-family:"Rift Bold Italic","Rift",Arial,sans-serif;font-size:34px;font-style:italic;line-height:1.1}
    .sb-preview .sb-block-placeholder{padding:18px;border:1px dashed #b9c8d0;border-radius:6px;background:#f8fbfc;color:#5d6a74;font-size:13px}
    .sb-preview .sb-empty-section{padding:30px;border:1px dashed #b9c8d0;border-radius:8px;background:#f8fbfc;color:#5d6a74;text-align:center;font-size:14px}
    .sb-preview .cms-summary{color:#5d6a74;font-size:16px;line-height:1.6}
  `;
  const buildPreviewDocument = (page, blocks) => {
    const s = siteSettings(); const theme = Object.assign(defaultSettings().theme, s.theme || {}); const scrollbar = scrollbarColorsFor(theme); const scrollbarTrack = theme.scrollbar_transparent_track === true ? 'transparent' : scrollbar.track; const previewClasses = ['sb-preview', page.is_home ? 'aa-route-home' : 'aa-route-page'];
    if (theme.compact_banner === true) previewClasses.push('aa-compact-banner');
    if (theme.hide_banner_college_name === true) previewClasses.push('aa-banner-hide-college-name');
    if (theme.hide_banner_logo === true) previewClasses.push('aa-banner-hide-logo');
    if (theme.hide_banner_title === true) previewClasses.push('aa-banner-hide-title');
    if (theme.home_cards_minimal === true) previewClasses.push('aa-home-cards-minimal');
    if (theme.home_cards_colorless === true) previewClasses.push('aa-home-cards-colorless');
    if (theme.hide_home_nav === true) previewClasses.push('aa-hide-home-nav');
    if (theme.show_page_sidebar === false) previewClasses.push('aa-hide-page-sidebar');
    if (theme.show_link_columns === false) previewClasses.push('aa-hide-link-columns');
    if (theme.show_module_cards === false) previewClasses.push('aa-hide-module-cards');
    const color = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value || '') ? value : fallback;
    const navPages = pages.filter(p => !p.parent_slug && !p.is_home && p.show_in_nav).sort(order);
    const rootSlug = page.parent_slug || page.slug;
    const nav = navPages.map(p => `<a href="#/${esc(p.slug)}" class="${p.slug === rootSlug ? 'active' : ''}">${esc(p.nav_label || p.title)}</a>`).join('') || '<a href="#/" class="active">Home</a>';
    const logoUrl = cleanUrl(s.logo_url);
    const brand = logoUrl ? `<img class="yccc-logo" src="${esc(logoUrl)}" alt="${esc(s.organization_name || 'York County Community College')}">` : `<span class="text-logo" style="display:block"><strong>York County</strong><span>Community College</span></span>`;
    const heroImg = cleanUrl(s.hero_image_url);
    const heroStyle = heroImg ? ` style="background-image:linear-gradient(90deg,rgba(3,28,52,.78),rgba(5,39,66,.55) 52%,rgba(5,39,66,.24)),url('${esc(heroImg)}')"` : '';
    const blockMarkup = blocks.map((b, i) => {
      const raw = renderBlockHtml(b);
      const homeLegacy = page.is_home && b.type === 'legacy_html';
      const editable = ['legacy_html', 'rich_text'].includes(b.type) && !homeLegacy;
      const content = raw || `<div class="sb-block-placeholder">This section is empty. Select it and add content in the inspector.</div>`;
      return `<div class="sb-preview-block" data-sb-block="${i}" data-block-type="${esc(b.type)}">
        <div class="sb-block-tools"><span class="sb-drag-handle" draggable="true" title="Drag section">⠿</span><span class="sb-block-label">${i + 1} · ${esc(blockName(b.type))}</span><button type="button" class="sb-block-delete" data-sb-delete title="Delete section" aria-label="Delete section ${i + 1}">×</button></div>
        <div class="sb-block-content${homeLegacy ? ' sb-home-content' : ''}"${editable ? ' contenteditable="true" spellcheck="true"' : ''}>${content}</div>
      </div>`;
    }).join('');
    const addMarkup = addBlockMarkup();
    let main;
    if (page.is_home) {
      const homeContent = blockMarkup || `<div class="section-title"><div><p class="eyebrow">Faculty Portal</p><h2>What can we help you find?</h2></div><p>Start with one of the areas requested for the Academic Affairs site. Each tile opens a detailed collection of resources.</p></div><div class="resource-grid portal-resource-grid"></div>`;
      main = `<main id="main-content"><section class="tile-section route-home-content route-home-current">${homeContent}${addMarkup}</section></main>`;
    } else {
      const root = pages.find(p => p.slug === rootSlug);
      const children = pages.filter(p => p.parent_slug === rootSlug).sort(order);
      const sidebar = root ? `<div class="sidebar-title"><a class="sidebar-home" href="#/">Academic Affairs</a></div><nav class="sidebar-route-links" aria-label="Page sections"><a href="#/${esc(root.slug)}" class="${page.slug === root.slug ? 'active' : ''}">${esc(root.nav_label || root.title)}</a>${children.map(p => `<a href="#/${esc(p.slug)}" class="${page.slug === p.slug ? 'active' : ''}">${esc(p.nav_label || p.title)}</a>`).join('')}</nav>` : `<div class="sidebar-title"><a class="sidebar-home" href="#/">Academic Affairs</a></div>`;
      const hasHeading = /<h[1-3][\s>]/i.test(blockMarkup);
      const summary = page.summary && !/class="cms-summary"/.test(blockMarkup) ? `<p class="cms-summary">${esc(page.summary)}</p>` : '';
      const heading = hasHeading ? '' : `<h1 class="sb-added-heading">${esc(page.title)}</h1>`;
      main = `<main id="main-content"><div class="brightspace-shell route-shell"><aside class="content-sidebar"><div class="sidebar-sticky">${sidebar}</div></aside><div class="brightspace-main"><section class="detail-section route-content internal-page is-current" id="${esc(page.slug)}" data-page="${esc(page.parent_slug || page.slug)}">${summary}${heading}${blockMarkup || '<div class="sb-empty-section">This page is empty. Use + Add content below to start.</div>'}${addMarkup}</section></div></div></main>`;
    }
    const footerLinks = (Array.isArray(s.footer_links) && s.footer_links.length ? s.footer_links : defaultSettings().footer_links)
      .map(item => { const url = safeUrl(item.url); return url ? `<a href="${esc(url)}">${esc(item.label)}</a>` : ''; }).join('');
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><base href="${esc(adminBase.href)}">  <link rel="stylesheet" href="${esc(new URL('styles.css', adminBase).href + '?v=20261117-5')}"><title>${esc(page.title)} | ${esc(s.site_name)}</title><style>:root{--navy:${color(theme.navy, '#0a2240')};--blue:${color(theme.blue, '#00a0df')};--blueDark:${color(theme.blue, '#007eaf')};--gold:${color(theme.gold, '#c6b784')};--gray:${color(theme.gray, '#b1b1b1')};--page:${color(theme.page, '#f5f6f7')};--panel:${color(theme.panel, '#ffffff')};--scrollbar-track:${scrollbarTrack};--scrollbar-thumb:${scrollbar.thumb};--scrollbar-thumb-hover:${scrollbar.hover}}${previewCss}</style></head><body class="${previewClasses.join(' ')}">
      <header class="site-header"><div class="top-accent"></div><div class="utility-bar"><div class="container utility-inner"><div class="brand-area"><a class="home-icon-button" href="#/" aria-label="Academic Affairs home"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 10.3 12 3l9 7.3v9.3c0 .8-.7 1.4-1.5 1.4h-5v-6.2h-5V21h-5C3.7 21 3 20.4 3 19.6v-9.3Z"/></svg></a><span class="brand-divider"></span><a class="brand-link" href="#/">${brand}</a></div><div class="header-tools"><button class="icon-button search-button" type="button" aria-label="Search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg></button><button class="icon-button notification-button" type="button" aria-label="Notifications"><span class="notification-dot"></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg></button><span class="header-separator"></span><div class="account-menu"><button class="account-button" type="button"><span class="account-mark">AA</span><span class="account-label">Academic Affairs</span><span class="account-caret">⌄</span></button></div></div></div></div><nav class="main-nav" aria-label="Primary navigation"><div class="container main-nav-inner"><button class="mobile-nav-toggle" type="button" aria-expanded="false">Menu <span class="mobile-arrow"></span></button><div class="nav-links">${page.is_home ? '<a href="#/" class="active">Home</a>' : '<a href="#/">Home</a>'}${nav}</div></div></nav></header>
      ${bannerMarkup(s, normalizeBannerVariant(theme.banner_variant))}
      ${main}
      <footer><div class="container footer-inner"><div><div class="footer-name">${esc(s.footer_name)}</div><div>${esc(s.footer_label)}</div></div><div class="footer-links">${footerLinks}</div></div></footer>
    </body></html>`;
  };

  const renderPreview = () => {
    frame = $('sbPreview'); if (!frame) return;
    const page = currentPage();
    if (!page) { frame.srcdoc = '<!doctype html><html><body style="font:15px Arial;padding:24px;color:#5d6a74">Choose a page to edit.</body></html>'; return; }
    try { previewScroll = frame.contentWindow?.scrollY || 0; } catch { previewScroll = 0; }
    frame.onload = () => { try { frame.contentWindow.scrollTo(0, previewScroll); } catch {} wirePreview(); if (scrollToNewBlock) { scrollToNewBlock = false; try { frame.contentDocument?.querySelector('[data-sb-block="' + (activeBlocks.length - 1) + '"]')?.scrollIntoView({ block: 'center' }); } catch {} } };
    frame.srcdoc = buildPreviewDocument(page, activeBlocks);
  };
  const updateSelection = () => {
    let doc; try { doc = frame?.contentDocument; } catch { return; }
    if (!doc) return;
    doc.querySelectorAll('[data-sb-block]').forEach(w => w.classList.toggle('is-selected', Number(w.dataset.sbBlock) === selectedBlock));
  };
  const selectBlock = index => {
    if (index >= 0 && !activeBlocks[index]) index = -1;
    selectedBlock = index; settingsMode = false; updateSelection(); renderInspector(); updatePageHead();
  };
  const syncPreviewModeButton = () => {
    const button = $('sbPreviewLinks'); if (!button) return;
    button.textContent = previewLinks ? 'Preview mode on' : 'Preview links';
    button.classList.toggle('is-active', previewLinks);
    button.setAttribute('aria-pressed', String(previewLinks));
  };
  const togglePreviewLinks = () => {
    previewLinks = !previewLinks; syncPreviewModeButton();
    status(previewLinks ? 'Preview mode on. Links and buttons are live; click text to keep editing.' : 'Edit mode. Links and buttons select their section instead of navigating.');
  };
  const toggleFullscreen = () => {
    const on = document.body.classList.toggle('sb-fullscreen');
    const button = $('sbFullscreen');
    if (button) { button.textContent = on ? 'Exit full screen' : 'Full screen'; button.setAttribute('aria-pressed', String(on)); }
    status(on ? 'Full-screen editor. Press Escape to return.' : 'Returned to the admin console.');
  };
  const syncHomeHeading = (index, el) => {
    const block = activeBlocks[index]; if (!block) return;
    const doc = new DOMParser().parseFromString('<body>' + (block.html || '') + '</body>', 'text/html');
    const clone = el.cloneNode(true); clone.removeAttribute('contenteditable');
    clone.querySelectorAll('[contenteditable]').forEach(n => n.removeAttribute('contenteditable'));
    const old = doc.querySelector('.section-title');
    if (old) old.replaceWith(doc.importNode(clone, true)); else doc.body.prepend(doc.importNode(clone, true));
    block.html = clean(doc.body.innerHTML);
  };
  const syncInlineEdits = () => {
    if (docMode) { syncDocEdits(); return; }
    let doc; try { doc = frame?.contentDocument; } catch { return; }
    if (!doc || !currentPage()) return;
    doc.querySelectorAll('[data-sb-block]').forEach(w => {
      const index = Number(w.dataset.sbBlock), block = activeBlocks[index]; if (!block) return;
      if (currentPage().is_home && block.type === 'legacy_html') {
        const heading = w.querySelector('.sb-home-content .section-title'); if (heading) syncHomeHeading(index, heading);
      } else if (['legacy_html', 'rich_text'].includes(block.type)) {
        const content = w.querySelector('.sb-block-content'); if (content) block.html = clean(content.innerHTML);
      }
    });
  };
  const refreshPreview = () => { syncInlineEdits(); renderPreview(); };

  /* ------------------------------------------------------------------
     Site document editor (v2)
     A site-styled WYSIWYG surface: page content renders with the real
     public stylesheet inside a paper sheet, and every section is edited,
     moved, inserted, duplicated, removed or undone in place.
  ------------------------------------------------------------------ */
  let docSelected = -1;
  let docHistory = { stack: [], index: 0 };
  let docHistoryTimer = null;
  let docOutlineTimer = null;
  let docMeasureTimer = null;
  let docNoticeTimer = null;
  let docCaret = null;
  let docDragFrom = -1;
  let docDialogResolve = null;
  let docInsertAt = null;
  let docSearchTerm = '';
  let docHistorySlug = null;
  let docVersions = [];
  let docVersionPick = null;
  let docFocusLink = -1;
  let docTouchedPages = new Set();
  let docRegion = '';
  let docCardSlug = '';
  let docSideSlug = '';
  let docZoom = 'fit';
  let docTab = 'home';
  let docBasePages = '';
  let docBaseSettings = '';

  const docFrameDoc = () => { try { return $('sbDocFrame')?.contentDocument || null; } catch { return null; } };
  const docFrameWin = () => { try { return $('sbDocFrame')?.contentWindow || null; } catch { return null; } };
  const docTrim = value => String(value ?? '').replace(/\s+/g, ' ').trim();
  const docPageEl = doc => doc?.querySelector('.aa-doc-page') || doc?.querySelector('#main-content') || null;
  const docTheme = () => Object.assign(defaultSettings().theme, siteSettings().theme || {});
  const docPageBySlug = slug => pages.find(page => page.slug === slug) || null;
  const docLinkedPage = url => {
    const slug = routeFromHref(url);
    return slug ? (docPageBySlug(slug) || (slug === 'home' ? pages.find(page => page.is_home) || null : null)) : null;
  };
  const docOpenLinked = url => {
    const raw = String(url || '').trim();
    const target = docLinkedPage(raw);
    if (target) {
      if (target.slug === activeSlug) { docSelectRegion(''); docNotice('You are already editing “' + (target.title || target.slug) + '”.'); return; }
      const wasDirty = dirty;
      syncDocEdits();
      navigateTo(target.slug);
      docSetTab('page');
      docSelectRegion('');
      if (wasDirty) markDirty();
      docNotice('Now editing “' + (target.title || target.slug) + '”.');
      return;
    }
    const href = safeUrl(raw);
    if (!href) { docNotice('Add a link address first.', true); return; }
    window.open(href, '_blank', 'noopener');
    docNotice('Opened the link in a new tab.');
  };
  const docJumpButton = url => {
    const raw = String(url || '').trim();
    if (!raw) return '';
    const page = docLinkedPage(raw);
    const here = page && page.slug === activeSlug;
    const label = page ? 'Edit' : 'Open';
    const title = page ? 'Edit the page this link opens' : 'Open this link in a new tab';
    return `<button type="button" class="doc-jump" data-doc-open-link="${esc(raw)}" title="${esc(title)}" aria-label="${esc(title)}"${here ? ' disabled' : ''}>${label}</button>`;
  };
  const docWideLinkButton = url => {
    const raw = String(url || '').trim();
    if (!raw) return '';
    const page = docLinkedPage(raw);
    const here = page && page.slug === activeSlug;
    const label = page ? (here ? 'You are editing this page' : 'Edit “' + (page.title || page.slug) + '”') : 'Open the link in a new tab';
    return `<button type="button" class="doc-wide-btn" data-doc-open-link="${esc(raw)}"${here ? ' disabled' : ''}>${esc(label)}</button>`;
  };
  const docRootSlug = page => page.parent_slug || page.slug;
  const docSettingTag = (tag, key, value, className, placeholder) =>
    `<${tag}${className ? ` class="${className}"` : ''} data-doc-setting="${key}" data-ph="${esc(placeholder || 'Write something…')}" contenteditable="true" spellcheck="true">${esc(value || '')}</${tag}>`;
  const docPageTag = (tag, field, slug, value, className, placeholder) =>
    `<${tag}${className ? ` class="${className}"` : ''} data-doc-page-field="${field}" data-doc-page-slug="${esc(slug)}" data-ph="${esc(placeholder || 'Write something…')}" contenteditable="true" spellcheck="true">${esc(value || '')}</${tag}>`;
  const docPanelHead = (kicker, title) => `<div class="doc-panel-head"><p>${esc(kicker)}</p><h3>${esc(title)}</h3></div>`;

  const docNotice = (message, error = false) => {
    const el = $('sbDocNotice'); if (!el) return;
    el.textContent = message || '';
    el.classList.toggle('is-error', !!error);
    clearTimeout(docNoticeTimer);
    if (message) docNoticeTimer = setTimeout(() => { el.textContent = ''; }, error ? 9000 : 6000);
  };
  const docMeasure = () => {
    const frame = $('sbDocFrame'); if (!frame) return;
    const doc = docFrameDoc(); if (!doc) return;
    const height = Math.max(520, doc.body?.scrollHeight || 0, doc.documentElement?.scrollHeight || 0);
    frame.style.height = height + 'px';
  };
  const docMeasureSoon = () => { clearTimeout(docMeasureTimer); docMeasureTimer = setTimeout(docMeasure, 90); };
  const docApplyZoom = () => {
    const sheet = document.querySelector('#sbDocEditor .doc-sheet'), stage = $('sbDocStage');
    if (!sheet || !stage) return;
    const fit = Math.max(0.35, Math.min(1, (stage.clientWidth - 60) / 1180));
    const scale = docZoom === 'fit' ? fit : Math.max(0.35, Math.min(1.6, Number(docZoom) || 1));
    sheet.style.zoom = String(Math.round(scale * 1000) / 1000);
    const label = $('sbDocZoomLabel');
    if (label) label.textContent = Math.round(scale * 100) + '%';
    const frameDoc = docFrameDoc();
    if (frameDoc && frameDoc.documentElement) {
      frameDoc.documentElement.style.setProperty('--doc-ui-scale', String(Math.round((1 / scale) * 100) / 100));
      frameDoc.documentElement.style.setProperty('--doc-mini-scale', String(Math.min(1.25, Math.round((1 / scale) * 100) / 100)));
    }
  };
  const docScheduleOutline = () => { clearTimeout(docOutlineTimer); docOutlineTimer = setTimeout(docRenderOutline, 400); };

  const docFrameCss = `
html,body{background:#fff}
html{overflow:hidden!important;scrollbar-width:none}
html::-webkit-scrollbar,body::-webkit-scrollbar{width:0!important;height:0!important;display:none}
body.aa-doc-frame{margin:0!important;padding:0!important;color:#26323b}
body.aa-doc-frame a{pointer-events:auto}
.aa-doc-page{padding:0!important}
.aa-doc-frame .content-sidebar{position:sticky;top:0;height:auto;max-height:none;overflow:visible}
.aa-doc-frame main{position:relative}
.aa-doc-region{position:relative}
.aa-doc-region:hover{outline:2px solid rgba(0,160,223,.3);outline-offset:-2px}
.aa-doc-region.is-selected-region{outline:2px solid #00a0df;outline-offset:-2px}
.aa-doc-card{position:relative}
.aa-doc-card:hover{outline:2px dashed rgba(0,160,223,.55);outline-offset:3px}
.aa-doc-card.is-selected-card{outline:2px solid #00a0df;outline-offset:3px}
.aa-doc-nav-link,.sidebar-route-link,.aa-doc-footer-link{position:relative}
.aa-doc-card-tools,.aa-doc-region-tools,.aa-doc-region-add{zoom:var(--doc-ui-scale,1)}
.aa-doc-mini-tools{position:absolute;z-index:30;bottom:2px;left:50%;display:flex;gap:1px;padding:1px;border-radius:4px;background:#0a2240;box-shadow:0 2px 6px rgba(10,34,64,.3);opacity:0;pointer-events:none;transform:translateX(-50%);transition:opacity .12s;zoom:var(--doc-mini-scale,1)}
.aa-doc-frame .sidebar-route-link .aa-doc-mini-tools,.aa-doc-frame .aa-doc-footer-link .aa-doc-mini-tools{top:50%;bottom:auto;left:auto;right:5px;transform:translateY(-50%)}
.aa-doc-frame .main-nav .aa-doc-mini-tools{top:auto;bottom:-2px}
.aa-doc-frame .main-nav .aa-doc-mini,.aa-doc-frame .aa-doc-footer-link .aa-doc-mini{width:12px;height:12px;font-size:8px}
.aa-doc-nav-link:hover .aa-doc-mini-tools,.sidebar-route-link:hover .aa-doc-mini-tools,.aa-doc-footer-link:hover .aa-doc-mini-tools{opacity:1;pointer-events:auto}
.aa-doc-mini{display:inline-flex;align-items:center;justify-content:center;width:15px;height:15px;border-radius:3px;color:#dbe7ef;font:700 10px/1 Arial;cursor:pointer}
.aa-doc-mini:hover{background:rgba(255,255,255,.24);color:#fff}
.aa-doc-mini.del:hover{background:#b42318}
.aa-doc-card-tools{position:absolute;z-index:35;top:6px;right:6px;display:flex;gap:1px;padding:1px;border-radius:4px;background:#0a2240;box-shadow:0 2px 6px rgba(10,34,64,.3);opacity:0;pointer-events:none;transition:opacity .12s}
.aa-doc-card:hover .aa-doc-card-tools,.aa-doc-card.is-selected-card .aa-doc-card-tools{opacity:1;pointer-events:auto}
.aa-doc-region-tools{position:absolute;z-index:40;top:10px;right:10px;display:flex;gap:4px;opacity:0;transition:opacity .12s}
.aa-doc-region:hover .aa-doc-region-tools,.aa-doc-region.is-selected-region .aa-doc-region-tools{opacity:1}
.aa-doc-region-tools button{padding:5px 8px;border:0;border-radius:4px;background:rgba(10,34,64,.9);color:#fff;font:700 10px Arial;cursor:pointer}
.aa-doc-region-tools button:hover{background:#0a2240}
.aa-doc-region-add{margin:6px 0 2px;padding:4px 9px;border:1px dashed #9fb8c6;border-radius:4px;background:rgba(255,255,255,.92);color:#0a2240;font:700 10px Arial;cursor:pointer}
.aa-doc-region-add:hover{border-color:#00a0df;background:#eef8fc}
.aa-doc-frame .sidebar-sticky{overflow:visible}
.aa-doc-banner-off{display:flex;align-items:center;justify-content:center;gap:10px;padding:10px;border-bottom:1px dashed #c8d6de;background:#f7fbfd;color:#7b8892;font:12px Arial}
.aa-doc-banner-off button{padding:4px 9px;border:1px solid #0a2240;border-radius:4px;background:#0a2240;color:#fff;font:700 11px Arial;cursor:pointer}
.aa-doc-page-title{margin:0 0 18px;color:var(--navy,#0a2240);font-family:"Rift Bold Italic","Rift",Arial,sans-serif;font-style:italic;font-size:34px;line-height:1.15}
.aa-doc-footer-links .aa-doc-footer-link{display:inline-flex;align-items:center}
.aa-doc-nav-text,.aa-doc-side-text,.aa-doc-card-title,.aa-doc-card-summary{display:inline}
.aa-doc-meta{margin:0 0 20px;padding-bottom:16px;border-bottom:1px solid #e2e7ea}
.aa-doc-title{margin:0;color:var(--navy,#0a2240);font-family:"Rift Bold Italic","Rift",Arial,sans-serif;font-size:38px;font-style:italic;font-weight:700;line-height:1.08;letter-spacing:-.2px}
.aa-doc-summary{max-width:760px;margin:10px 0 0;color:#5d6a74;font-size:16px;line-height:1.6}
[data-ph]:empty:before{content:attr(data-ph);color:#a3aeb6;font-style:italic}
.aa-doc-block{position:relative;margin:2px -12px;padding:5px 12px;border:1px solid transparent;border-radius:7px;transition:background .12s,border-color .12s}
.aa-doc-block:hover{background:rgba(0,160,223,.045);border-color:rgba(0,160,223,.26)}
.aa-doc-block.is-selected{background:rgba(0,160,223,.05);border-color:#00a0df}
.aa-doc-block.is-editing{box-shadow:0 0 0 3px rgba(0,160,223,.15)}
.aa-doc-block.is-dragging{opacity:.35}
.aa-doc-block.is-over{box-shadow:0 -3px 0 #c6b784}
.aa-doc-tools{position:absolute;top:-14px;right:8px;z-index:20;display:flex;align-items:center;gap:1px;padding:2px 3px;border-radius:5px;border-bottom:2px solid #c6b784;background:#0a2240;color:#fff;box-shadow:0 3px 10px rgba(10,34,64,.25);opacity:0;pointer-events:none;transition:opacity .12s;font:10px/1 Arial,sans-serif}
.aa-doc-block:hover>.aa-doc-tools,.aa-doc-block.is-selected>.aa-doc-tools,.aa-doc-tools:focus-within{opacity:1;pointer-events:auto}
.aa-doc-tools .aa-doc-type{padding:0 5px 0 2px;color:#e6d9ac;font-size:9px;font-weight:800;letter-spacing:.4px;text-transform:uppercase;white-space:nowrap}
.aa-doc-grip{padding:0 4px;color:#9fc6db;font-size:12px;letter-spacing:1px;cursor:grab}
.aa-doc-tools button{width:20px;height:20px;padding:0;border:0;border-radius:3px;background:transparent;color:#dbe7ef;font:700 12px/1 Arial,sans-serif;cursor:pointer}
.aa-doc-tools button:hover{background:rgba(255,255,255,.18);color:#fff}
.aa-doc-tools button.del:hover{background:#b42318}
.aa-doc-tools button:disabled{opacity:.3;cursor:default}
.aa-doc-tools button.wide{width:auto;padding:0 6px;font-size:9px;letter-spacing:.3px;text-transform:uppercase}
[contenteditable]{outline:none}
h1[contenteditable]:focus,h2[contenteditable]:focus,h3[contenteditable]:focus,figcaption[contenteditable]:focus,summary[contenteditable]:focus,span[contenteditable]:focus,a[contenteditable]:focus{background:rgba(0,160,223,.06);box-shadow:0 0 0 2px rgba(0,160,223,.16);border-radius:3px}
.aa-doc-html[contenteditable]:focus{box-shadow:0 0 0 2px rgba(0,160,223,.16);border-radius:4px}
.aa-doc-addzone{display:flex;flex-direction:column;align-items:center;gap:5px;margin:26px 0 4px;padding:14px;border:1px dashed #b9cbd6;border-radius:8px;background:#f7fbfd;text-align:center}
.aa-doc-addzone button{padding:9px 16px;border:1px solid #0a2240;border-radius:6px;background:#fff;color:#0a2240;font:800 13px Arial,sans-serif;cursor:pointer}
.aa-doc-addzone button:hover{background:#0a2240;color:#fff}
.aa-doc-addzone span{color:#7b8892;font-size:11px}
.aa-doc-empty{padding:13px;border:1px dashed #c8d6de;border-radius:6px;background:#f8fbfc;color:#7b8892;font-size:12px;text-align:center}
.aa-doc-inlinehint{display:block;margin-top:5px;color:#8794a0;font-size:11px;font-style:italic}
.aa-doc-embed-card{display:flex;flex-direction:column;gap:4px;padding:14px 16px;border:1px dashed #b9cbd6;border-radius:6px;background:#f7fbfd}
.aa-doc-embed-badge{align-self:flex-start;padding:2px 7px;border-radius:999px;background:#0a2240;color:#e6d9ac;font:800 9px/1.6 Arial,sans-serif;letter-spacing:.6px;text-transform:uppercase}
.aa-doc-embed-card strong{color:#0a2240;font-size:13px}
.aa-doc-embed-card code{color:#5d6a74;font-size:11px;word-break:break-all}
.aa-doc-embed-note{color:#8794a0;font-size:11px}
.aa-doc-readonly{pointer-events:none}
.aa-doc-html iframe,.aa-doc-html video{pointer-events:none}
.aa-doc-html details>summary{cursor:pointer}
.aa-doc-menu{position:fixed;z-index:60;display:grid;grid-template-columns:1fr 1fr;gap:5px;width:274px;padding:8px;border:1px solid #cfd9df;border-radius:8px;background:#fff;box-shadow:0 14px 34px rgba(10,34,64,.24);font:12px Arial,sans-serif}
.aa-doc-menu p{grid-column:1/-1;margin:0 0 2px;color:#8794a0;font:800 10px Arial,sans-serif;letter-spacing:.5px;text-transform:uppercase}
.aa-doc-menu button{padding:8px;border:1px solid #e3e9ec;border-radius:5px;background:#fbfcfd;color:#26323b;font:700 12px Arial,sans-serif;text-align:left;cursor:pointer}
.aa-doc-menu button:hover{border-color:#00a0df;background:#eef8fc;color:#0a2240}
.aa-doc-empty-page{padding:40px 20px;border:1px dashed #c8d6de;border-radius:8px;background:#f8fbfc;text-align:center;color:#5d6a74}
.aa-doc-empty-page strong{display:block;margin-bottom:4px;color:#0a2240;font-size:16px}
@media(max-width:640px){.aa-doc-title{font-size:28px}}
`;

  const docPh = { title: 'Page title', summary: 'Add a short description — it appears above the page and on cards', eyebrow: 'Optional small label', text: 'Write something…', title2: '' };
  const docPlaceholder = (field, fallback) => docPh[field] || fallback || 'Write something…';
  const docPropTag = (tag, field, value, className, placeholder, extra = '') =>
    `<${tag}${className ? ` class="${className}"` : ''} data-doc-prop="${field}" data-ph="${esc(placeholder || docPlaceholder(field))}" contenteditable="true" spellcheck="true"${extra}>${esc(value || '')}</${tag}>`;
  const docItemTag = (tag, index, field, value, className, placeholder, extra = '') =>
    `<${tag}${className ? ` class="${className}"` : ''} data-doc-item="${index}" data-doc-item-field="${field}" data-ph="${esc(placeholder)}" contenteditable="true" spellcheck="true"${extra}>${esc(value || '')}</${tag}>`;

  const docBlockSnippet = block => {
    if (!block) return '';
    if (['rich_text', 'legacy_html'].includes(block.type)) {
      const parsed = new DOMParser().parseFromString('<body>' + (block.html || '') + '</body>', 'text/html');
      return docTrim(parsed.body.textContent);
    }
    if (block.type === 'heading') return docTrim([block.eyebrow, block.text].filter(Boolean).join(' · '));
    if (block.type === 'callout') return docTrim(block.title || block.text);
    if (block.type === 'image') return docTrim(block.alt || block.caption || block.url);
    if (block.type === 'embed') return docTrim(block.title || block.url);
    if (Array.isArray(block.items)) {
      const first = block.items[0] ? (block.items[0].title || block.items[0].question) : '';
      return docTrim(first) + (block.items.length > 1 ? ' +' + (block.items.length - 1) : '');
    }
    return '';
  };

  const docTools = (block, index, page) => {
    const total = activeBlocks.length;

    return `<div class="aa-doc-tools" contenteditable="false"><span class="aa-doc-grip" draggable="true" title="Drag to reorder this section">⠿</span><span class="aa-doc-type">${index + 1} · ${esc(blockName(block.type))}</span><button type="button" data-doc-act="insert" title="Insert a section after this one" aria-label="Insert a section after this one">+</button><button type="button" data-doc-act="up" title="Move up (Alt+↑)" aria-label="Move section up"${index === 0 ? ' disabled' : ''}>↑</button><button type="button" data-doc-act="down" title="Move down (Alt+↓)" aria-label="Move section down"${index === total - 1 ? ' disabled' : ''}>↓</button><button type="button" data-doc-act="dup" title="Duplicate section" aria-label="Duplicate section">⧉</button><button type="button" class="del" data-doc-act="del" title="Remove section" aria-label="Remove section">×</button></div>`;
  };

  const docBlockBody = (block, index, page) => {
    if (block.type === 'rich_text') return `<div class="aa-doc-html" data-doc-html contenteditable="true" spellcheck="true">${block.html || '<p><br></p>'}</div>`;
    if (block.type === 'legacy_html') {
      if (page.is_home) return `<div class="aa-doc-readonly">${renderBlockHtml(block)}</div><p class="aa-doc-inlinehint">Home page layout · the cards come from pages with “Show as a home page card”.</p>`;
      return `<div class="aa-doc-html" data-doc-html contenteditable="true" spellcheck="true">${block.html || '<p><br></p>'}</div>`;
    }
    if (block.type === 'heading') {
      const level = Number(block.level) === 3 ? 3 : 2;
      return docPropTag('p', 'eyebrow', block.eyebrow, 'eyebrow', 'Optional small label') + docPropTag('h' + level, 'text', block.text, 'aa-doc-heading', 'Heading text');
    }
    if (block.type === 'callout') {
      const tone = ['info', 'warning', 'success'].includes(block.tone) ? block.tone : 'info';
      const link = block.link ? `<a href="${esc(safeUrl(block.link) || '#')}" ${'data-doc-prop="link_label"'} data-ph="Link label" contenteditable="true" spellcheck="true">${esc(block.link_label || 'Learn more')}</a>` : '<span class="aa-doc-inlinehint">Add a link address in the section settings.</span>';
      return `<aside class="cms-callout ${tone}">${docPropTag('h3', 'title', block.title, '', 'Callout title')}${docPropTag('p', 'text', block.text, '', 'Callout text')}${link}</aside>`;
    }
    if (block.type === 'image') {
      const src = safeUrl(block.url, true);
      const media = src ? `<img src="${esc(src)}" alt="${esc(block.alt || '')}">` : '<div class="aa-doc-empty">No image yet · add an image address in the section settings.</div>';
      return `<figure class="cms-image">${media}${docPropTag('figcaption', 'caption', block.caption, '', 'Add a caption')}</figure>`;
    }
    if (block.type === 'embed') {
      return `<figure class="cms-embed"><div class="aa-doc-embed-card"><span class="aa-doc-embed-badge">Embedded content</span><strong>${esc(block.title || 'Embedded content')}</strong><code>${esc(block.url || 'No address set — add one in the section settings.')}</code><span class="aa-doc-embed-note">Embeds load on the published site, not inside this editor.</span></div>${docPropTag('figcaption', 'caption', block.caption, '', 'Add a caption')}</figure>`;
    }
    if (['links', 'cards', 'faq'].includes(block.type)) {
      const faq = block.type === 'faq', cards = block.type === 'cards';
      const items = Array.isArray(block.items) ? block.items : [];
      const rows = items.map((item, i) => {
        if (faq) return `<details class="cms-faq" open><summary ${'data-doc-item="' + i + '" data-doc-item-field="question"'} data-ph="Question" contenteditable="true" spellcheck="true">${esc(item.question || '')}</summary><div ${'data-doc-item="' + i + '" data-doc-item-field="answer"'} data-ph="Add an answer" contenteditable="true" spellcheck="true">${esc(item.answer || '')}</div></details>`;
        const url = safeUrl(item.url);
        const title = url
          ? docItemTag('a', i, 'title', item.title, '', 'Item title', ` href="${esc(url)}"`)
          : docItemTag('strong', i, 'title', item.title, '', 'Item title');
        const desc = docItemTag('p', i, 'description', item.description, '', 'Add a description');
        return cards ? `<article>${title}${desc}</article>` : `<li>${title}${desc}</li>`;
      }).join('');
      const body = faq ? rows : `<ul class="cms-links">${rows}</ul>`;
      return `<section class="cms-list ${cards ? 'content-card-grid' : ''}">${docPropTag('h2', 'title', block.title, '', 'Section title')}${body || '<div class="aa-doc-empty">No items yet · add items in the section settings.</div>'}</section>`;
    }
    return '';
  };

  const docInsertRibbon = () => `
    <div class="doc-group doc-group-gallery">
      <div class="doc-gallery">${[['rich_text', 'Text', '¶'], ['heading', 'Heading', 'H'], ['callout', 'Callout', '!'], ['links', 'Link list', '≡'], ['cards', 'Card grid', '▦'], ['faq', 'FAQ', '?'], ['image', 'Image', '▣'], ['embed', 'Embed', '▶']].map(([type, label, mark]) => `<button type="button" class="doc-gallery-btn" data-doc-insert="${type}"><span class="doc-gallery-mark" aria-hidden="true">${mark}</span>${esc(label)}</button>`).join('')}</div>
    </div>
    <div class="doc-group">
      <div class="doc-row">
        <button type="button" data-doc-link>Link</button>
        <button type="button" data-doc-pageaction="newchild">New page in this section</button>
        <button type="button" data-doc-pageaction="new">New top-level page</button>
      </div>
    </div>`;

  const docDesignRibbon = () => `
    <div class="doc-group doc-group-gallery">
      <div class="doc-variant-row" role="radiogroup" aria-label="Banner design">${bannerVariants.map(v => `<button type="button" class="doc-variant" data-doc-variant="${v.value}" aria-pressed="false" title="${esc(v.label)} · ${esc(v.note)}"><span class="doc-variant-thumb doc-variant-${v.value}"${bannerThumbStyle(v.value)}>${bannerThumb(v.value)}</span><small>${esc(v.label)}</small></button>`).join('')}</div>
    </div>
    <div class="doc-group">
      <div class="doc-color-row">${[['navy', 'Navy'], ['blue', 'Blue'], ['gold', 'Gold'], ['gray', 'Gray'], ['page', 'Page'], ['panel', 'Panel']].map(([key, label]) => `<label class="doc-color"><input type="color" data-doc-theme-color="${key}" aria-label="${label} color"><span>${label}</span></label>`).join('')}</div>
    </div>
    <div class="doc-group">
      <div class="doc-row doc-toggle-row">
        <button type="button" data-doc-toggle="compact_banner" aria-pressed="false">Compact banner</button>
        <button type="button" data-doc-toggle="hide_home_nav" aria-pressed="false">Home nav</button>
        <button type="button" data-doc-toggle="home_cards_minimal" aria-pressed="false">Short cards</button>
        <button type="button" data-doc-toggle="home_cards_colorless" aria-pressed="false">Plain cards</button>
        <button type="button" data-doc-toggle="show_page_sidebar" aria-pressed="false">Page sidebar</button>
        <button type="button" data-doc-toggle="scroll_sections" aria-pressed="true">Scroll all pages</button>
        <button type="button" data-doc-toggle="hide_banner" aria-pressed="false">Hide banner</button>
      </div>
    </div>
    <div class="doc-group">
      <div class="doc-row"><button type="button" data-doc-site-settings>Site settings</button></div>
    </div>`;

  const docPageRibbon = () => `
    <div class="doc-group doc-group-fields">
      <div class="doc-field-inline"><label for="sbDocPageTitle">Page title</label><input id="sbDocPageTitle" data-doc-pageinput="title" autocomplete="off"></div>
      <div class="doc-field-inline wide"><label for="sbDocPageSummary">Short description</label><input id="sbDocPageSummary" data-doc-pageinput="summary" autocomplete="off"></div>
      <div class="doc-field-inline"><label for="sbDocPageNav">Navigation label</label><input id="sbDocPageNav" data-doc-pageinput="nav_label" autocomplete="off"></div>
    </div>
    <div class="doc-group">
      <div class="doc-row doc-toggle-row">
        <button type="button" data-doc-pagetoggle="show_in_nav" aria-pressed="false">Top navigation</button>
        <button type="button" data-doc-pagetoggle="show_home_card" aria-pressed="false">Home page card</button>
        <button type="button" data-doc-pagetoggle="published" aria-pressed="false">Published</button>
        <button type="button" data-doc-toggle="show_page_sidebar" aria-pressed="true">Page sidebar</button>
        <button type="button" data-doc-toggle="hide_banner" aria-pressed="false">Hide banner</button>
      </div>
    </div>
    <div class="doc-group">
      <div class="doc-row">
        <button type="button" data-doc-pageaction="up" title="Move this page earlier">↑</button>
        <button type="button" data-doc-pageaction="down" title="Move this page later">↓</button>
        <button type="button" data-doc-pageaction="new">+ New page</button>
        <button type="button" data-doc-site-settings>Site settings</button>
        <button type="button" data-doc-pageaction="delete">Delete page</button>
      </div>
    </div>`;

  const docHeaderMarkup = page => {
    const s = siteSettings();
    const logoUrl = safeUrl(s.logo_url);
    const brand = logoUrl ? `<img class="yccc-logo" src="${esc(logoUrl)}" alt="${esc(s.organization_name || 'York County Community College')}">` : '<span class="text-logo"><strong>York County</strong><span>Community College</span></span>';
    const roots = pages.filter(p => !p.parent_slug && !p.is_home && p.show_in_nav).sort(order);
    const navLink = p => `<a class="aa-doc-nav-link${p.slug === activeSlug ? ' is-current' : ''}" href="${esc(pageRoute(p))}" data-doc-nav="${esc(p.slug)}">${docPageTag('span', 'nav_label', p.slug, p.nav_label || p.title, 'aa-doc-nav-text', 'Navigation label')}<span class="aa-doc-mini-tools" contenteditable="false"><span class="aa-doc-mini" data-doc-nav-move="-1" title="Move left">‹</span><span class="aa-doc-mini" data-doc-nav-move="1" title="Move right">›</span><span class="aa-doc-mini del" data-doc-nav-hide title="Remove from the top navigation">×</span></span></a>`;
    return `<header class="site-header"><div class="top-accent"></div><div class="utility-bar"><div class="container utility-inner"><div class="brand-area"><a class="home-icon-button" href="#/" aria-label="Academic Affairs home"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 10.3 12 3l9 7.3v9.3c0 .8-.7 1.4-1.5 1.4h-5v-6.2h-5V21h-5C3.7 21 3 20.4 3 19.6v-9.3Z"/></svg></a><span class="brand-divider"></span><span class="brand-link aa-doc-brand">${brand}</span></div><div class="header-tools"><span class="icon-button search-button" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg></span><span class="icon-button notification-button" aria-hidden="true"><span class="notification-dot"></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg></span><span class="header-separator"></span><div class="account-menu"><span class="account-button"><span class="account-mark">AA</span><span class="account-label">Academic Affairs</span></span></div></div></div></div><nav class="main-nav aa-doc-region" data-doc-region="nav" aria-label="Primary navigation"><div class="container main-nav-inner"><div class="nav-links"><a class="aa-doc-nav-link" href="#/" data-doc-nav="home">Home</a>${roots.map(navLink).join('')}</div></div></nav></header>`;
  };

  const docBannerMarkup = () => {
    const s = siteSettings();
    const theme = docTheme();
    const variant = normalizeBannerVariant(theme.banner_variant);
    const tools = '<div class="aa-doc-region-tools" contenteditable="false"><button type="button" data-doc-banner-design>Banner style</button><button type="button" data-doc-banner-hide>Remove banner</button></div>';
    if (theme.hide_banner === true) return '<div class="aa-doc-banner-off"><span>Banner removed from every page.</span><button type="button" data-doc-banner-show>Put the banner back</button></div>';
    const eyebrow = docSettingTag('p', 'hero_eyebrow', s.hero_eyebrow || 'York County Community College', 'eyebrow', 'Small label above the title');
    const title = docSettingTag('h1', 'hero_title', s.hero_title || 'Academic Affairs', '', 'Banner title');
    const description = docSettingTag('p', 'hero_description', s.hero_description, '', 'Banner description');
    const heroImg = safeUrl(s.hero_image_url);
    const heroStyle = heroImg ? ` style="background-image:linear-gradient(90deg,rgba(3,28,52,.78),rgba(5,39,66,.55) 52%,rgba(5,39,66,.24)),url('${esc(heroImg)}')"` : '';
    if (variant === 'branded') return `<section class="hero hero-brand is-branded aa-doc-region"${heroStyle} data-doc-region="banner" data-banner-variant="branded">${tools}<div class="hero-content"><div class="hero-brand-badge" aria-hidden="true"><img src="https://www.yccc.edu/app/themes/yccc/dist/img/logo_emblem.png" alt="" width="144" height="144"></div>${eyebrow}${title}${description}</div></section>`;
    if (variant === 'campus') return `<section class="hero hero-brand is-campus aa-doc-region"${heroStyle} data-doc-region="banner" data-banner-variant="campus">${tools}<div class="hero-content">${eyebrow}${title}${description}</div></section>`;
    if (variant === 'plain') return `<section class="hero hero-brand is-plain aa-doc-region" data-doc-region="banner" data-banner-variant="plain">${tools}<div class="hero-content"><img class="hero-plain-logo" src="${esc(bannerPlainLogo)}" alt="York County Community College"><div class="hero-plain-copy">${eyebrow}${title}${description}</div></div></section>`;
    const assets = bannerAssetSet(variant);
    return `<section class="hero hero-brand aa-doc-region" data-doc-region="banner" data-banner-variant="${variant}">${tools}<h1 class="sr-only">${esc(s.hero_title || 'Academic Affairs')}</h1><picture class="hero-brand-picture"><source media="(max-width: 900px)" srcset="${esc(assets.mobile)}" type="image/svg+xml"><img class="hero-brand-image" src="${esc(assets.desktop)}" alt="${esc(s.hero_description || '')}" loading="eager" decoding="async"></picture></section>`;
  };

  const docSidebarMarkup = page => {
    const rootSlug = docRootSlug(page);
    const root = docPageBySlug(rootSlug);
    const children = pages.filter(p => p.parent_slug === rootSlug).sort(order);
    const rows = [...(root ? [root] : []), ...children];
    const link = p => `<a class="sidebar-route-link${p.slug === page.slug ? ' active' : ''}" href="${esc(pageRoute(p))}" data-doc-side="${esc(p.slug)}">${docPageTag('span', 'nav_label', p.slug, p.nav_label || p.title, 'aa-doc-side-text', 'Sidebar label')}<span class="aa-doc-mini-tools" contenteditable="false"><span class="aa-doc-mini" data-doc-side-move="-1" title="Move up">↑</span><span class="aa-doc-mini" data-doc-side-move="1" title="Move down">↓</span><span class="aa-doc-mini del" data-doc-side-hide title="Remove this page from the published site">×</span></span></a>`;
    return `<aside class="content-sidebar aa-doc-region" data-doc-region="sidebar" aria-label="Academic Affairs page navigation"><div class="sidebar-sticky"><div class="sidebar-title"><a class="sidebar-home" href="#/">Academic Affairs</a></div><nav class="sidebar-route-links" aria-label="Page sections">${rows.map(link).join('') || '<span class="aa-doc-region-note">No pages in this section yet.</span>'}</nav><button type="button" class="aa-doc-region-add" data-doc-side-add>+ Add a page here</button></div></aside>`;
  };

  const docFooterMarkup = () => {
    const s = siteSettings();
    const links = (Array.isArray(s.footer_links) ? s.footer_links : []).map((item, i) => `<a class="aa-doc-footer-link" href="${esc(safeUrl(item.url) || '#')}"><span data-doc-footer-label="${i}" contenteditable="true" spellcheck="true">${esc(item.label || '')}</span><span class="aa-doc-mini-tools" contenteditable="false"><span class="aa-doc-mini del" data-doc-footer-remove="${i}" title="Remove this footer link">×</span></span></a>`).join('');
    return `<footer class="aa-doc-region" data-doc-region="footer"><div class="container footer-inner"><div><div class="footer-name" data-doc-setting="footer_name" contenteditable="true" spellcheck="true">${esc(s.footer_name || '')}</div><div data-doc-setting="footer_label" contenteditable="true" spellcheck="true">${esc(s.footer_label || '')}</div></div><div class="footer-links aa-doc-footer-links">${links}</div><button type="button" class="aa-doc-region-add" data-doc-footer-add>+ Add footer link</button></div></footer>`;
  };

  const docHomeCard = page => {
    const accent = String(page.accent || 'navy').replace(/[^a-z0-9_-]/gi, '') || 'navy';
    const style = /^#[0-9a-f]{6}$/i.test(page.panel_color || '') ? ` style="background-color:${page.panel_color}"` : '';
    const links = (page.home_links || []).slice(0, 3).map(item => `<li><a href="${esc(safeUrl(item.url) || '#/' + page.slug)}"><span>${esc(item.label || item.title || 'Open page')}</span><b>›</b></a></li>`).join('');
    return `<article class="resource-card ${accent} aa-doc-card" data-doc-card="${esc(page.slug)}"${style}><span class="aa-doc-card-tools" contenteditable="false"><span class="aa-doc-mini" data-doc-card-move="-1" title="Move this card left">‹</span><span class="aa-doc-mini" data-doc-card-move="1" title="Move this card right">›</span><span class="aa-doc-mini del" data-doc-card-hide title="Remove this card from the home page">×</span></span><a class="card-banner-link" href="#/${esc(page.slug)}" aria-label="${esc(page.title || page.slug)}"><div class="card-banner"><span class="card-icon">${esc(page.icon || '•')}</span><h3>${docPageTag('span', 'title', page.slug, page.title || page.slug, 'aa-doc-card-title', 'Card title')}</h3></div></a><div class="card-content"${style}><p>${docPageTag('span', 'summary', page.slug, page.summary || '', 'aa-doc-card-summary', 'Add a short description')}</p><ul class="quick-links">${links}</ul></div></article>`;
  };
  const docHydrateHome = doc => {
    const grid = doc.querySelector('.aa-doc-home .portal-resource-grid') || doc.querySelector('.portal-resource-grid');
    if (!grid) return;
    grid.innerHTML = homeCardPages().map(docHomeCard).join('') || '<div class="aa-doc-empty">No pages are home page cards yet. Use Page ▸ Home page card to add one.</div>';
  };
  const docWireHomeHeading = doc => {
    doc.querySelectorAll('.aa-doc-home .section-title').forEach(el => {
      el.setAttribute('contenteditable', 'true');
      el.setAttribute('spellcheck', 'true');
      el.dataset.docHomeHeading = '';
    });
  };

  const docPageHtml = (page, blocks) => {
    const s = siteSettings();
    const theme = Object.assign(defaultSettings().theme, s.theme || {});
    const color = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value || '') ? value : fallback;
    const stylesHref = esc(new URL('styles.css', adminBase).href + '?v=20261117-5');
    const meta = `<div class="aa-doc-meta"><h1 class="aa-doc-title" data-doc-meta="title" data-ph="Page title" contenteditable="true" spellcheck="true">${esc(page.title || '')}</h1>${`<p class="aa-doc-summary" data-doc-meta="summary" data-ph="Add a short description — it appears above the page and on cards" contenteditable="true" spellcheck="true">${esc(page.summary || '')}</p>`}</div>`;
    const body = blocks.map((block, index) => `<div class="aa-doc-block${page.is_home && block.type === 'legacy_html' ? ' aa-doc-home' : ''}" data-doc-block="${index}" data-doc-type="${esc(block.type)}">${docTools(block, index, page)}${docBlockBody(block, index, page)}</div>`).join('');
    const addZone = '<div class="aa-doc-addzone" contenteditable="false"><button type="button" data-doc-act="add-end">+ Add a section</button><span>Text, heading, callout, links, cards, FAQ, image, or embed</span></div>';
    const empty = !blocks.length ? '<div class="aa-doc-empty-page"><strong>This page is empty.</strong>Add the first section below, or paste text into a text section.</div>' : '';
    const themeVars = `:root{--navy:${color(theme.navy, '#0a2240')};--navy2:${color(theme.navy, '#0a2240')};--blue:${color(theme.blue, '#00a0df')};--blueDark:${color(theme.blue, '#00a0df')};--gold:${color(theme.gold, '#c6b784')};--gray:${color(theme.gray, '#b1b1b1')};--page:${color(theme.page, '#f5f6f7')};--panel:${color(theme.panel, '#ffffff')};--line:#d9dde0;--muted:#5d6a74;--ink:#26323b}`;
    const classes = ['aa-doc-frame', page.is_home ? 'aa-route-home' : 'aa-route-page'];
    if (theme.compact_banner === true) classes.push('aa-compact-banner');
    if (theme.hide_banner_college_name === true) classes.push('aa-banner-hide-college-name');
    if (theme.hide_banner_logo === true) classes.push('aa-banner-hide-logo');
    if (theme.hide_banner_title === true) classes.push('aa-banner-hide-title');
    if (theme.home_cards_minimal === true) classes.push('aa-home-cards-minimal');
    if (theme.home_cards_colorless === true) classes.push('aa-home-cards-colorless');
    if (theme.hide_home_nav === true) classes.push('aa-hide-home-nav');
    if (theme.show_page_sidebar === false) classes.push('aa-hide-page-sidebar');
    if (theme.show_link_columns === false) classes.push('aa-hide-link-columns');
    if (theme.show_module_cards === false) classes.push('aa-hide-module-cards');
    const hasHeading = /<h[1-3][\s>]/i.test(body);
    const summary = page.summary && !/cms-summary/.test(body) ? `<p class="cms-summary">${docPageTag('span', 'summary', page.slug, page.summary, '', 'Page description')}</p>` : '';
    const heading = hasHeading ? '' : `<h1 class="aa-doc-page-title">${docPageTag('span', 'title', page.slug, page.title || '', '', 'Page title')}</h1>`;
    const main = page.is_home
      ? `<main id="main-content"><section class="tile-section route-home-content route-home-current" aria-labelledby="portal-title">${body}${empty}${addZone}</section></main>`
      : `<main id="main-content"><div class="brightspace-shell route-shell route-shell-visible">${docSidebarMarkup(page)}<div class="brightspace-main"><section class="detail-section route-content internal-page is-current" id="${esc(page.slug)}" data-page="${esc(docRootSlug(page))}">${summary}${heading}${empty}${body}${addZone}</section></div></div></main>`;
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=1180"><base href="${esc(adminBase.href)}"><link rel="stylesheet" href="${stylesHref}"><style>${themeVars}${docFrameCss}</style><title>${esc(page.title || 'Page')}</title></head><body class="${classes.join(' ')}">${docHeaderMarkup(page)}${docBannerMarkup()}${main}${docFooterMarkup()}</body></html>`;
  };

  /* --- selection, inline editing, syncing ---------------------------- */
  const docSaveSelection = () => {
    const doc = docFrameDoc(); if (!doc) return;
    const page = docPageEl(doc), selection = doc.getSelection();
    if (!page || !selection || !selection.rangeCount) return;
    const anchor = selection.anchorNode;
    if (!anchor || !page.contains(anchor)) return;
    try { docCaret = selection.getRangeAt(0).cloneRange(); } catch { docCaret = null; }
  };
  const docRestoreSelection = () => {
    const doc = docFrameDoc(); if (!doc) return false;
    const page = docPageEl(doc), selection = doc.getSelection();
    if (!page || !selection) return false;
    if (selection.rangeCount && page.contains(selection.anchorNode)) return true;
    if (docCaret && docCaret.startContainer?.isConnected && page.contains(docCaret.startContainer)) {
      try { selection.removeAllRanges(); selection.addRange(docCaret); return true; } catch { docCaret = null; }
    }
    return false;
  };
  const docElementField = (element, value) => {
    const page = currentPage(); if (!page) return;
    if (element.dataset.docSetting) { const target = siteSettings(); target[element.dataset.docSetting] = value; return; }
    if (element.dataset.docPageField) {
      const target = docPageBySlug(element.dataset.docPageSlug || activeSlug);
      if (target) target[element.dataset.docPageField] = value;
      return;
    }
    if (element.dataset.docFooterLabel !== undefined && element.dataset.docFooterLabel !== '') {
      const target = siteSettings();
      const index = Number(element.dataset.docFooterLabel);
      if (Array.isArray(target.footer_links) && target.footer_links[index]) target.footer_links[index].label = value;
      return;
    }
    if (element.dataset.docMeta) { page[element.dataset.docMeta] = value; return; }
    const wrap = element.closest('[data-doc-block]'); if (!wrap) return;
    const block = activeBlocks[Number(wrap.dataset.docBlock)]; if (!block) return;
    if (element.hasAttribute('data-doc-html')) { block.html = clean(element.innerHTML); return; }
    if (element.hasAttribute('data-doc-prop')) { block[element.dataset.docProp] = value; return; }
    if (element.hasAttribute('data-doc-item-field')) {
      const index = Number(element.dataset.docItem);
      if (!Array.isArray(block.items)) block.items = [];
      block.items[index] = block.items[index] || {};
      block.items[index][element.dataset.docItemField] = value;
    }
  };
  const docApplyLiveEdit = element => {
    if (!element) return;
    if (element.hasAttribute('data-doc-html')) { docElementField(element, ''); return; }
    const heading = element.closest('.section-title');
    if (heading && heading.closest('.aa-doc-home')) {
      const wrap = heading.closest('[data-doc-block]');
      if (wrap) syncHomeHeading(Number(wrap.dataset.docBlock), heading);
      return;
    }
    docElementField(element, docTrim(element.textContent));
  };
  const syncDocEdits = () => {
    if (!docMode) return;
    const doc = docFrameDoc(); if (!doc) return;
    doc.querySelectorAll('[data-doc-html]').forEach(element => {
      const wrap = element.closest('[data-doc-block]');
      const block = wrap ? activeBlocks[Number(wrap.dataset.docBlock)] : null;
      if (block) block.html = clean(element.innerHTML);
    });
    doc.querySelectorAll('.aa-doc-home .section-title[contenteditable="true"]').forEach(heading => {
      const wrap = heading.closest('[data-doc-block]');
      if (wrap) syncHomeHeading(Number(wrap.dataset.docBlock), heading);
    });
  };

  const docBlockFromSelection = () => {
    const doc = docFrameDoc(), selection = doc?.getSelection();
    const node = selection?.anchorNode;
    const element = node?.nodeType === 1 ? node : node?.parentElement;
    const wrap = element?.closest?.('[data-doc-block]');
    return wrap ? Number(wrap.dataset.docBlock) : -1;
  };

  const docPageMetaOf = page => ({
    slug: page.slug, title: page.title || '', summary: page.summary || '', nav_label: page.nav_label || '',
    page_order: Number(page.page_order) || 0, show_in_nav: !!page.show_in_nav, show_home_card: !!page.show_home_card,
    published: !!page.published, icon: page.icon || '', accent: page.accent || 'navy', panel_color: page.panel_color || '',
    home_links: clone(page.home_links || []), parent_slug: page.parent_slug || null
  });
  const docSettingsOf = () => { const copy = clone(siteSettings()); delete copy.updated_at; delete copy.updated_by; return copy; };
  const docSnapshot = () => {
    const page = currentPage() || {};
    const touched = [...docTouchedPages].filter(slug => slug !== activeSlug).map(slug => ({ slug, blocks: clone(docPageBySlug(slug)?.blocks || []) }));
    return { title: page.title || '', summary: page.summary || '', blocks: clone(activeBlocks), pages: pages.map(docPageMetaOf), touched, settings: docSettingsOf() };
  };
  const docRecord = label => {
    clearTimeout(docHistoryTimer);
    const state = docSnapshot(), json = JSON.stringify(state);
    if (docHistory.stack[docHistory.index] && docHistory.stack[docHistory.index].json === json) { docUpdateHistory(); return; }
    docHistory.stack = docHistory.stack.slice(0, docHistory.index + 1);
    docHistory.stack.push({ state, json, label });
    if (docHistory.stack.length > 80) docHistory.stack.shift();
    docHistory.index = docHistory.stack.length - 1;
    docUpdateHistory();
  };
  const docResetHistory = () => {
    docHistory = { stack: [], index: 0 };
    docHistorySlug = activeSlug;
    docRecord('Opened page');
  };
  const docScheduleRecord = () => { clearTimeout(docHistoryTimer); docHistoryTimer = setTimeout(() => docRecord('Edited text'), 700); };
  const docUpdateHistory = () => {
    const undo = $('sbDocUndo'), redo = $('sbDocRedo');
    if (undo) {
      undo.disabled = docHistory.index <= 0;
      const label = docHistory.stack[docHistory.index]?.label;
      undo.title = undo.disabled ? 'Nothing to undo' : 'Undo ' + label + ' (Ctrl+Z)';
    }
    if (redo) {
      redo.disabled = docHistory.index >= docHistory.stack.length - 1;
      const label = docHistory.stack[docHistory.index + 1]?.label;
      redo.title = redo.disabled ? 'Nothing to redo' : 'Redo ' + label + ' (Ctrl+Shift+Z)';
    }
  };

  /* --- saved version history ---------------------------------------- */
  const docVersionAction = action => ({ baseline: 'First saved version', create: 'Created the page', draft: 'Saved a draft', publish: 'Published', settings: 'Saved site settings', delete: 'Deleted the page', reorder: 'Reordered pages', restore: 'Restored a version', undo: 'Undid a change' }[action] || 'Saved');
  const docRenderVersions = () => {
    const list = $('sbDocHistoryList'); if (!list) return;
    const meta = $('sbDocHistoryMeta');
    if (meta) meta.textContent = 'Saved versions of “' + (currentPage()?.title || activeSlug || 'this page') + '”, newest first.';
    if (!docVersions.length) {
      list.innerHTML = '<p class="doc-history-empty">No saved versions yet. Save or publish this page once, and it will show up here.</p>';
      const empty = $('sbDocHistoryRestore'); if (empty) empty.disabled = true;
      const hint = $('sbDocHistoryHint'); if (hint) hint.textContent = 'Choose a version to restore it.';
      return;
    }
    list.innerHTML = docVersions.map((row, index) => {
      const snapshot = row.snapshot || {};
      const sections = Array.isArray(snapshot.blocks) ? snapshot.blocks.length : null;
      const when = new Date(row.created_at);
      const day = isNaN(when) ? 'Unknown date' : when.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
      const time = isNaN(when) ? '' : when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      const who = String(row.actor_email || '').split('@')[0] || 'Someone';
      const detail = [who, sections === null ? '' : sections + ' section' + (sections === 1 ? '' : 's'), snapshot.published ? 'published' : 'draft'].filter(Boolean).join(' · ');
      return `<button type="button" class="doc-history-row${index === docVersionPick ? ' is-picked' : ''}" data-history-row="${index}" aria-current="${index === docVersionPick}"><span class="doc-history-when"><strong>${esc(day)}</strong><span>${esc(time)}</span></span><span class="doc-history-what"><strong>${esc(docVersionAction(row.action))}</strong><span>${esc(detail)}</span></span>${index === 0 ? '<span class="doc-history-badge">Current</span>' : ''}</button>`;
    }).join('');
    const picked = docVersionPick !== null ? docVersions[docVersionPick] : null;
    const restore = $('sbDocHistoryRestore');
    if (restore) restore.disabled = !picked || docVersionPick === 0;
    const hint = $('sbDocHistoryHint');
    if (hint) hint.textContent = !picked ? 'Choose a version to restore it.' : docVersionPick === 0 ? 'This is the version saved most recently.' : 'Restoring brings this version back; the newer versions stay in this list.';
    list.querySelectorAll('[data-history-row]').forEach(button => button.addEventListener('click', () => {
      docVersionPick = Number(button.dataset.historyRow);
      docRenderVersions();
      $('sbDocHistoryList')?.querySelector('[data-history-row="' + docVersionPick + '"]')?.scrollIntoView({ block: 'nearest' });
    }));
  };
  const docLoadVersions = async () => {
    const list = $('sbDocHistoryList');
    if (list) list.innerHTML = '<p class="doc-history-empty">Loading saved versions…</p>';
    const busy = $('sbDocHistoryRestore'); if (busy) busy.disabled = true;
    try {
      const { data, error } = await sb.from('aa_site_revisions').select('id,action,snapshot,actor_email,created_at').eq('entity_type', 'page').eq('entity_id', activeSlug).order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      docVersions = data || [];
      docVersionPick = docVersions.length ? 0 : null;
      docRenderVersions();
    } catch (error) {
      console.warn('Version history is unavailable', error);
      docVersions = []; docVersionPick = null;
      if (list) list.innerHTML = '<p class="doc-history-empty">Version history is not available yet. Apply the latest Supabase migration, then reload this page.</p>';
    }
  };
  const docCloseVersions = () => {
    const view = $('sbDocHistoryView'); if (view) view.hidden = true;
    docVersions = []; docVersionPick = null;
  };
  const docOpenVersions = () => {
    const view = $('sbDocHistoryView'); if (!view) return;
    docVersionPick = null;
    view.hidden = false;
    docLoadVersions();
    setTimeout(() => $('sbDocHistoryClose')?.focus(), 0);
  };
  const docRestorePickedVersion = async () => {
    const row = docVersionPick !== null ? docVersions[docVersionPick] : null;
    if (!row) return;
    if (dirty && !confirm('You have unsaved changes. Restore this version and lose them?')) return;
    const button = $('sbDocHistoryRestore'), label = button?.textContent;
    if (button) { button.disabled = true; button.textContent = 'Restoring…'; }
    const done = await restoreRevision(row, { target: { type: 'page', id: activeSlug, label: currentPage()?.title || activeSlug }, skipConfirm: true, skipSidePanel: true });
    if (button) { button.textContent = label || 'Restore this version'; button.disabled = !docVersionPick || docVersionPick === 0; }
    if (done) {
      docCloseVersions();
      docResetHistory();
      docCaptureBase();
      docNotice('Restored the version from ' + formatWhen(row.created_at) + '.');
    } else {
      docNotice('Could not restore that version.', true);
    }
  };

  /* --- rendering ---------------------------------------------------- */
  const docPageRows = () => {
    const rows = [];
    const home = pages.find(page => page.is_home || page.slug === 'home');
    if (home) rows.push({ page: home, depth: 0 });
    pages.filter(page => !page.parent_slug && !page.is_home).sort(order).forEach(root => {
      rows.push({ page: root, depth: 0 });
      pages.filter(page => page.parent_slug === root.slug).sort(order).forEach(child => rows.push({ page: child, depth: 1 }));
    });
    pages.filter(page => page.parent_slug && !pages.some(candidate => candidate.slug === page.parent_slug)).forEach(page => rows.push({ page, depth: 0 }));
    return rows;
  };
  const docRenderDocSelect = () => {
    const select = $('sbDocPageSelect'); if (!select) return;
    select.innerHTML = docPageRows().map(({ page, depth }) => `<option value="${esc(page.slug)}">${esc((page.published ? '' : '◌ ') + (depth ? '— ' : '') + (page.title || page.slug))}</option>`).join('');
    select.value = activeSlug || '';
  };
  const docRenderDocs = () => {
    const box = $('sbDocDocs'); if (!box) return;
    const term = docSearchTerm.trim().toLowerCase();
    const rows = docPageRows();
    const shown = rows.filter(({ page }) => !term || ((page.title || '') + ' ' + (page.nav_label || '') + ' ' + page.slug).toLowerCase().includes(term));
    box.innerHTML = shown.map(({ page, depth }, position) => `<button type="button" class="doc-slide" data-doc-open="${esc(page.slug)}" aria-current="${page.slug === activeSlug}" title="${esc(page.title || page.slug)}"><span class="doc-slide-num">${position + 1}</span><span class="doc-slide-body"><span class="doc-slide-title">${esc(page.title || page.slug)}</span><span class="doc-slide-route">${esc(depth ? '— ' + (page.is_home ? '' : pageRoute(page)) : pageRoute(page))}</span></span><span class="doc-slide-state${page.published ? '' : ' is-draft'}" aria-hidden="true"></span></button>`).join('') || '<p class="doc-hint">No pages match that search.</p>';
    const count = $('sbDocDocCount'); if (count) count.textContent = pages.length;
  };
  const docRenderOutline = () => {
    const box = $('sbDocOutline'); if (!box) return;
    const page = currentPage(); if (!page) { box.innerHTML = ''; return; }
    const items = [`<button type="button" data-doc-goto="-1" aria-current="${docSelected === -1}"><span class="doc-num">T</span><span class="doc-copy"><strong>Page title</strong><small>${esc(docTrim(page.title || 'Untitled page'))}</small></span></button>`];
    activeBlocks.forEach((block, index) => {
      const snippet = docBlockSnippet(block) || 'Empty section';
      items.push(`<button type="button" data-doc-goto="${index}" aria-current="${docSelected === index}"><span class="doc-num">${index + 1}</span><span class="doc-copy"><strong>${esc(blockName(block.type))}</strong><small>${esc(snippet.slice(0, 80))}</small></span></button>`);
    });
    box.innerHTML = items.join('');
    const count = $('sbDocSectionCount'); if (count) count.textContent = activeBlocks.length;
  };

  const docItemsPanel = block => {
    const items = Array.isArray(block.items) ? block.items : [];
    const faq = block.type === 'faq';
    const rows = items.map((item, index) => `
      <div class="doc-item">
        <div class="doc-item-head"><span>${faq ? 'Question' : 'Item'} ${index + 1}</span><span class="doc-item-btns">${docJumpButton(item.url)}<button type="button" data-panel-item-up="${index}" title="Move up" aria-label="Move up"${index === 0 ? ' disabled' : ''}>↑</button><button type="button" data-panel-item-down="${index}" title="Move down" aria-label="Move down"${index === items.length - 1 ? ' disabled' : ''}>↓</button><button type="button" class="del" data-panel-item-remove="${index}" title="Remove item" aria-label="Remove item">×</button></span></div>
        <label class="doc-field"><span>${faq ? 'Question' : 'Title'}</span><input data-panel-item="${index}" data-panel-item-field="${faq ? 'question' : 'title'}" value="${esc(faq ? item.question || '' : item.title || '')}"></label>
        ${faq ? '' : `<label class="doc-field"><span>Link</span><input data-panel-item="${index}" data-panel-item-field="url" value="${esc(item.url || '')}" placeholder="https:// or #/page"></label>`}
        <label class="doc-field"><span>${faq ? 'Answer' : 'Description'}</span><textarea rows="2" data-panel-item="${index}" data-panel-item-field="${faq ? 'answer' : 'description'}">${esc(faq ? item.answer || '' : item.description || '')}</textarea></label>
      </div>`).join('');
    return `<div class="doc-panel-section"><div class="doc-panel-section-head"><h4>${faq ? 'Questions' : 'Items'}</h4><span>${items.length}</span></div>${rows || '<p class="doc-hint">No items yet. Add the first one below.</p>'}<button type="button" class="doc-wide-btn" data-panel-add-item>+ Add ${faq ? 'a question' : 'an item'}</button></div>`;
  };

  const docPagePanel = box => {
    const page = currentPage(); if (!page) return;
    const home = page.is_home === true;
    const parents = pages.filter(candidate => !candidate.is_home && !candidate.parent_slug && candidate.slug !== page.slug).sort(order);
    const links = Array.isArray(page.home_links) ? page.home_links : [];
    const accent = ['navy', 'blue', 'gold', 'gray'].includes(page.accent) ? page.accent : 'navy';
    const layout = ['standard', 'landing', 'article', 'directory'].includes(page.content_type) ? page.content_type : 'standard';
    const linkRows = links.map((item, index) => `<div class="doc-item"><div class="doc-item-head"><span>Quick link ${index + 1}</span><span class="doc-item-btns">${docJumpButton(item.url)}<button type="button" class="del" data-page-link-remove="${index}" title="Remove this link" aria-label="Remove this link">×</button></span></div><label class="doc-field"><span>Label</span><input data-page-link-label="${index}" value="${esc(item.label || '')}"></label><label class="doc-field"><span>Link address</span><input data-page-link-url="${index}" value="${esc(item.url || '')}" placeholder="https:// or #/page"></label></div>`).join('');
    box.innerHTML = `${docPanelHead('Page', page.title || 'Untitled page')}<div class="doc-panel-body">
      <label class="doc-field"><span>Page title</span><input data-page-setting="title" value="${esc(page.title || '')}"></label>
      <label class="doc-field"><span>Page address</span><input data-page-setting="slug" value="${esc(editingNew ? (page._draftSlug || page.slug) : page.slug)}"${editingNew && !home ? '' : ' disabled'} placeholder="page-address"></label>
      ${home ? '' : `<label class="doc-field"><span>Inside section</span><select data-page-setting="parent_slug"><option value="">Top level</option>${parents.map(candidate => `<option value="${esc(candidate.slug)}"${page.parent_slug === candidate.slug ? ' selected' : ''}>${esc(candidate.title || candidate.slug)}</option>`).join('')}</select></label>`}
      <label class="doc-field"><span>Order</span><input type="number" min="0" data-page-setting="page_order" value="${Number(page.page_order) || 0}"></label>
      <label class="doc-field"><span>Navigation label</span><input data-page-setting="nav_label" value="${esc(page.nav_label || '')}"></label>
      <label class="doc-field"><span>Category label</span><input data-page-setting="category" value="${esc(page.category || '')}"></label>
      <label class="doc-field"><span>Card icon</span><input data-page-setting="icon" value="${esc(page.icon || '')}"></label>
      <label class="doc-field"><span>Card accent</span><select data-page-setting="accent">${['navy', 'blue', 'gold', 'gray'].map(value => `<option value="${value}"${accent === value ? ' selected' : ''}>${value[0].toUpperCase() + value.slice(1)}</option>`).join('')}</select></label>
      <label class="doc-field"><span>Card panel color</span><input type="color" data-page-setting="panel_color" value="${/^#[0-9a-f]{6}$/i.test(page.panel_color || '') ? page.panel_color : '#ffffff'}"></label>
      <label class="doc-field"><span>Page layout</span><select data-page-setting="content_type">${[['standard', 'Standard'], ['landing', 'Landing page'], ['article', 'Article'], ['directory', 'Directory']].map(([value, label]) => `<option value="${value}"${layout === value ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
      ${home ? '' : `<div class="doc-panel-section"><div class="doc-panel-section-head"><h4>Quick links</h4><span>${links.length}</span></div>${linkRows || '<p class="doc-hint">No quick links yet.</p>'}<button type="button" class="doc-wide-btn" data-page-link-add>+ Add a quick link</button></div>`}
      <div class="doc-facts"><div><span>Route</span><strong>${esc(pageRoute(page))}</strong></div><div><span>Sections</span><strong>${activeBlocks.length}</strong></div><div><span>Status</span><strong>${page.published ? 'Published' : 'Draft'}</strong></div></div>
      <button type="button" class="doc-wide-btn" data-doc-site-settings>Site settings</button>
    </div>`;
    box.querySelectorAll('[data-page-setting]').forEach(input => {
      const key = input.dataset.pageSetting;
      const write = () => {
        const target = currentPage(); if (!target) return;
        if (key === 'page_order') target.page_order = Math.max(0, Number(input.value) || 0);
        else if (key === 'parent_slug') target.parent_slug = input.value || null;
        else if (key === 'slug') target._draftSlug = input.value.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
        else target[key] = input.value;
        markDirty();
      };
      input.addEventListener('input', write);
      input.addEventListener('change', () => {
        write();
        docRecord('Changed the page settings');
        docRenderPage(); docRenderDocs(); docRenderOutline(); docSyncRibbon(); docUpdateStatus();
      });
    });
    box.querySelectorAll('[data-page-link-label],[data-page-link-url]').forEach(input => {
      const index = Number(input.dataset.pageLinkLabel ?? input.dataset.pageLinkUrl);
      const key = input.dataset.pageLinkLabel !== undefined ? 'label' : 'url';
      const write = () => {
        const target = currentPage(); if (!target) return;
        if (!Array.isArray(target.home_links)) target.home_links = [];
        target.home_links[index] = target.home_links[index] || {};
        target.home_links[index][key] = input.value;
        markDirty();
      };
      input.addEventListener('input', write);
      input.addEventListener('change', () => { write(); docRecord('Changed a quick link'); docRenderPage(); });
    });
    box.querySelector('[data-page-link-add]')?.addEventListener('click', () => {
      const target = currentPage(); if (!target) return;
      if (!Array.isArray(target.home_links)) target.home_links = [];
      target.home_links.push({ label: 'New link', url: '#/' + target.slug });
      markDirty(); docRecord('Added a quick link'); docRenderPage(); docRenderPanel();
    });
    box.querySelectorAll('[data-page-link-remove]').forEach(button => button.addEventListener('click', () => {
      const target = currentPage(); if (!target || !Array.isArray(target.home_links)) return;
      target.home_links.splice(Number(button.dataset.pageLinkRemove), 1);
      markDirty(); docRecord('Removed a quick link'); docRenderPage(); docRenderPanel();
    }));
  };

  const docHtmlParts = block => {
    const doc = new DOMParser().parseFromString('<body>' + (block.html || '') + '</body>', 'text/html');
    return { doc, links: [...doc.querySelectorAll('a')], embeds: [...doc.querySelectorAll('iframe')], accordions: [...doc.querySelectorAll('details')] };
  };
  const docApplyHtmlEdit = (block, mutate, label) => {
    syncDocEdits();
    const { doc } = docHtmlParts(block);
    mutate(doc);
    block.html = clean(doc.body.innerHTML);
    markDirty();
    docRecord(label);
    docRenderPage();
    docScheduleOutline();
    docUpdateStatus();
    docRenderPanel();
  };
  const docHtmlPanel = block => {
    const { links, embeds, accordions } = docHtmlParts(block);
    const parts = ['<p class="doc-hint">Type in the page to edit this text. The links, videos and accordions inside this section are listed below so you can change them here.</p>'];
    if (links.length) parts.push(`<div class="doc-panel-section"><div class="doc-panel-section-head"><h4>Links</h4><span>${links.length}</span></div>${links.map((link, index) => `<div class="doc-item"><div class="doc-item-head"><span>Link ${index + 1}</span><span class="doc-item-btns">${docJumpButton(link.getAttribute('href') || '')}</span></div><label class="doc-field"><span>Link text</span><input data-html-link-text="${index}" value="${esc(docTrim(link.textContent))}"></label><label class="doc-field"><span>Link address</span><input data-html-link-href="${index}" value="${esc(link.getAttribute('href') || '')}" placeholder="https://, mailto:, or #/page"></label></div>`).join('')}</div>`);
    if (embeds.length) parts.push(`<div class="doc-panel-section"><div class="doc-panel-section-head"><h4>Videos and embeds</h4><span>${embeds.length}</span></div>${embeds.map((frame, index) => `<div class="doc-item"><div class="doc-item-head"><span>Video or embed ${index + 1}</span></div><label class="doc-field"><span>Video address</span><input data-html-embed-src="${index}" value="${esc(frame.getAttribute('src') || '')}" placeholder="https://… embed link"></label><label class="doc-field"><span>Title for screen readers</span><input data-html-embed-title="${index}" value="${esc(frame.getAttribute('title') || '')}"></label></div>`).join('')}</div>`);
    if (accordions.length) parts.push(`<div class="doc-panel-section"><div class="doc-panel-section-head"><h4>Accordions</h4><span>${accordions.length}</span></div>${accordions.map((details, index) => `<div class="doc-item"><div class="doc-item-head"><span>Accordion ${index + 1}</span></div><label class="doc-field"><span>Title</span><input data-html-details-title="${index}" value="${esc(docTrim(details.querySelector('summary')?.textContent || ''))}"></label><button type="button" class="doc-wide-btn" data-html-details-open="${index}">${details.open ? 'Hide the contents in the editor' : 'Show the contents in the editor'}</button></div>`).join('')}</div>`);
    return parts.join('');
  };

  const docRenderPanel = () => {
    const box = $('sbDocPanel'); if (!box) return;
    const page = currentPage(); if (!page) { box.innerHTML = ''; return; }
    if (docRegion === 'settings') { docSettingsPanel(box); return; }
    if (docRegion === 'card' && docCardSlug) { docCardPanel(box); return; }
    if (docRegion === 'banner') { docBannerPanel(box); return; }
    if (docRegion === 'nav') { docNavPanel(box); return; }
    if (docRegion === 'sidebar') { docSidebarPanel(box); return; }
    if (docRegion === 'footer') { docFooterPanel(box); return; }
    const block = docSelected >= 0 ? activeBlocks[docSelected] : null;
    if (!block) {
      docPagePanel(box);
      return;
    }
    let fields = '';
    if (block.type === 'heading') {
      fields = `<label class="doc-field"><span>Level</span><select data-panel-field="level"><option value="2"${Number(block.level) === 3 ? '' : ' selected'}>Section heading</option><option value="3"${Number(block.level) === 3 ? ' selected' : ''}>Subheading</option></select></label><label class="doc-field"><span>Eyebrow</span><input data-panel-field="eyebrow" value="${esc(block.eyebrow || '')}" placeholder="Optional small label"></label><p class="doc-hint">Edit the heading text directly in the page.</p>`;
    } else if (block.type === 'callout') {
      fields = `<label class="doc-field"><span>Style</span><select data-panel-field="tone">${[['info', 'Information'], ['warning', 'Warning'], ['success', 'Success']].map(([value, label]) => `<option value="${value}"${(block.tone || 'info') === value ? ' selected' : ''}>${label}</option>`).join('')}</select></label><label class="doc-field"><span>Link address</span><input data-panel-field="link" value="${esc(block.link || '')}" placeholder="https:// or #/page"></label><label class="doc-field"><span>Link label</span><input data-panel-field="link_label" value="${esc(block.link_label || '')}" placeholder="Learn more"></label>${docWideLinkButton(block.link)}`;
    } else if (block.type === 'image') {
      fields = `<label class="doc-field"><span>Image address</span><input data-panel-field="url" value="${esc(block.url || '')}" placeholder="https://…"></label><label class="doc-field"><span>Alternative text</span><input data-panel-field="alt" value="${esc(block.alt || '')}" placeholder="Describe the image"></label><label class="doc-field"><span>Caption</span><input data-panel-field="caption" value="${esc(block.caption || '')}"></label><label class="doc-field"><span>Optional link</span><input data-panel-field="link" value="${esc(block.link || '')}" placeholder="https:// or #/page"></label>${docWideLinkButton(block.link)}`;
    } else if (block.type === 'embed') {
      fields = `<label class="doc-field"><span>Embed address</span><input data-panel-field="url" value="${esc(block.url || '')}" placeholder="https://…"></label><label class="doc-field"><span>Accessible title</span><input data-panel-field="title" value="${esc(block.title || '')}"></label><label class="doc-field"><span>Height in pixels</span><input data-panel-field="height" data-panel-number="height" type="number" min="160" max="1600" value="${Number(block.height) || 480}"></label><label class="doc-field"><span>Caption</span><input data-panel-field="caption" value="${esc(block.caption || '')}"></label>`;
    } else if (['links', 'cards', 'faq'].includes(block.type)) {
      fields = `<label class="doc-field"><span>Section heading</span><input data-panel-field="title" value="${esc(block.title || '')}"></label>${docItemsPanel(block)}`;
    } else if (block.type === 'legacy_html' && page.is_home) {
      fields = '<p class="doc-hint">This is the home page layout. The cards come from pages marked “Show as a home page card”. Click the heading in the page to change its text.</p>';
    } else {
      fields = docHtmlPanel(block);
    }
    box.innerHTML = `<div class="doc-panel-head"><p>Section ${docSelected + 1} of ${activeBlocks.length}</p><h3>${esc(blockName(block.type))}</h3></div><div class="doc-panel-body">${fields}<div class="doc-panel-actions"><button type="button" data-panel-move="-1"${docSelected === 0 ? ' disabled' : ''}>Move up</button><button type="button" data-panel-move="1"${docSelected === activeBlocks.length - 1 ? ' disabled' : ''}>Move down</button><button type="button" data-panel-dup>Duplicate</button><button type="button" class="wide" data-panel-move-to>Move to another page…</button><button type="button" class="danger" data-panel-del>Remove section</button></div></div>`;
    docBindPanel();
  };

  const docBindPanel = () => {
    const box = $('sbDocPanel'); if (!box) return;
    const block = docSelected >= 0 ? activeBlocks[docSelected] : null;
    box.querySelectorAll('[data-panel-field]').forEach(input => {
      if (!block) return;
      const key = input.dataset.panelField;
      const apply = () => {
        const raw = input.value;
        block[key] = input.dataset.panelNumber === 'height' ? Math.max(160, Math.min(1600, Number(raw) || 480)) : key === 'level' ? (Number(raw) === 3 ? 3 : 2) : raw;
        markDirty();
      };
      input.addEventListener('input', apply);
      input.addEventListener('change', () => { syncDocEdits(); apply(); docRecord('Updated ' + key.replace(/_/g, ' ')); docRenderPage(); docScheduleOutline(); docUpdateStatus(); docRenderPanel(); });
    });
    box.querySelectorAll('[data-panel-item-field]').forEach(input => {
      if (!block) return;
      const index = Number(input.dataset.panelItem), key = input.dataset.panelItemField;
      const apply = () => {
        if (!Array.isArray(block.items)) block.items = [];
        block.items[index] = block.items[index] || {};
        block.items[index][key] = input.value;
        markDirty();
      };
      input.addEventListener('input', apply);
      input.addEventListener('change', () => { syncDocEdits(); apply(); docRecord('Updated ' + (block.type === 'faq' ? 'a question' : 'an item')); docRenderPage(); docScheduleOutline(); docRenderPanel(); });
    });
    box.querySelectorAll('[data-panel-add-item]').forEach(button => button.onclick = () => {
      if (!block) return; syncDocEdits();
      if (!Array.isArray(block.items)) block.items = [];
      block.items.push(block.type === 'faq' ? { question: 'New question', answer: 'Add the answer.' } : { title: 'New item', url: '', description: '' });
      markDirty(); docRecord('Added an item'); docRenderPage(); docRenderOutline(); docRenderPanel();
    });
    box.querySelectorAll('[data-panel-item-remove]').forEach(button => button.onclick = () => {
      if (!block) return; syncDocEdits();
      block.items.splice(Number(button.dataset.panelItemRemove), 1);
      markDirty(); docRecord('Removed an item'); docRenderPage(); docRenderOutline(); docRenderPanel();
    });
    box.querySelectorAll('[data-panel-item-up],[data-panel-item-down]').forEach(button => button.onclick = () => {
      if (!block) return; syncDocEdits();
      const up = button.hasAttribute('data-panel-item-up');
      const from = Number(up ? button.dataset.panelItemUp : button.dataset.panelItemDown);
      const to = from + (up ? -1 : 1);
      if (!block.items || to < 0 || to >= block.items.length) return;
      const [item] = block.items.splice(from, 1);
      block.items.splice(to, 0, item);
      markDirty(); docRecord('Reordered items'); docRenderPage(); docRenderOutline(); docRenderPanel();
    });
    box.querySelectorAll('[data-html-link-text]').forEach(input => input.addEventListener('change', () => {
      if (!block) return;
      const index = Number(input.dataset.htmlLinkText), text = input.value.replace(/\s+/g, ' ').trim();
      if (!text) { docNotice('A link needs some text.', true); return; }
      docApplyHtmlEdit(block, doc => { const link = doc.querySelectorAll('a')[index]; if (link) link.textContent = text; }, 'Changed link text');
    }));
    box.querySelectorAll('[data-html-link-href]').forEach(input => input.addEventListener('change', () => {
      if (!block) return;
      const index = Number(input.dataset.htmlLinkHref), safe = cleanUrl(input.value);
      if (!safe) { docNotice('Use an https://, mailto:, tel:, or #/page address.', true); return; }
      docApplyHtmlEdit(block, doc => { const link = doc.querySelectorAll('a')[index]; if (link) link.setAttribute('href', safe); }, 'Changed a link address');
    }));
    box.querySelectorAll('[data-html-embed-src]').forEach(input => input.addEventListener('change', () => {
      if (!block) return;
      const index = Number(input.dataset.htmlEmbedSrc), safe = safeUrl(input.value, true);
      if (!safe) { docNotice('Use the https:// embed link from YouTube or Panopto.', true); return; }
      docApplyHtmlEdit(block, doc => { const frame = doc.querySelectorAll('iframe')[index]; if (frame) frame.setAttribute('src', safe); }, 'Changed a video address');
    }));
    box.querySelectorAll('[data-html-embed-title]').forEach(input => input.addEventListener('change', () => {
      if (!block) return;
      const index = Number(input.dataset.htmlEmbedTitle);
      docApplyHtmlEdit(block, doc => { const frame = doc.querySelectorAll('iframe')[index]; if (frame) frame.setAttribute('title', input.value.trim() || 'Embedded resource'); }, 'Changed a video title');
    }));
    box.querySelectorAll('[data-html-details-title]').forEach(input => input.addEventListener('change', () => {
      if (!block) return;
      const index = Number(input.dataset.htmlDetailsTitle), text = input.value.replace(/\s+/g, ' ').trim();
      if (!text) { docNotice('An accordion needs a title.', true); return; }
      docApplyHtmlEdit(block, doc => { const summary = doc.querySelectorAll('details')[index]?.querySelector('summary'); if (summary) summary.textContent = text; }, 'Changed an accordion title');
    }));
    box.querySelectorAll('[data-html-details-open]').forEach(button => button.addEventListener('click', () => {
      if (!block) return;
      const index = Number(button.dataset.htmlDetailsOpen);
      docApplyHtmlEdit(block, doc => { const details = doc.querySelectorAll('details')[index]; if (details) details.open = !details.open; }, 'Changed an accordion');
    }));
    box.querySelector('[data-panel-move="-1"]')?.addEventListener('click', () => docMove(docSelected, docSelected - 1));
    box.querySelector('[data-panel-move="1"]')?.addEventListener('click', () => docMove(docSelected, docSelected + 1));
    box.querySelector('[data-panel-dup]')?.addEventListener('click', () => docDuplicate(docSelected));
    box.querySelector('[data-panel-del]')?.addEventListener('click', () => docRemove(docSelected));
    box.querySelector('[data-panel-move-to]')?.addEventListener('click', () => docMoveSection(docSelected));
  };

  const docUpdateStatus = () => {
    const page = currentPage(); if (!page) return;
    let words = 0;
    const doc = docFrameDoc();
    const copy = doc?.querySelector('.detail-section')?.cloneNode(true) || doc?.querySelector('.route-home-content')?.cloneNode(true);
    if (copy) {
      copy.querySelectorAll('.aa-doc-tools,.aa-doc-addzone,.aa-doc-inlinehint,.aa-doc-card-tools,.aa-doc-mini-tools,.aa-doc-region-tools,.aa-doc-region-add').forEach(node => node.remove());
      words = docTrim(copy.textContent).split(' ').filter(Boolean).length;
    }
    const wordsEl = $('sbDocWords'); if (wordsEl) wordsEl.textContent = words === 1 ? '1 word' : words + ' words';
    const selectionEl = $('sbDocSelection');
    if (selectionEl) selectionEl.textContent = docRegion === 'card' ? 'Home card · ' + (docPageBySlug(docCardSlug)?.title || docCardSlug)
      : docRegion ? ({ banner: 'Site banner', nav: 'Top navigation', sidebar: 'Page sidebar', footer: 'Footer', settings: 'Site settings' }[docRegion] || 'Page')
      : docSelected >= 0 && activeBlocks[docSelected] ? 'Section ' + (docSelected + 1) + ' of ' + activeBlocks.length + ' · ' + blockName(activeBlocks[docSelected].type)
      : 'Page · click anything to edit it';
    const state = $('sbDocSaveState');
    if (state) { state.textContent = dirty ? 'Unsaved changes' : 'All changes saved'; state.classList.toggle('is-dirty', dirty); }
    const route = $('sbDocRoute'); if (route) route.textContent = pageRoute(page);
  };

  const docPaintSelection = () => {
    const doc = docFrameDoc(); if (!doc) return;
    doc.querySelectorAll('[data-doc-block]').forEach(wrap => {
      const index = Number(wrap.dataset.docBlock);
      wrap.classList.toggle('is-selected', index === docSelected && !docRegion);
      wrap.classList.toggle('is-editing', !!wrap.querySelector(':focus'));
    });
    doc.querySelectorAll('[data-doc-region]').forEach(el => el.classList.toggle('is-selected-region', el.dataset.docRegion === docRegion));
    doc.querySelectorAll('[data-doc-card]').forEach(el => el.classList.toggle('is-selected-card', docRegion === 'card' && el.dataset.docCard === docCardSlug));
  };
  const docSetSelection = index => {
    if (index >= activeBlocks.length) index = -1;
    if (index >= 0) { docRegion = ''; docCardSlug = ''; }
    if (index === docSelected && !docRegion) { docPaintSelection(); docUpdateStatus(); return; }
    docSelected = index;
    docPaintSelection();
    docRenderOutline();
    docRenderPanel();
    docUpdateStatus();
  };
  const docPaintChrome = () => {
    docPaintSelection();
    docRenderOutline();
    docRenderPanel();
    docUpdateStatus();
  };
  const docSelectRegion = (region, slug) => {
    docSelected = -1;
    docRegion = region || '';
    docCardSlug = '';
    docSideSlug = region === 'sidebar' && slug ? slug : '';
    docPaintChrome();
  };
  const docSelectCard = slug => {
    docSelected = -1;
    docRegion = 'card';
    docCardSlug = slug || '';
    docPaintChrome();
  };

  const docRenderChrome = () => {
    docRenderDocSelect();
    docRenderDocs();
    docRenderOutline();
    docRenderPanel();
    docSyncRibbon();
    docSetTab(docTab);
    docUpdateStatus();
    docUpdateHistory();
  };

  const docScrollToBlock = (index, smooth = true) => {
    const frame = $('sbDocFrame'), stage = $('sbDocStage'), doc = docFrameDoc();
    if (!frame || !stage || !doc) return;
    const element = doc.querySelector('[data-doc-block="' + index + '"]');
    if (!element) return;
    const top = stage.scrollTop + (frame.getBoundingClientRect().top - stage.getBoundingClientRect().top) + element.getBoundingClientRect().top - 96;
    stage.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'auto' });
  };
  const docFocusBlock = index => {
    const doc = docFrameDoc(); if (!doc) return;
    const wrap = doc.querySelector('[data-doc-block="' + index + '"]');
    if (!wrap) return;
    const first = wrap.querySelector('[contenteditable="true"]');
    if (!first) { docSetSelection(index); return; }
    first.focus();
    const selection = doc.getSelection();
    if (selection && first.childNodes.length) {
      const range = doc.createRange();
      range.selectNodeContents(first);
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
    }
    docSetSelection(index);
    docSaveSelection();
  };

  const docRenderPage = focusIndex => {
    const page = currentPage(); if (!page) return;
    const frame = $('sbDocFrame'), stage = $('sbDocStage');
    if (!frame) return;
    const scroll = stage ? stage.scrollTop : 0;
    frame.onload = () => {
      docWireFrame();
      docMeasure();
      docApplyZoom();
      docPaintSelection();
      if (stage) stage.scrollTop = scroll;
      docRefreshToolbar();
      docUpdateStatus();
      docSyncRibbon();
      if (typeof focusIndex === 'number' && focusIndex >= 0) { docScrollToBlock(focusIndex, true); docFocusBlock(focusIndex); }
    };
    frame.srcdoc = docPageHtml(page, activeBlocks);
  };

  /* --- structural changes ------------------------------------------- */
  const docInsert = (type, at) => {
    if (!currentPage()) return;
    syncDocEdits();
    const index = Math.max(0, Math.min(typeof at === 'number' ? at : (docSelected >= 0 ? docSelected + 1 : activeBlocks.length), activeBlocks.length));
    const block = blockDefaults(type);
    if (type === 'heading') { block.text = 'Section heading'; block.level = 2; }
    if (type === 'callout') { block.title = 'Important information'; block.text = 'Add the details readers need.'; }
    if (['links', 'cards', 'faq'].includes(type)) block.items = [type === 'faq' ? { question: 'New question', answer: 'Add the answer.' } : { title: 'New item', url: '', description: '' }];
    activeBlocks.splice(index, 0, block);
    docSelected = index;
    markDirty();
    docRecord('Added ' + blockName(type));
    docRenderPage(index);
    docRenderOutline();
    docRenderPanel();
    docUpdateStatus();
    docNotice(blockName(type) + ' added.');
  };
  const docRemove = index => {
    if (!activeBlocks[index]) return;
    syncDocEdits();
    const name = blockName(activeBlocks[index].type);
    activeBlocks.splice(index, 1);
    docSelected = Math.min(index, activeBlocks.length - 1);
    markDirty();
    docRecord('Removed ' + name);
    docRenderPage();
    docRenderOutline();
    docRenderPanel();
    docUpdateStatus();
    docNotice(name + ' removed. Press Ctrl+Z to undo.');
  };
  const docDuplicate = index => {
    if (!activeBlocks[index]) return;
    syncDocEdits();
    const copy = clone(activeBlocks[index]);
    activeBlocks.splice(index + 1, 0, copy);
    docSelected = index + 1;
    markDirty();
    docRecord('Duplicated ' + blockName(copy.type));
    docRenderPage(docSelected);
    docRenderOutline();
    docRenderPanel();
    docUpdateStatus();
    docNotice('Section duplicated.');
  };
  const docMoveBlockToPage = (index, slug) => {
    const source = currentPage(), block = activeBlocks[index];
    if (!source || !block || !slug || slug === activeSlug) return;
    const target = docPageBySlug(slug);
    if (!target) { docNotice('That page is no longer available.', true); return; }
    syncDocEdits();
    const name = blockName(block.type);
    if (!Array.isArray(target.blocks)) target.blocks = [];
    const entry = docHistory.stack[docHistory.index];
    if (entry && !docTouchedPages.has(target.slug)) {
      entry.state.touched = [...(entry.state.touched || []), { slug: target.slug, blocks: clone(target.blocks) }];
      entry.json = JSON.stringify(entry.state);
    }
    docTouchedPages.add(target.slug);
    target.blocks.push(clone(block));
    activeBlocks.splice(index, 1);
    source.blocks = clone(activeBlocks);
    docSelected = activeBlocks.length ? Math.min(index, activeBlocks.length - 1) : -1;
    markDirty();
    docRecord('Moved ' + name + ' to ' + (target.title || target.slug));
    docRenderPage();
    docRenderDocs();
    docRenderOutline();
    docRenderPanel();
    docUpdateStatus();
    docNotice(name + ' moved to the end of “' + (target.title || target.slug) + '”. Press Ctrl+Z to undo.');
  };
  const docMoveSection = async index => {
    if (!activeBlocks[index]) { docNotice('Select a section first.', true); return; }
    const options = docPageRows().filter(({ page }) => page.slug !== activeSlug && !page.is_home).map(({ page, depth }) => ({ value: page.slug, label: (depth ? '— ' : '') + (page.title || page.slug) }));
    if (!options.length) { docNotice('There is no other page to move this section to yet.', true); return; }
    const name = blockName(activeBlocks[index].type);
    const values = await docOpenDialog('Move “' + name + '” to another page', [{ key: 'target', label: 'Put the section at the end of', type: 'select', options, value: options[0].value }], 'Move section');
    if (!values) return;
    docMoveBlockToPage(index, values.target);
  };
  const docMove = (from, to) => {
    if (!activeBlocks[from] || from === to || to < 0 || to >= activeBlocks.length) return;
    syncDocEdits();
    const name = blockName(activeBlocks[from].type);
    const [block] = activeBlocks.splice(from, 1);
    const target = Math.max(0, Math.min(to, activeBlocks.length));
    activeBlocks.splice(target, 0, block);
    docSelected = target;
    markDirty();
    docRecord('Moved ' + name);
    docRenderPage(target);
    docRenderOutline();
    docRenderPanel();
    docUpdateStatus();
  };
  const docRestoreState = message => {
    const entry = docHistory.stack[docHistory.index], page = currentPage();
    if (!entry || !page) return;
    if (Array.isArray(entry.state.pages)) pages.forEach(target => {
      const meta = entry.state.pages.find(item => item.slug === target.slug);
      if (meta) Object.assign(target, meta);
    });
    if (entry.state.settings) settings = Object.assign({}, settings, clone(entry.state.settings));
    page.title = entry.state.title;
    page.summary = entry.state.summary;
    if (Array.isArray(entry.state.touched)) entry.state.touched.forEach(item => {
      const target = docPageBySlug(item.slug);
      if (target) { target.blocks = clone(item.blocks); docTouchedPages.add(item.slug); }
    });
    activeBlocks = clone(entry.state.blocks);
    if (docSelected >= activeBlocks.length) { docSelected = activeBlocks.length - 1; docRegion = ''; docCardSlug = ''; }
    dirty = true;
    markDirty();
    docRenderPage();
    docRenderDocs();
    docRenderOutline();
    docRenderPanel();
    docSyncRibbon();
    docUpdateStatus();
    docUpdateHistory();
    docNotice(message);
  };
  const docUndo = () => {
    if (docHistory.index <= 0) { docNotice('Nothing to undo.', true); return; }
    const label = docHistory.stack[docHistory.index]?.label || 'change';
    docHistory.index -= 1;
    docRestoreState('Undid ' + label + '.');
  };
  const docRedo = () => {
    if (docHistory.index >= docHistory.stack.length - 1) { docNotice('Nothing to redo.', true); return; }
    docHistory.index += 1;
    docRestoreState('Redid ' + (docHistory.stack[docHistory.index]?.label || 'change') + '.');
  };
  const docBlockAction = action => {
    if (docSelected < 0) { docNotice('Select a section first.', true); return; }
    if (action === 'up') docMove(docSelected, docSelected - 1);
    else if (action === 'down') docMove(docSelected, docSelected + 1);
    else if (action === 'duplicate') docDuplicate(docSelected);
    else if (action === 'delete') docRemove(docSelected);
    else if (action === 'move') docMoveSection(docSelected);
  };

  /* --- formatting --------------------------------------------------- */
  const docCommandLabel = command => ({ bold: 'Bold', italic: 'Italic', underline: 'Underline', strikeThrough: 'Strikethrough', insertUnorderedList: 'Bulleted list', insertOrderedList: 'Numbered list', justifyLeft: 'Left alignment', justifyCenter: 'Center alignment', justifyRight: 'Right alignment', justifyFull: 'Justified text', removeFormat: 'Cleared formatting', unlink: 'Removed the link', foreColor: 'Text color', formatBlock: 'Text style', createLink: 'Link' }[command] || 'Formatting');
  const docExec = (command, value = null) => {
    const doc = docFrameDoc(); if (!doc) return;
    if (!docRestoreSelection()) { docNotice('Click in the page text first, then format it.', true); return; }
    try {
      doc.execCommand('styleWithCSS', false, true);
      doc.execCommand(command, false, value);
    } catch { docNotice('That formatting is not available here.', true); return; }
    syncDocEdits();
    markDirty();
    docRecord(docCommandLabel(command));
    docRefreshToolbar();
    docMeasure();
    docScheduleOutline();
    docUpdateStatus();
    docSaveSelection();
  };
  const docRefreshToolbar = () => {
    const doc = docFrameDoc(), editor = $('sbDocEditor');
    if (!editor) return;
    const state = name => { try { return doc ? doc.queryCommandState(name) : false; } catch { return false; } };
    editor.querySelectorAll('[data-doc-command]').forEach(button => {
      const command = button.dataset.docCommand;
      if (['bold', 'italic', 'underline', 'strikeThrough'].includes(command)) button.classList.toggle('is-active', state(command));
    });
    const aligns = { left: 'justifyLeft', center: 'justifyCenter', right: 'justifyRight', justify: 'justifyFull' };
    editor.querySelectorAll('[data-doc-align]').forEach(button => button.classList.toggle('is-active', state(aligns[button.dataset.docAlign])));
    editor.querySelectorAll('[data-doc-list]').forEach(button => button.classList.toggle('is-active', state(button.dataset.docList === 'ordered' ? 'insertOrderedList' : 'insertUnorderedList')));
    const style = $('sbDocStyle');
    if (style) {
      let block = '';
      try { block = String(doc?.queryCommandValue('formatBlock') || '').toLowerCase().replace(/[<>]/g, ''); } catch {}
      if (['p', 'h2', 'h3'].includes(block)) style.value = block;
    }
    docUpdateHistory();
  };
  const docCommand = command => {
    if (command === 'undo') return docUndo();
    if (command === 'redo') return docRedo();
    docExec(command);
  };

  /* --- dialog and insert menu --------------------------------------- */
  const docOpenDialog = (title, fields, submitLabel = 'Apply') => new Promise(resolve => {
    const dialog = $('sbDocDialog'); if (!dialog) { resolve(null); return; }
    docDialogResolve = resolve;
    $('sbDocDialogTitle').textContent = title;
    $('sbDocDialogApply').textContent = submitLabel;
    $('sbDocDialogFields').innerHTML = fields.map((field, index) => field.type === 'select'
      ? `<label class="doc-field"><span>${esc(field.label)}</span><select data-dialog-field="${esc(field.key)}">${(field.options || []).map(option => `<option value="${esc(option.value)}"${option.value === field.value ? ' selected' : ''}>${esc(option.label)}</option>`).join('')}</select></label>`
      : `<label class="doc-field"><span>${esc(field.label)}</span><input data-dialog-field="${esc(field.key)}" type="${field.type || 'text'}" value="${esc(field.value || '')}" placeholder="${esc(field.placeholder || '')}"${index === 0 ? ' autofocus' : ''}></label>`).join('');
    dialog.hidden = false;
    requestAnimationFrame(() => {
      const input = dialog.querySelector('input');
      if (input) { input.focus(); input.select(); return; }
      dialog.querySelector('select')?.focus();
    });
  });
  const docCloseDialog = result => {
    const dialog = $('sbDocDialog'); if (dialog) dialog.hidden = true;
    const resolve = docDialogResolve;
    docDialogResolve = null;
    if (resolve) resolve(result || null);
  };
  const docLink = async () => {
    const doc = docFrameDoc(); if (!doc) return;
    docRestoreSelection();
    const selection = doc.getSelection();
    if (!selection || !selection.rangeCount || !selection.toString().trim()) { docNotice('Select the words you want to link, then press Ctrl+K.', true); return; }
    docSaveSelection();
    const values = await docOpenDialog('Add a link', [{ key: 'href', label: 'Link address', value: 'https://', placeholder: 'https://, mailto:, tel:, or #/page' }], 'Add link');
    if (!values) return;
    const safe = cleanUrl(values.href, true);
    if (!safe) { docNotice('Use an https://, mailto:, tel:, or #/page address.', true); return; }
    if (!docRestoreSelection()) { docNotice('Select the words again, then add the link.', true); return; }
    try { doc.execCommand('styleWithCSS', false, true); doc.execCommand('createLink', false, safe); } catch { docNotice('Could not add that link.', true); return; }
    syncDocEdits(); markDirty(); docRecord('Added a link'); docRefreshToolbar(); docMeasure(); docScheduleOutline();
    docNotice('Link added.');
  };

  const docCloseInsertMenu = () => {
    const menu = $('sbDocInsertMenu'); if (menu) menu.hidden = true;
    $('sbDocInsertBtn')?.setAttribute('aria-expanded', 'false');
  };
  const docShowInsertMenu = (anchor, at) => {
    const menu = $('sbDocInsertMenu'); if (!menu || !anchor) return;
    docInsertAt = at;
    menu.innerHTML = '<p>Insert a section</p>' + blockPalette.map(([type, label]) => `<button type="button" role="menuitem" data-doc-insert="${type}">${esc(label)}</button>`).join('');
    menu.hidden = false;
    const rect = anchor.getBoundingClientRect();
    menu.style.top = Math.max(8, Math.min(window.innerHeight - menu.offsetHeight - 10, rect.bottom + 6)) + 'px';
    menu.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - menu.offsetWidth - 12)) + 'px';
    $('sbDocInsertBtn')?.setAttribute('aria-expanded', 'true');
  };
  const docToggleInsertMenu = () => {
    const menu = $('sbDocInsertMenu');
    if (menu && !menu.hidden) { docCloseInsertMenu(); return; }
    docShowInsertMenu($('sbDocInsertBtn'), docSelected >= 0 ? docSelected + 1 : activeBlocks.length);
  };

  const docCloseFrameMenus = () => { const doc = docFrameDoc(); doc?.querySelectorAll('.aa-doc-menu').forEach(menu => menu.remove()); };
  const docOpenFrameMenu = (anchor, at) => {
    const doc = docFrameDoc(); if (!doc || !anchor) return;
    docCloseFrameMenus();
    const menu = doc.createElement('div');
    menu.className = 'aa-doc-menu';
    menu.setAttribute('contenteditable', 'false');
    menu.innerHTML = '<p>Insert a section</p>' + blockPalette.map(([type, label]) => '<button type="button" data-doc-menu-insert="' + type + '">' + esc(label) + '</button>').join('');
    doc.body.appendChild(menu);
    const rect = anchor.getBoundingClientRect();
    const width = menu.offsetWidth || 274;
    const height = menu.offsetHeight || 200;
    const left = Math.max(8, Math.min(rect.left - 30, doc.documentElement.clientWidth - width - 12));
    let top = rect.bottom + 6;
    if (top + height + 10 > doc.documentElement.clientHeight) top = Math.max(8, rect.top - height - 6);
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
    menu.querySelectorAll('[data-doc-menu-insert]').forEach(button => {
      button.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        const type = button.dataset.docMenuInsert;
        docCloseFrameMenus();
        docInsert(type, at);
      });
    });
    setTimeout(() => doc.addEventListener('click', event => { if (!event.target.closest('.aa-doc-menu')) docCloseFrameMenus(); }, { once: true }), 0);
    setTimeout(() => doc.addEventListener('scroll', docCloseFrameMenus, { once: true }), 0);
  };

  /* --- iframe wiring ------------------------------------------------ */
  const docWireFrame = () => {
    const doc = docFrameDoc(); if (!doc || !doc.body) return;
    doc.body.classList.add('aa-doc-frame');
    if (currentPage()?.is_home) { docHydrateHome(doc); docWireHomeHeading(doc); }

    doc.addEventListener('click', event => {
      const target = event.target.nodeType === 1 ? event.target : event.target.parentElement;
      if (!target) return;
      const action = target.closest('[data-doc-act]');
      if (action) {
        event.preventDefault();
        event.stopPropagation();
        const wrap = action.closest('[data-doc-block]');
        const index = wrap ? Number(wrap.dataset.docBlock) : -1;
        if (action.dataset.docAct === 'add-end') { docOpenFrameMenu(action, activeBlocks.length); return; }
        if (action.dataset.docAct === 'insert') { docOpenFrameMenu(action, index + 1); return; }
        if (action.dataset.docAct === 'up') { docMove(index, index - 1); return; }
        if (action.dataset.docAct === 'down') { docMove(index, index + 1); return; }
        if (action.dataset.docAct === 'dup') { docDuplicate(index); return; }
        if (action.dataset.docAct === 'del') { docRemove(index); return; }

        return;
      }
      if (target.closest('.aa-doc-menu')) return;
      const chromeTool = target.closest('[data-doc-card-hide],[data-doc-card-move],[data-doc-side-hide],[data-doc-side-move],[data-doc-nav-hide],[data-doc-nav-move],[data-doc-banner-hide],[data-doc-banner-show],[data-doc-banner-design],[data-doc-side-add],[data-doc-nav-add],[data-doc-footer-remove],[data-doc-footer-add]');
      if (chromeTool) {
        event.preventDefault(); event.stopPropagation();
        docChromeAction(chromeTool);
        return;
      }
      const card = target.closest('[data-doc-card]');
      if (card) {
        event.preventDefault();
        docSelectCard(card.dataset.docCard);
        docSaveSelection();
        return;
      }
      const navLink = target.closest('[data-doc-nav]');
      const sideLink = target.closest('[data-doc-side]');
      if (navLink && target.closest('[contenteditable="true"]')) { event.preventDefault(); docSelectRegion('nav', navLink.dataset.docNav); docSaveSelection(); return; }
      if (sideLink && target.closest('[contenteditable="true"]')) { event.preventDefault(); docSelectRegion('sidebar', sideLink.dataset.docSide); docSaveSelection(); return; }
      if (target.closest('[data-doc-footer-label][contenteditable="true"]')) { event.preventDefault(); docSelectRegion('footer'); docSaveSelection(); return; }
      const region = target.closest('[data-doc-region]');
      if (region && !target.closest('[contenteditable="true"]')) {
        event.preventDefault();
        docSelectRegion(region.dataset.docRegion, navLink?.dataset.docNav || sideLink?.dataset.docSide || '');
        return;
      }
      const anchor = target.closest('a');
      if (anchor) {
        event.preventDefault();
        const htmlBox = anchor.closest('[data-doc-html]');
        if (htmlBox) {
          docFocusLink = [...htmlBox.querySelectorAll('a')].indexOf(anchor);
          setTimeout(() => {
            if (docFocusLink < 0) return;
            const field = $('sbDocPanel')?.querySelector('[data-html-link-href="' + docFocusLink + '"]');
            if (field) { field.focus(); field.select(); }
            docFocusLink = -1;
          }, 0);
        }
      }
      const wrap = target.closest('[data-doc-block]');
      if (wrap) { docSetSelection(Number(wrap.dataset.docBlock)); docSaveSelection(); return; }
      docRegion = '';
      docCardSlug = '';
      docSetSelection(-1);
      docPaintSelection();
      docRenderPanel();
    }, true);

    doc.addEventListener('input', event => {
      const element = event.target.closest?.('[contenteditable="true"]');
      if (!element) return;
      docApplyLiveEdit(element);
      markDirty();
      docScheduleRecord();
      docUpdateStatus();
      docScheduleOutline();
      docMeasureSoon();
    }, true);

    doc.addEventListener('keydown', docFrameKeydown);
    doc.addEventListener('selectionchange', () => {
      docSaveSelection();
      const index = docBlockFromSelection();
      if (index !== docSelected) docSetSelection(index);
      docPaintSelection();
      docRefreshToolbar();
    });
    doc.addEventListener('mouseup', docSaveSelection);
    doc.addEventListener('keyup', docSaveSelection);

    doc.addEventListener('dragstart', event => {
      const grip = event.target.closest?.('.aa-doc-grip');
      if (!grip) return;
      const wrap = grip.closest('[data-doc-block]');
      docDragFrom = wrap ? Number(wrap.dataset.docBlock) : -1;
      wrap?.classList.add('is-dragging');
      if (event.dataTransfer) { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(docDragFrom)); }
    });
    doc.addEventListener('dragend', () => {
      docDragFrom = -1;
      doc.querySelectorAll('.is-dragging,.is-over').forEach(node => node.classList.remove('is-dragging', 'is-over'));
    });
    doc.addEventListener('dragover', event => {
      if (docDragFrom < 0) return;
      const wrap = event.target.closest?.('[data-doc-block]');
      if (!wrap) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
      doc.querySelectorAll('.is-over').forEach(node => node.classList.remove('is-over'));
      wrap.classList.add('is-over');
    });
    doc.addEventListener('dragleave', event => {
      const wrap = event.target.closest?.('[data-doc-block]');
      wrap?.classList.remove('is-over');
    });
    doc.addEventListener('drop', event => {
      if (docDragFrom < 0) return;
      const wrap = event.target.closest?.('[data-doc-block]');
      if (!wrap) return;
      event.preventDefault();
      event.stopPropagation();
      const from = docDragFrom;
      const rect = wrap.getBoundingClientRect();
      const after = event.clientY > rect.top + rect.height / 2;
      let to = Number(wrap.dataset.docBlock) + (after ? 1 : 0);
      if (from < to) to -= 1;
      docDragFrom = -1;
      doc.querySelectorAll('.is-dragging,.is-over').forEach(node => node.classList.remove('is-dragging', 'is-over'));
      docMove(from, to);
    });

    doc.querySelectorAll('img').forEach(image => image.addEventListener('load', docMeasure));
    docMeasure();
  };

  const docFrameKeydown = event => {
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (mod && key === 's') { event.preventDefault(); saveDocument(false); return; }
    if (mod && key === 'k') { event.preventDefault(); docLink(); return; }
    if (mod && key === 'z' && !event.shiftKey) { event.preventDefault(); docUndo(); return; }
    if (mod && (key === 'y' || (key === 'z' && event.shiftKey))) { event.preventDefault(); docRedo(); return; }
    if (mod && event.shiftKey && key === 'd') { event.preventDefault(); if (docSelected >= 0) docDuplicate(docSelected); return; }
    if (event.altKey && (key === 'arrowup' || key === 'arrowdown')) {
      event.preventDefault();
      const index = docSelected >= 0 ? docSelected : docBlockFromSelection();
      if (index < 0) return;
      if (key === 'arrowup') { if (index > 0) docSelected = index; docMove(index, index - 1); }
      else { if (index < activeBlocks.length - 1) docSelected = index; docMove(index, index + 1); }
      return;
    }
    if (key === 'escape') {
      event.preventDefault();
      if (docFrameDoc()?.querySelector('.aa-doc-menu')) { docCloseFrameMenus(); return; }
      closeDocumentEditor();
    }
  };

  /* --- lifecycle ---------------------------------------------------- */
  const renderDocumentEditor = () => {
    if (!docMode) return;
    const page = currentPage();
    if (!page) { closeDocumentEditor(); return; }
    if (docHistorySlug !== activeSlug || !docHistory.stack.length) docResetHistory();
    docRenderChrome();
    docRenderPage();
  };
  const openDocumentEditor = () => {
    if (!currentPage() || settingsMode) { status('Choose a page before opening the document editor.', true); return; }
    syncInlineEdits();
    docMode = true;
    docSelected = -1;
    docRegion = '';
    docCardSlug = '';
    docCaret = null;
    docSearchTerm = '';
    const search = $('sbDocSearch'); if (search) search.value = '';
    document.body.classList.add('sb-doc-mode');
    const editor = $('sbDocEditor');
    if (editor) { editor.hidden = false; editor.removeAttribute('aria-hidden'); }
    docResetHistory();
    docCaptureBase();
    docRenderChrome();
    docRenderPage();
    docApplyZoom();
    docCloseInsertMenu();
    docCloseDialog(null);
    docCloseVersions();
    docNotice('');
  };
  const closeDocumentEditor = () => {
    if (!docMode) return;
    syncDocEdits();
    docMode = false;
    docRegion = '';
    docCardSlug = '';
    docCaret = null;
    docCloseFrameMenus();
    docCloseInsertMenu();
    docCloseDialog(null);
    docCloseVersions();
    document.body.classList.remove('sb-doc-mode');
    const editor = $('sbDocEditor');
    if (editor) { editor.hidden = true; editor.setAttribute('aria-hidden', 'true'); }
    renderPreview();
    renderInspector();
    updatePageHead();
  };
  const saveDocument = async publish => {
    if (!currentPage()) return;
    const state = $('sbDocSaveState');
    if (state) { state.textContent = publish ? 'Publishing…' : 'Saving…'; state.classList.remove('is-dirty'); }
    const done = await docSaveAll(publish);
    if (!docMode) return;
    docNotice(done ? (publish ? 'Published. The live site is up to date.' : 'Draft saved.') : ($('sbStatus')?.textContent || 'Could not save every change.'), !done);
    docUpdateStatus();
    if ($('sbDocHistoryView') && !$('sbDocHistoryView').hidden) docLoadVersions();
  };

  const docGlobalKeydown = event => {
    if (!docMode) return;
    const dialog = $('sbDocDialog');
    if (dialog && !dialog.hidden) {
      if (event.key === 'Escape') { event.preventDefault(); docCloseDialog(null); }
      return;
    }
    const historyView = $('sbDocHistoryView');
    if (historyView && !historyView.hidden) {
      if (event.key === 'Escape') { event.preventDefault(); docCloseVersions(); }
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      const menu = $('sbDocInsertMenu');
      if (menu && !menu.hidden) { docCloseInsertMenu(); return; }
      closeDocumentEditor();
      return;
    }
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName || '')) return;
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (mod && key === 's') { event.preventDefault(); saveDocument(false); return; }
    if (mod && key === 'z' && !event.shiftKey) { event.preventDefault(); docUndo(); return; }
    if (mod && (key === 'y' || (key === 'z' && event.shiftKey))) { event.preventDefault(); docRedo(); return; }
    if (mod && key === 'k') { event.preventDefault(); docLink(); return; }
  };

  const wireDocEditor = () => {
    if (docToolbarWired) return;
    docToolbarWired = true;
    const editor = $('sbDocEditor'); if (!editor) return;
    editor.addEventListener('mousedown', event => {
      if (event.target.closest('select,input,textarea')) return;
      if (event.target.closest('button')) event.preventDefault();
    });
    editor.addEventListener('click', event => {
      const tab = event.target.closest('[data-doc-tab]');
      if (tab) { docSetTab(tab.dataset.docTab); return; }
      const variant = event.target.closest('[data-doc-variant]');
      if (variant) { docSetTheme('banner_variant', variant.dataset.docVariant); return; }
      const toggle = event.target.closest('[data-doc-toggle]');
      if (toggle) { docToggleTheme(toggle.dataset.docToggle); return; }
      const pageToggle = event.target.closest('[data-doc-pagetoggle]');
      if (pageToggle) { docTogglePage(pageToggle.dataset.docPagetoggle); return; }
      const pageAction = event.target.closest('[data-doc-pageaction]');
      if (pageAction) { docPageAction(pageAction.dataset.docPageaction); return; }
      const zoomButton = event.target.closest('[data-doc-zoom]');
      if (zoomButton) { docZoomStep(zoomButton.dataset.docZoom); return; }
      if (event.target.closest('[data-doc-site-settings]')) { docSelectRegion('settings'); return; }
      const openLink = event.target.closest('[data-doc-open-link]');
      if (openLink) { if (!openLink.disabled) docOpenLinked(openLink.dataset.docOpenLink); return; }
      const command = event.target.closest('[data-doc-command]');
      if (command) { docCommand(command.dataset.docCommand); return; }
      const align = event.target.closest('[data-doc-align]');
      if (align) { docExec({ left: 'justifyLeft', center: 'justifyCenter', right: 'justifyRight', justify: 'justifyFull' }[align.dataset.docAlign]); return; }
      const list = event.target.closest('[data-doc-list]');
      if (list) { docExec(list.dataset.docList === 'ordered' ? 'insertOrderedList' : 'insertUnorderedList'); return; }
      if (event.target.closest('[data-doc-link]')) { docLink(); return; }
      const color = event.target.closest('[data-doc-color]');
      if (color) { docExec('foreColor', color.dataset.docColor); return; }
      const blockAction = event.target.closest('[data-doc-block-action]');
      if (blockAction) { docBlockAction(blockAction.dataset.docBlockAction); return; }
      if (event.target.closest('#sbDocInsertBtn')) { docToggleInsertMenu(); return; }
      const insert = event.target.closest('[data-doc-insert]');
      if (insert) { docInsert(insert.dataset.docInsert, docInsertAt); docCloseInsertMenu(); return; }
      if (event.target.closest('#sbDocAddSection')) { docShowInsertMenu($('sbDocAddSection'), activeBlocks.length); return; }
      const open = event.target.closest('[data-doc-open]');
      if (open) { if (open.dataset.docOpen !== activeSlug) navigateTo(open.dataset.docOpen); return; }
      const goto = event.target.closest('[data-doc-goto]');
      if (goto) {
        const index = Number(goto.dataset.docGoto);
        docSetSelection(index);
        if (index >= 0) docScrollToBlock(index, true);
        else $('sbDocStage')?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (event.target.closest('#sbDocDialogCancel')) { docCloseDialog(null); return; }
    });
    $('sbDocStyle')?.addEventListener('change', event => { docExec('formatBlock', '<' + event.target.value + '>'); docFrameWin()?.focus(); });
    $('sbDocSearch')?.addEventListener('input', event => { docSearchTerm = event.target.value || ''; docRenderDocs(); });
    editor.addEventListener('change', event => {
      const color = event.target.closest('[data-doc-theme-color]');
      if (color) { docSetTheme(color.dataset.docThemeColor, color.value); return; }
      const pageInput = event.target.closest('[data-doc-pageinput]');
      if (pageInput) docCommitPageField(pageInput.dataset.docPageinput, pageInput.value);
    });
    editor.addEventListener('input', event => {
      const pageInput = event.target.closest('[data-doc-pageinput]');
      if (!pageInput) return;
      const page = currentPage(); if (!page) return;
      page[pageInput.dataset.docPageinput] = pageInput.value;
      markDirty();
      docScheduleRecord();
    });
    $('sbDocDialogForm')?.addEventListener('submit', event => {
      event.preventDefault();
      const values = {};
      event.currentTarget.querySelectorAll('[data-dialog-field]').forEach(input => { values[input.dataset.dialogField] = input.value.trim(); });
      docCloseDialog(values);
    });
    document.addEventListener('keydown', docGlobalKeydown);
    document.addEventListener('click', event => {
      if (!event.target.closest('#sbDocInsertMenu') && !event.target.closest('#sbDocInsertBtn') && !event.target.closest('#sbDocAddSection')) docCloseInsertMenu();
    });
    window.addEventListener('resize', () => { if (docMode) docApplyZoom(); });
  };


  /* --- design, pages and chrome panels -------------------------------- */
  const docSetTab = name => {
    docTab = name;
    document.querySelectorAll('#sbDocEditor [data-doc-tab]').forEach(button => {
      const on = button.dataset.docTab === name;
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-selected', String(on));
    });
    document.querySelectorAll('#sbDocEditor [data-doc-tab-panel]').forEach(panel => { panel.hidden = panel.dataset.docTabPanel !== name; });
    docSyncRibbon();
  };
  const docSyncRibbon = () => {
    const page = currentPage(), theme = docTheme();
    const setValue = (selector, value) => { const input = document.querySelector(selector); if (input && document.activeElement !== input) input.value = value; };
    setValue('#sbDocPageTitle', page?.title || '');
    setValue('#sbDocPageSummary', page?.summary || '');
    setValue('#sbDocPageNav', page?.nav_label || '');
    document.querySelectorAll('#sbDocEditor [data-doc-variant]').forEach(button => {
      const on = button.dataset.docVariant === normalizeBannerVariant(theme.banner_variant);
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', String(on));
    });
    document.querySelectorAll('#sbDocEditor [data-doc-theme-color]').forEach(input => {
      if (document.activeElement !== input) input.value = hexColor(theme[input.dataset.docThemeColor], '#ffffff');
    });
    document.querySelectorAll('#sbDocEditor [data-doc-toggle]').forEach(button => {
      const key = button.dataset.docToggle;
      const on = key === 'show_page_sidebar' ? theme.show_page_sidebar !== false : key === 'scroll_sections' ? theme.scroll_sections !== false : key === 'hide_banner' ? theme.hide_banner === true : theme[key] === true;
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', String(on));
    });
    document.querySelectorAll('#sbDocEditor [data-doc-pagetoggle]').forEach(button => {
      const key = button.dataset.docPagetoggle;
      const on = key === 'published' ? !!page?.published : key === 'show_in_nav' ? !!page?.show_in_nav : !!page?.show_home_card;
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', String(on));
    });
    const position = $('sbDocPagePos');
    if (position) { const rows = docPageRows(); position.textContent = 'Page ' + (Math.max(0, rows.findIndex(row => row.page.slug === activeSlug)) + 1) + ' of ' + (rows.length || pages.length); }
  };
  const docSetTheme = (key, value) => {
    const target = siteSettings();
    target.theme = Object.assign({}, defaultSettings().theme, target.theme || {});
    target.theme[key] = value;
    markDirty();
    docRecord('Changed ' + key.replace(/_/g, ' '));
    docRenderPage();
    docRenderPanel();
    docSyncRibbon();
    docUpdateStatus();
  };
  const docToggleTheme = key => {
    const theme = docTheme();
    const on = key === 'show_page_sidebar' ? theme.show_page_sidebar !== false : key === 'scroll_sections' ? theme.scroll_sections !== false : theme[key] === true;
    docSetTheme(key, !on);
  };
  const docTogglePage = key => {
    const page = currentPage(); if (!page) return;
    if (key === 'published') page.published = !page.published;
    else if (key === 'show_in_nav') page.show_in_nav = !page.show_in_nav;
    else page.show_home_card = !page.show_home_card;
    markDirty();
    docRecord('Changed page visibility');
    docRenderPage();
    docRenderDocs();
    docSyncRibbon();
    docUpdateStatus();
    docNotice(key === 'show_home_card' ? (page.show_home_card ? 'This page is now a home page card.' : 'Card removed from the home page.') : key === 'show_in_nav' ? (page.show_in_nav ? 'Added to the top navigation.' : 'Removed from the top navigation.') : (page.published ? 'Page published.' : 'Page moved to drafts.'));
  };
  const docCommitPageField = (field, value) => {
    const page = currentPage(); if (!page) return;
    page[field] = value;
    markDirty();
    docRecord('Changed the page ' + field.replace(/_/g, ' '));
    docRenderPage();
    docRenderDocs();
    docRenderOutline();
    docSyncRibbon();
    docUpdateStatus();
  };
  const docZoomStep = step => {
    const stage = $('sbDocStage'); if (!stage) return;
    const fit = Math.max(0.35, Math.min(1, (stage.clientWidth - 60) / 1180));
    const current = docZoom === 'fit' ? fit : Number(docZoom) || 1;
    if (step === 'fit') docZoom = 'fit';
    else docZoom = String(Math.round(Math.max(0.35, Math.min(1.6, current + (step === 'in' ? 0.1 : -0.1))) * 100) / 100);
    docApplyZoom();
  };
  const docEditPage = (slug, mutate, label) => {
    const target = docPageBySlug(slug); if (!target) return;
    mutate(target);
    markDirty();
    docRecord(label);
    docRenderPage();
    docRenderDocs();
    docRenderOutline();
    docRenderPanel();
    docSyncRibbon();
    docUpdateStatus();
  };
  const docMoveCard = (slug, delta) => {
    const list = homeCardPages();
    const from = list.findIndex(page => page.slug === slug), to = from + delta;
    if (from < 0 || to < 0 || to >= list.length) { docNotice('That card is already at the edge of the grid.', true); return; }
    const orders = list.map(page => Number(page.page_order) || 0);
    list.splice(to, 0, list.splice(from, 1)[0]);
    list.forEach((page, index) => { page.page_order = orders[index]; });
    markDirty();
    docRecord('Reordered home cards');
    docRenderPage();
    docRenderDocs();
    docRenderPanel();
    docUpdateStatus();
  };
  const docMovePageWithin = (slug, delta, filter) => {
    const list = pages.filter(filter).sort(order);
    const from = list.findIndex(page => page.slug === slug), to = from + delta;
    if (from < 0 || to < 0 || to >= list.length) { docNotice('That page is already at the edge.', true); return; }
    const orders = list.map(page => Number(page.page_order) || 0);
    list.splice(to, 0, list.splice(from, 1)[0]);
    list.forEach((page, index) => { page.page_order = orders[index]; });
    markDirty();
    docRecord('Reordered pages');
    docRenderPage();
    docRenderDocs();
    docRenderOutline();
    docRenderPanel();
    docUpdateStatus();
  };
  const docNewPage = parent => {
    syncDocEdits();
    docTab = 'page';
    startDraft(parent || null, !!parent);
    docSetTab('page');
    setTimeout(() => { const input = $('sbDocPageTitle'); if (input) { input.focus(); input.select(); } }, 40);
  };
  const docPageAction = action => {
    const page = currentPage(); if (!page) return;
    if (action === 'new') { docNewPage(null); return; }
    if (action === 'newchild') { docNewPage(page.is_home ? null : docRootSlug(page)); return; }
    if (action === 'delete') { deleteActivePage(); return; }
    if (action === 'up' || action === 'down') docMovePageWithin(activeSlug, action === 'up' ? -1 : 1, candidate => (candidate.parent_slug || null) === (page.parent_slug || null) && !candidate.is_home);
  };

  const docChromeAction = element => {
    const dataset = element.dataset;
    if (dataset.docCardHide !== undefined) {
      const slug = element.closest('[data-doc-card]')?.dataset.docCard;
      docEditPage(slug, page => { page.show_home_card = false; }, 'Removed a home card');
      docNotice('Card removed from the home page. Press Ctrl+Z to undo.');
      return;
    }
    if (dataset.docCardMove !== undefined) {
      docMoveCard(element.closest('[data-doc-card]')?.dataset.docCard, Number(dataset.docCardMove));
      return;
    }
    if (dataset.docNavHide !== undefined) {
      docEditPage(element.closest('[data-doc-nav]')?.dataset.docNav, page => { page.show_in_nav = false; }, 'Removed a navigation link');
      docNotice('Removed from the top navigation. Press Ctrl+Z to undo.');
      return;
    }
    if (dataset.docNavMove !== undefined) {
      docMovePageWithin(element.closest('[data-doc-nav]')?.dataset.docNav, Number(dataset.docNavMove), page => !page.parent_slug && !page.is_home && page.show_in_nav);
      return;
    }
    if (dataset.docSideMove !== undefined) {
      const page = currentPage();
      docMovePageWithin(element.closest('[data-doc-side]')?.dataset.docSide, Number(dataset.docSideMove), candidate => candidate.parent_slug === docRootSlug(page));
      return;
    }
    if (dataset.docSideHide !== undefined) {
      const slug = element.closest('[data-doc-side]')?.dataset.docSide;
      if (slug === activeSlug) { docNotice('Move the page you are editing with Page ▸ Published instead.', true); return; }
      docEditPage(slug, page => { page.published = false; }, 'Removed a sidebar page');
      docNotice('Page moved to drafts. Press Ctrl+Z to undo.');
      return;
    }
    if (dataset.docSideAdd !== undefined) { docNewPage(docRootSlug(currentPage())); return; }
    if (dataset.docNavAdd !== undefined) { docNewPage(null); return; }
    if (dataset.docBannerHide !== undefined) { docSetTheme('hide_banner', docTheme().hide_banner !== true); return; }
    if (dataset.docBannerShow !== undefined) { docSetTheme('hide_banner', false); return; }
    if (dataset.docBannerDesign !== undefined) { docSetTab('design'); docSelectRegion('banner'); return; }
    if (dataset.docFooterRemove !== undefined) {
      const target = siteSettings();
      if (!Array.isArray(target.footer_links)) return;
      target.footer_links.splice(Number(dataset.docFooterRemove), 1);
      markDirty(); docRecord('Removed a footer link'); docRenderPage(); docRenderPanel(); docUpdateStatus();
      return;
    }
    if (dataset.docFooterAdd !== undefined) {
      docOpenDialog('Add a footer link', [{ key: 'label', label: 'Label', placeholder: 'Faculty resources' }, { key: 'url', label: 'Link address', placeholder: 'https:// or #/page' }], 'Add link').then(values => {
        if (!values) return;
        const target = siteSettings();
        if (!Array.isArray(target.footer_links)) target.footer_links = [];
        target.footer_links.push({ label: values.label || 'New link', url: cleanUrl(values.url) || '' });
        markDirty(); docRecord('Added a footer link'); docRenderPage(); docRenderPanel(); docUpdateStatus();
      });
    }
  };

  const docMetaKey = page => page.slug + '|' + JSON.stringify(docPageMetaOf(page));
  const docSettingsComparable = () => { const row = settingsRowFrom(siteSettings()); delete row.updated_by; delete row.updated_at; return JSON.stringify(row); };
  const docCaptureBase = () => { docBasePages = pages.map(docMetaKey).join('\n'); docBaseSettings = docSettingsComparable(); docTouchedPages.clear(); };
  const docSaveAll = async publish => {
    const page = currentPage(); if (!page) return false;
    syncDocEdits();
    const base = new Map(docBasePages.split('\n').filter(Boolean).map(line => { const cut = line.indexOf('|'); return [line.slice(0, cut), line.slice(cut + 1)]; }));
    const others = pages.filter(candidate => candidate !== page && candidate.slug && (base.get(candidate.slug) !== JSON.stringify(docPageMetaOf(candidate)) || docTouchedPages.has(candidate.slug)));
    const settingsChanged = docSettingsComparable() !== docBaseSettings;
    for (const other of others) {
      const { error } = await sb.from('aa_site_pages').update(pageRowFrom(other, other.slug)).eq('slug', other.slug);
      if (error) { status('Could not save “' + (other.title || other.slug) + '”: ' + error.message, true); return false; }
    }
    if (!(await savePage(publish))) return false;
    if (settingsChanged) await saveSettings();
    docCaptureBase();
    return true;
  };

  const docBannerPanel = box => {
    const s = siteSettings(), theme = docTheme();
    const hidden = theme.hide_banner === true;
    box.innerHTML = `${docPanelHead('Site banner', 'Header and banner')}<div class="doc-panel-body"><p class="doc-hint">The banner and header appear on every page. These changes are site-wide and save with Publish.</p><div class="doc-variant-grid">${bannerVariants.map(v => `<button type="button" class="doc-variant-btn${theme.banner_variant === v.value ? ' is-active' : ''}" data-panel-variant="${v.value}" aria-pressed="${theme.banner_variant === v.value}"><span class="doc-variant-thumb doc-variant-${v.value}"${bannerThumbStyle(v.value)}>${bannerThumb(v.value)}</span><strong>${esc(v.label)}</strong></button>`).join('')}</div><label class="doc-field"><span>Small label</span><input data-banner-field="hero_eyebrow" value="${esc(s.hero_eyebrow || '')}"></label><label class="doc-field"><span>Banner title</span><input data-banner-field="hero_title" value="${esc(s.hero_title || '')}"></label><label class="doc-field"><span>Banner description</span><textarea rows="3" data-banner-field="hero_description">${esc(s.hero_description || '')}</textarea></label><label class="doc-field"><span>Background image</span><input data-banner-field="hero_image_url" value="${esc(s.hero_image_url || '')}" placeholder="https://…"></label><label class="doc-field"><span>Logo image</span><input data-banner-field="logo_url" value="${esc(s.logo_url || '')}" placeholder="https://…"></label><div class="doc-panel-checks">${[['compact_banner', 'Compact banner'], ['hide_banner_college_name', 'Hide the college name text'], ['hide_banner_logo', 'Hide the logo'], ['hide_banner_title', 'Hide the page title']].map(([key, label]) => `<label><input type="checkbox" data-banner-toggle="${key}"${theme[key] === true ? ' checked' : ''}> ${label}</label>`).join('')}</div><button type="button" class="doc-wide-btn" data-banner-hide>${hidden ? 'Put the banner back' : 'Remove the banner from every page'}</button><button type="button" class="doc-wide-btn" data-doc-site-settings>Site settings</button></div>`;
    box.querySelectorAll('[data-banner-field]').forEach(input => {
      const key = input.dataset.bannerField;
      const apply = () => { const target = siteSettings(); target[key] = input.value; markDirty(); };
      input.addEventListener('input', apply);
      input.addEventListener('change', () => { apply(); docRecord('Changed the banner'); docRenderPage(); docUpdateStatus(); });
    });
    box.querySelectorAll('[data-banner-toggle]').forEach(input => input.addEventListener('change', () => docSetTheme(input.dataset.bannerToggle, input.checked)));
    box.querySelectorAll('[data-panel-variant]').forEach(button => button.addEventListener('click', () => docSetTheme('banner_variant', button.dataset.panelVariant)));
    box.querySelector('[data-banner-hide]')?.addEventListener('click', () => docSetTheme('hide_banner', docTheme().hide_banner !== true));

  };

  const docNavPanel = box => {
    const roots = pages.filter(page => !page.parent_slug && !page.is_home).sort(order);
    const rows = roots.map((page, index) => `<div class="doc-item"><div class="doc-item-head"><span>${esc(page.nav_label || page.title)}</span><span class="doc-item-btns">${docJumpButton(pageRoute(page))}<button type="button" data-panel-nav-up="${esc(page.slug)}"${index === 0 ? ' disabled' : ''}>↑</button><button type="button" data-panel-nav-down="${esc(page.slug)}"${index === roots.length - 1 ? ' disabled' : ''}>↓</button><button type="button" class="del" data-panel-nav-hide="${esc(page.slug)}" title="Remove from the top navigation">×</button></span></div><label class="doc-field"><span>Navigation label</span><input data-panel-nav-label="${esc(page.slug)}" value="${esc(page.nav_label || page.title)}"></label><label class="doc-checkbox"><input type="checkbox" data-panel-nav-show="${esc(page.slug)}"${page.show_in_nav ? ' checked' : ''}> Show in the top navigation</label></div>`).join('');
    box.innerHTML = `${docPanelHead('Header', 'Top navigation')}<div class="doc-panel-body"><p class="doc-hint">The links across the top of every page. Rename them here, reorder them, or turn them off. The home page hides the whole bar while “Home nav” is off in Design.</p>${rows || '<p class="doc-hint">No top-level pages yet.</p>'}<button type="button" class="doc-wide-btn" data-doc-newpage>+ Add a page to the navigation</button></div>`;
    box.querySelectorAll('[data-panel-nav-label]').forEach(input => {
      const slug = input.dataset.panelNavLabel;
      const apply = () => { const target = docPageBySlug(slug); if (target) { target.nav_label = input.value; markDirty(); } };
      input.addEventListener('input', apply);
      input.addEventListener('change', () => { apply(); docRecord('Renamed a navigation link'); docRenderPage(); docRenderPanel(); });
    });
    box.querySelectorAll('[data-panel-nav-show]').forEach(input => input.addEventListener('change', () => docEditPage(input.dataset.panelNavShow, page => { page.show_in_nav = input.checked; }, 'Changed navigation visibility')));
    box.querySelectorAll('[data-panel-nav-up],[data-panel-nav-down]').forEach(button => button.addEventListener('click', () => {
      const slug = button.dataset.panelNavUp || button.dataset.panelNavDown;
      docMovePageWithin(slug, button.dataset.panelNavUp ? -1 : 1, page => !page.parent_slug && !page.is_home && page.show_in_nav);
    }));
    box.querySelectorAll('[data-panel-nav-hide]').forEach(button => button.addEventListener('click', () => docEditPage(button.dataset.panelNavHide, page => { page.show_in_nav = false; }, 'Removed a navigation link')));
    box.querySelector('[data-doc-newpage]')?.addEventListener('click', () => docNewPage(null));
  };

  const docSidebarPanel = box => {
    const page = currentPage(), rootSlug = docRootSlug(page);
    const root = docPageBySlug(rootSlug);
    const children = pages.filter(candidate => candidate.parent_slug === rootSlug).sort(order);
    const items = [...(root ? [root] : []), ...children];
    const rows = items.map((item, index) => `<div class="doc-item"><div class="doc-item-head"><span>${index === 0 ? 'Section page' : 'Page ' + index}${item.published ? '' : ' · draft'}</span><span class="doc-item-btns">${docJumpButton(pageRoute(item))}<button type="button" data-panel-side-up="${esc(item.slug)}"${index < 2 ? ' disabled' : ''}>↑</button><button type="button" data-panel-side-down="${esc(item.slug)}"${index === 0 || index === items.length - 1 ? ' disabled' : ''}>↓</button><button type="button" class="del" data-panel-side-hide="${esc(item.slug)}" title="Move this page to drafts">×</button></span></div><label class="doc-field"><span>Sidebar label</span><input data-panel-side-label="${esc(item.slug)}" value="${esc(item.nav_label || item.title)}"></label><label class="doc-checkbox"><input type="checkbox" data-panel-side-published="${esc(item.slug)}"${item.published ? ' checked' : ''}> Published on the public site</label></div>`).join('');
    box.innerHTML = `${docPanelHead('Page sidebar', (root?.nav_label || root?.title || 'Section') + ' links')}<div class="doc-panel-body"><p class="doc-hint">This sidebar lists the section page and everything inside it. Rename or reorder the links; removing a page moves it to drafts so it leaves the public site.</p>${rows || '<p class="doc-hint">This section has no pages.</p>'}<button type="button" class="doc-wide-btn" data-doc-side-add-new>+ Add a page to this section</button></div>`;
    box.querySelectorAll('[data-panel-side-label]').forEach(input => {
      const slug = input.dataset.panelSideLabel;
      const apply = () => { const target = docPageBySlug(slug); if (target) { target.nav_label = input.value; markDirty(); } };
      input.addEventListener('input', apply);
      input.addEventListener('change', () => { apply(); docRecord('Renamed a sidebar link'); docRenderPage(); docRenderPanel(); });
    });
    box.querySelectorAll('[data-panel-side-published]').forEach(input => input.addEventListener('change', () => docEditPage(input.dataset.panelSidePublished, target => { target.published = input.checked; }, 'Changed page status')));
    box.querySelectorAll('[data-panel-side-up],[data-panel-side-down]').forEach(button => button.addEventListener('click', () => {
      const slug = button.dataset.panelSideUp || button.dataset.panelSideDown;
      docMovePageWithin(slug, button.dataset.panelSideUp ? -1 : 1, candidate => candidate.parent_slug === rootSlug);
    }));
    box.querySelectorAll('[data-panel-side-hide]').forEach(button => button.addEventListener('click', () => {
      const slug = button.dataset.panelSideHide;
      if (slug === activeSlug) { docNotice('Move the page you are editing with Page ▸ Published instead.', true); return; }
      docEditPage(slug, target => { target.published = false; }, 'Removed a sidebar page');
    }));
    box.querySelector('[data-doc-side-add-new]')?.addEventListener('click', () => docNewPage(rootSlug));
  };

  const docFooterPanel = box => {
    const s = siteSettings();
    if (!Array.isArray(s.footer_links)) s.footer_links = [];
    const rows = s.footer_links.map((item, index) => `<div class="doc-item"><div class="doc-item-head"><span>Link ${index + 1}</span><span class="doc-item-btns">${docJumpButton(item.url)}<button type="button" data-panel-footer-up="${index}"${index === 0 ? ' disabled' : ''}>↑</button><button type="button" data-panel-footer-down="${index}"${index === s.footer_links.length - 1 ? ' disabled' : ''}>↓</button><button type="button" class="del" data-panel-footer-remove="${index}" title="Remove this link">×</button></span></div><label class="doc-field"><span>Label</span><input data-panel-footer-label="${index}" value="${esc(item.label || '')}"></label><label class="doc-field"><span>Link address</span><input data-panel-footer-url="${index}" value="${esc(item.url || '')}" placeholder="https:// or #/page"></label></div>`).join('');
    box.innerHTML = `${docPanelHead('Site footer', 'Footer')}<div class="doc-panel-body"><label class="doc-field"><span>Footer name</span><input data-footer-setting="footer_name" value="${esc(s.footer_name || '')}"></label><label class="doc-field"><span>Footer label</span><input data-footer-setting="footer_label" value="${esc(s.footer_label || '')}"></label><p class="doc-hint">Footer links appear across the bottom of every page.</p>${rows || '<p class="doc-hint">No footer links yet.</p>'}<button type="button" class="doc-wide-btn" data-panel-footer-add>+ Add a footer link</button></div>`;
    box.querySelectorAll('[data-footer-setting]').forEach(input => {
      const key = input.dataset.footerSetting;
      const apply = () => { const target = siteSettings(); target[key] = input.value; markDirty(); };
      input.addEventListener('input', apply);
      input.addEventListener('change', () => { apply(); docRecord('Changed the footer'); docRenderPage(); docUpdateStatus(); });
    });
    box.querySelectorAll('[data-panel-footer-label],[data-panel-footer-url]').forEach(input => {
      const index = Number(input.dataset.panelFooterLabel ?? input.dataset.panelFooterUrl);
      const key = input.dataset.panelFooterLabel !== undefined ? 'label' : 'url';
      const apply = () => { const target = siteSettings(); if (!Array.isArray(target.footer_links)) return; target.footer_links[index] = target.footer_links[index] || {}; target.footer_links[index][key] = input.value; markDirty(); };
      input.addEventListener('input', apply);
      input.addEventListener('change', () => { apply(); docRecord('Changed a footer link'); docRenderPage(); docRenderPanel(); });
    });
    const moveLink = (index, delta) => {
      const list = siteSettings().footer_links;
      const to = index + delta;
      if (!Array.isArray(list) || to < 0 || to >= list.length) return;
      list.splice(to, 0, list.splice(index, 1)[0]);
      markDirty(); docRecord('Reordered footer links'); docRenderPage(); docRenderPanel(); docUpdateStatus();
    };
    box.querySelectorAll('[data-panel-footer-up]').forEach(button => button.addEventListener('click', () => moveLink(Number(button.dataset.panelFooterUp), -1)));
    box.querySelectorAll('[data-panel-footer-down]').forEach(button => button.addEventListener('click', () => moveLink(Number(button.dataset.panelFooterDown), 1)));
    box.querySelectorAll('[data-panel-footer-remove]').forEach(button => button.addEventListener('click', () => {
      const list = siteSettings().footer_links;
      if (!Array.isArray(list)) return;
      list.splice(Number(button.dataset.panelFooterRemove), 1);
      markDirty(); docRecord('Removed a footer link'); docRenderPage(); docRenderPanel(); docUpdateStatus();
    }));
    box.querySelector('[data-panel-footer-add]')?.addEventListener('click', () => {
      docOpenDialog('Add a footer link', [{ key: 'label', label: 'Label', placeholder: 'Faculty resources' }, { key: 'url', label: 'Link address', placeholder: 'https:// or #/page' }], 'Add link').then(values => {
        if (!values) return;
        const target = siteSettings();
        if (!Array.isArray(target.footer_links)) target.footer_links = [];
        target.footer_links.push({ label: values.label || 'New link', url: cleanUrl(values.url) || '' });
        markDirty(); docRecord('Added a footer link'); docRenderPage(); docRenderPanel(); docUpdateStatus();
      });
    });
  };

  const docCardPanel = box => {
    const page = docPageBySlug(docCardSlug);
    if (!page) { docRegion = ''; docRenderPanel(); return; }
    const links = Array.isArray(page.home_links) ? page.home_links : [];
    const linkRows = links.map((item, index) => `<div class="doc-item"><div class="doc-item-head"><span>Quick link ${index + 1}</span><span class="doc-item-btns">${docJumpButton(item.url)}<button type="button" class="del" data-card-link-remove="${index}" title="Remove this link">×</button></span></div><label class="doc-field"><span>Label</span><input data-card-link-label="${index}" value="${esc(item.label || '')}"></label><label class="doc-field"><span>Link address</span><input data-card-link-url="${index}" value="${esc(item.url || '')}" placeholder="https:// or #/page"></label></div>`).join('');
    box.innerHTML = `${docPanelHead('Home page card', page.title || page.slug)}<div class="doc-panel-body"><p class="doc-hint">Click the card title or description to type. Both come from this page, so the home page and the page itself stay in sync.</p><label class="doc-field"><span>Card title</span><input data-card-field="title" value="${esc(page.title || '')}"></label><label class="doc-field"><span>Description</span><textarea rows="3" data-card-field="summary">${esc(page.summary || '')}</textarea></label><label class="doc-field"><span>Icon</span><input data-card-field="icon" value="${esc(page.icon || '')}"></label><div class="doc-facts"><div><span>Opens</span><strong>${esc(pageRoute(page))}</strong></div><div><span>Status</span><strong>${page.published ? 'Published' : 'Draft'}</strong></div></div><div class="doc-panel-section"><div class="doc-panel-section-head"><h4>Quick links</h4><span>${links.length}</span></div>${linkRows || '<p class="doc-hint">No quick links yet.</p>'}<button type="button" class="doc-wide-btn" data-card-link-add>+ Add a quick link</button></div><div class="doc-panel-actions"><button type="button" data-card-move="-1">Move left</button><button type="button" data-card-move="1">Move right</button><button type="button" data-card-hide>${page.show_home_card === false ? 'Show this card' : 'Remove this card'}</button><button type="button" data-card-open>Open this page</button></div></div>`;
    box.querySelectorAll('[data-card-field]').forEach(input => {
      const key = input.dataset.cardField;
      const apply = () => { const target = docPageBySlug(docCardSlug); if (target) { target[key] = input.value; markDirty(); } };
      input.addEventListener('input', apply);
      input.addEventListener('change', () => { apply(); docRecord('Changed the card'); docRenderPage(); docRenderPanel(); docUpdateStatus(); });
    });
    box.querySelectorAll('[data-card-link-label],[data-card-link-url]').forEach(input => {
      const index = Number(input.dataset.cardLinkLabel ?? input.dataset.cardLinkUrl);
      const key = input.dataset.cardLinkLabel !== undefined ? 'label' : 'url';
      const apply = () => { const target = docPageBySlug(docCardSlug); if (!target) return; if (!Array.isArray(target.home_links)) target.home_links = []; target.home_links[index] = target.home_links[index] || {}; target.home_links[index][key] = input.value; markDirty(); };
      input.addEventListener('input', apply);
      input.addEventListener('change', () => { apply(); docRecord('Changed a quick link'); docRenderPage(); docRenderPanel(); });
    });
    box.querySelector('[data-card-link-add]')?.addEventListener('click', () => { const target = docPageBySlug(docCardSlug); if (!target) return; if (!Array.isArray(target.home_links)) target.home_links = []; target.home_links.push({ label: 'New link', url: '#/' + target.slug }); markDirty(); docRecord('Added a quick link'); docRenderPage(); docRenderPanel(); });
    box.querySelectorAll('[data-card-link-remove]').forEach(button => button.addEventListener('click', () => { const target = docPageBySlug(docCardSlug); if (!target || !Array.isArray(target.home_links)) return; target.home_links.splice(Number(button.dataset.cardLinkRemove), 1); markDirty(); docRecord('Removed a quick link'); docRenderPage(); docRenderPanel(); }));
    box.querySelector('[data-card-move="-1"]')?.addEventListener('click', () => docMoveCard(docCardSlug, -1));
    box.querySelector('[data-card-move="1"]')?.addEventListener('click', () => docMoveCard(docCardSlug, 1));
    box.querySelector('[data-card-hide]')?.addEventListener('click', () => docEditPage(docCardSlug, target => { target.show_home_card = !target.show_home_card; }, 'Changed home card visibility'));
    box.querySelector('[data-card-open]')?.addEventListener('click', () => { if (docCardSlug !== activeSlug) navigateTo(docCardSlug); });
  };

  const docSettingsPanel = box => {
    const s = siteSettings(), theme = docTheme();
    const scrollbar = scrollbarColorsFor(theme), preset = scrollbarPresetFor(theme);
    const check = (key, label) => `<label class="doc-checkbox"><input type="checkbox" data-site-toggle="${key}"${['show_page_sidebar', 'show_link_columns', 'show_module_cards', 'scroll_sections'].includes(key) ? (theme[key] !== false ? ' checked' : '') : (theme[key] === true ? ' checked' : '')}> ${label}</label>`;
    box.innerHTML = `${docPanelHead('Site-wide', 'Site settings')}<div class="doc-panel-body">
      <p class="doc-hint">These settings apply to every page and save with Save draft or Publish.</p>
      <label class="doc-field"><span>Organization name</span><input data-site-field="organization_name" value="${esc(s.organization_name || '')}"></label>
      <label class="doc-field"><span>Site name</span><input data-site-field="site_name" value="${esc(s.site_name || '')}"></label>
      <div class="doc-panel-section"><div class="doc-panel-section-head"><h4>Colors</h4></div><div class="doc-color-row">${[['navy', 'Navy'], ['blue', 'Blue'], ['gold', 'Gold'], ['gray', 'Gray'], ['page', 'Page'], ['panel', 'Panel']].map(([key, label]) => `<label class="doc-color"><input type="color" data-site-color="${key}" value="${hexColor(theme[key], '#ffffff')}" aria-label="${label} color"><span>${label}</span></label>`).join('')}</div></div>
      <div class="doc-panel-section"><div class="doc-panel-section-head"><h4>Home page</h4></div><div class="doc-panel-checks">${check('home_cards_minimal', 'Short cards — title and description only')}${check('home_cards_colorless', 'Plain cards without color')}${check('hide_home_nav', 'Hide the navigation bar on the home page')}</div></div>
      <div class="doc-panel-section"><div class="doc-panel-section-head"><h4>Pages</h4></div><div class="doc-panel-checks">${check('scroll_sections', 'Show each section’s pages as one scrolling page')}</div><p class="doc-hint">Readers scroll through the whole section and the sidebar follows along.</p></div>
      <div class="doc-panel-section"><div class="doc-panel-section-head"><h4>Repeated page links</h4></div><div class="doc-panel-checks">${check('show_page_sidebar', 'Show the page sidebar')}${check('show_link_columns', 'Show large link-column boxes')}${check('show_module_cards', 'Show small page cards')}</div></div>
      <div class="doc-panel-section"><div class="doc-panel-section-head"><h4>Page scrollbar</h4></div>
        <label class="doc-field"><span>Color combination</span><select data-site-scrollbar-preset>${scrollbarPresets.map(p => `<option value="${p.value}"${preset === p.value ? ' selected' : ''}>${esc(p.label)}</option>`).join('')}<option value="custom"${preset === 'custom' ? ' selected' : ''}>Custom colors</option></select></label>
        <label class="doc-field"><span>Track color</span><input type="color" data-site-scrollbar="scrollbar_track" value="${scrollbar.track}"></label>
        <label class="doc-field"><span>Thumb color</span><input type="color" data-site-scrollbar="scrollbar_thumb" value="${scrollbar.thumb}"></label>
        <label class="doc-field"><span>Thumb on hover</span><input type="color" data-site-scrollbar="scrollbar_thumb_hover" value="${scrollbar.hover}"></label>
        ${check('scrollbar_transparent_track', 'Transparent track background')}
      </div>
    </div>`;
    box.querySelectorAll('[data-site-field]').forEach(input => {
      const key = input.dataset.siteField;
      const write = () => { siteSettings()[key] = input.value; markDirty(); };
      input.addEventListener('input', write);
      input.addEventListener('change', () => { write(); docRecord('Changed the site settings'); docRenderPage(); docUpdateStatus(); });
    });
    box.querySelectorAll('[data-site-color]').forEach(input => input.addEventListener('change', () => docSetTheme(input.dataset.siteColor, input.value)));
    box.querySelectorAll('[data-site-toggle]').forEach(input => input.addEventListener('change', () => docSetTheme(input.dataset.siteToggle, input.checked)));
    box.querySelectorAll('[data-site-scrollbar]').forEach(input => input.addEventListener('change', () => docSetTheme(input.dataset.siteScrollbar, input.value)));
    box.querySelector('[data-site-scrollbar-preset]')?.addEventListener('change', event => {
      const colors = scrollbarPresetColors(event.target.value, docTheme());
      if (!colors) return;
      const target = siteSettings();
      target.theme = Object.assign(defaultSettings().theme, target.theme || {});
      target.theme.scrollbar_track = colors.track;
      target.theme.scrollbar_thumb = colors.thumb;
      target.theme.scrollbar_thumb_hover = colors.hover;
      markDirty(); docRecord('Changed the page scrollbar'); docRenderPage(); docRenderPanel(); docUpdateStatus();
    });
  };

  const moveBlockTo = (from, to) => {
    if (from === to || !activeBlocks[from]) return;
    syncInlineEdits();
    const [block] = activeBlocks.splice(from, 1);
    activeBlocks.splice(Math.max(0, Math.min(to, activeBlocks.length)), 0, block);
    selectedBlock = Math.min(to, activeBlocks.length - 1); dirty = true;
    renderPreview(); renderInspector(); updatePageHead();
  };
  const moveBlock = (index, delta) => {
    const other = index + delta; if (other < 0 || other >= activeBlocks.length) return;
    syncInlineEdits(); [activeBlocks[index], activeBlocks[other]] = [activeBlocks[other], activeBlocks[index]];
    selectedBlock = other; dirty = true; renderPreview(); renderInspector(); updatePageHead();
  };
  const addBlock = type => {
    if (!currentPage()) return;
    settingsMode = false; syncInlineEdits();
    activeBlocks.push(blockDefaults(type)); selectedBlock = activeBlocks.length - 1; dirty = true; scrollToNewBlock = true;
    renderPreview(); renderInspector(); updatePageHead();
  };
  const duplicateBlock = index => {
    syncInlineEdits(); const copy = JSON.parse(JSON.stringify(activeBlocks[index])); activeBlocks.splice(index + 1, 0, copy);
    selectedBlock = index + 1; dirty = true; renderPreview(); renderInspector(); updatePageHead();
  };
  const removeBlock = index => {
    if (!confirm('Remove this section?')) return;
    syncInlineEdits(); activeBlocks.splice(index, 1); selectedBlock = -1; dirty = true;
    renderPreview(); renderInspector(); updatePageHead();
  };

  const wirePreview = () => {
    frame = $('sbPreview'); if (!frame) return;
    let doc; try { doc = frame.contentDocument; } catch { return; }
    if (!doc) return;
    if (currentPage()?.is_home) hydrateHomeCards(doc);
    updateSelection();
    doc.addEventListener('click', event => {
      const target = event.target.nodeType === 1 ? event.target : event.target.parentElement; if (!target) return;
      const addToggle = target.closest('[data-sb-add-toggle]');
      if (addToggle) { event.preventDefault(); event.stopPropagation(); const menu = addToggle.closest('[data-sb-add-zone]')?.querySelector('[data-sb-add-menu]'); if (menu) { const open = menu.hidden; menu.hidden = !open; addToggle.setAttribute('aria-expanded', String(open)); } return; }
      const addChoice = target.closest('[data-sb-add-block]');
      if (addChoice) { event.preventDefault(); event.stopPropagation(); addBlock(addChoice.dataset.sbAddBlock); return; }
      const deleteButton = target.closest('[data-sb-delete]');
      if (deleteButton) { event.preventDefault(); event.stopPropagation(); removeBlock(Number(deleteButton.closest('[data-sb-block]')?.dataset.sbBlock)); return; }
      if (target.closest('.sb-card-handle') || target.closest('.sb-drag-handle')) return;
      const interactive = target.closest('a,button,input,select,textarea,summary,label,[role="button"]');
      const block = target.closest('[data-sb-block]');
      if (!previewLinks) {
        if (interactive) {
          event.preventDefault(); event.stopPropagation();
          if (block) { selectBlock(Number(block.dataset.sbBlock)); return; }
          status('Links and buttons are inactive while editing. Use “Preview links” to test them.'); return;
        }
        if (block) { selectBlock(Number(block.dataset.sbBlock)); return; }
        if (!target.closest('.site-header') && !target.closest('footer')) selectBlock(-1);
        return;
      }
      const anchor = target.closest('a');
      if (anchor) {
        event.preventDefault();
        const href = anchor.getAttribute('href') || '';
        const slug = routeFromHref(href);
        if (slug) { navigateTo(slug); return; }
        if (href && !href.startsWith('#')) { window.open(anchor.href, '_blank', 'noopener'); return; }
        return;
      }
      const card = target.closest('[data-sb-card]');
      if (card) { event.preventDefault(); navigateTo(card.dataset.sbCard); return; }
      if (interactive) return;
      if (block) { selectBlock(Number(block.dataset.sbBlock)); return; }
      if (!target.closest('.site-header') && !target.closest('footer')) selectBlock(-1);
    }, true);
    doc.querySelector('.mobile-nav-toggle')?.addEventListener('click', event => {
      event.preventDefault(); const nav = doc.querySelector('.nav-links'); const open = nav?.classList.toggle('open');
      event.currentTarget.setAttribute('aria-expanded', String(!!open));
    });
    doc.querySelectorAll('.faq-button').forEach(btn => btn.addEventListener('click', event => {
      event.preventDefault(); event.stopPropagation();
      const open = btn.getAttribute('aria-expanded') === 'true'; btn.setAttribute('aria-expanded', String(!open));
      btn.closest('.faq-item')?.querySelector('.faq-answer')?.classList.toggle('open', !open);
    }));
    doc.querySelectorAll('[data-sb-block]').forEach(w => {
      const index = Number(w.dataset.sbBlock);
      const content = w.querySelector('.sb-block-content[contenteditable="true"]');
      if (content) {
        content.addEventListener('focusin', () => selectBlock(index));
        content.addEventListener('input', markDirty);
        content.addEventListener('blur', () => { const b = activeBlocks[index]; if (b) b.html = clean(content.innerHTML); });
        content.addEventListener('keydown', event => {
          if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
            event.preventDefault();
            const selection = frame.contentWindow.getSelection(); const text = selection?.toString().trim();
            if (!text) { status('Select the text you want to link first.', true); return; }
            const href = prompt('Link destination (https://, mailto:, tel:, or #/page)'); if (!href) return;
            const range = selection.getRangeAt(0), a = doc.createElement('a');
            a.setAttribute('href', href); a.textContent = text; range.deleteContents(); range.insertNode(a);
            range.setStartAfter(a); range.collapse(true); selection.removeAllRanges(); selection.addRange(range);
            if (activeBlocks[index]) activeBlocks[index].html = clean(content.innerHTML); markDirty();
          }
        });
      }
      const heading = w.querySelector('.sb-home-content .section-title');
      if (heading) {
        heading.setAttribute('contenteditable', 'true');
        heading.addEventListener('focusin', () => selectBlock(index));
        heading.addEventListener('input', markDirty);
        heading.addEventListener('blur', () => syncHomeHeading(index, heading));
      }
    });
    doc.querySelectorAll('.sb-block-tools .sb-drag-handle').forEach(handle => {
      const wrapper = handle.closest('[data-sb-block]'); const index = Number(wrapper.dataset.sbBlock);
      handle.addEventListener('dragstart', event => {
        event.stopPropagation(); dragBlock = index; wrapper.classList.add('is-dragging');
        if (event.dataTransfer) { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(index)); }
      });
      handle.addEventListener('dragend', () => { wrapper.classList.remove('is-dragging'); setTimeout(() => { dragBlock = null; }, 0); });
      handle.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); });
    });
    doc.querySelectorAll('[data-sb-block]').forEach(w => {
      w.addEventListener('dragover', event => { if (dragBlock === null) return; event.preventDefault(); if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'; w.classList.add('is-drop-target'); });
      w.addEventListener('dragleave', () => w.classList.remove('is-drop-target'));
      w.addEventListener('drop', event => {
        if (dragBlock === null) return;
        event.preventDefault(); event.stopPropagation();
        const from = dragBlock, to = Number(w.dataset.sbBlock); dragBlock = null;
        doc.querySelectorAll('.is-drop-target,.is-dragging').forEach(n => n.classList.remove('is-drop-target', 'is-dragging'));
        moveBlockTo(from, to);
      });
    });
    doc.querySelectorAll('.sb-card-handle').forEach(handle => {
      const card = handle.closest('[data-sb-card]'); const index = Number(card.dataset.cardIndex);
      handle.addEventListener('dragstart', event => {
        event.stopPropagation(); dragCard = index; card.classList.add('is-card-dragging');
        if (event.dataTransfer) { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(index)); }
      });
      handle.addEventListener('dragend', () => { card.classList.remove('is-card-dragging'); setTimeout(() => { dragCard = null; }, 0); });
      handle.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); });
    });
    doc.querySelectorAll('[data-sb-card]').forEach(card => {
      card.addEventListener('dragover', event => { if (dragCard === null) return; event.preventDefault(); event.stopPropagation(); card.classList.add('is-card-drop'); });
      card.addEventListener('dragleave', () => card.classList.remove('is-card-drop'));
      card.addEventListener('drop', event => {
        if (dragCard === null) return;
        event.preventDefault(); event.stopPropagation();
        const from = dragCard, to = Number(card.dataset.cardIndex); dragCard = null;
        doc.querySelectorAll('.is-card-drop,.is-card-dragging').forEach(n => n.classList.remove('is-card-drop', 'is-card-dragging'));
        reorderHomeCards(from, to);
      });
    });
  };

  const reorderHomeCards = async (from, to) => {
    if (from === to) return;
    const cards = homeCardPages(); if (!cards[from] || !cards[to]) return;
    const all = pages.filter(p => !p.parent_slug && !p.is_home).sort(order);
    const cardSlugs = new Set(cards.map(p => p.slug));
    const slots = all.filter(p => cardSlugs.has(p.slug)).map(p => Number(p.page_order) || 0);
    const previous = cards.map(p => ({ page: p, order: p.page_order }));
    const reordered = [...cards]; const [moved] = reordered.splice(from, 1); reordered.splice(to, 0, moved);
    reordered.forEach((p, i) => { p.page_order = slots[i] ?? i; });
    renderTree(); refreshPreview();
    const results = await Promise.all(reordered.map(p => sb.from('aa_site_pages').update({ page_order: p.page_order, updated_by: actor.id }).eq('slug', p.slug)));
    const error = results.find(r => r.error)?.error;
    if (error) { previous.forEach(({ page, order }) => { page.page_order = order; }); renderTree(); refreshPreview(); status(error.message || 'Could not save card order.', true); return; }
    status('Home card order saved.');
  };

  const field = (label, key, value, type = 'text', wide = false, attrs = '') => `<div class="builder-field${wide ? ' wide' : ''}"><label for="sb_${key}">${esc(label)}</label><input id="sb_${key}" data-block-field="${key}" type="${type}" value="${esc(value ?? '')}" ${attrs}></div>`;
  const area = (label, key, value, rows = 3) => `<div class="builder-field wide"><label for="sb_${key}">${esc(label)}</label><textarea id="sb_${key}" data-block-field="${key}" rows="${rows}">${esc(value ?? '')}</textarea></div>`;
  const select = (label, key, value, options) => `<div class="builder-field"><label for="sb_${key}">${esc(label)}</label><select id="sb_${key}" data-block-field="${key}">${options.map(([v, t]) => `<option value="${esc(v)}"${String(value) === String(v) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`;
  const anchorData = block => {
    const doc = new DOMParser().parseFromString('<body>' + (block.html || '') + '</body>', 'text/html');
    return [...doc.querySelectorAll('a')];
  };
  const anchorEditor = block => {
    const anchors = anchorData(block);
    if (!anchors.length) return '<p class="sb-muted">No links in this section yet. Select text in the preview and press Ctrl+K to add one.</p>';
    return `<div class="sb-section"><h4>Links in this section</h4><div class="sb-repeater">${anchors.map((a, i) => `
      <div class="sb-repeater-row" data-anchor-index="${i}"><div class="builder-field"><label>Link text</label><input data-anchor-field="label" value="${esc(a.textContent.trim())}"></div><div class="builder-field"><label>Destination</label><input data-anchor-field="href" value="${esc(a.getAttribute('href') || '')}"></div></div>`).join('')}</div></div>`;
  };
  const itemEditor = block => {
    const items = Array.isArray(block.items) ? block.items : [];
    const isFaq = block.type === 'faq';
    const rows = items.map((item, i) => `<div class="sb-repeater-card" data-item-index="${i}">
      <div class="sb-repeater-card-head"><strong>${isFaq ? 'Question' : 'Item'} ${i + 1}</strong><button type="button" data-remove-item="${i}" aria-label="Remove item">×</button></div>
      <div class="sb-form-grid">
        <div class="builder-field wide"><label>${isFaq ? 'Question' : 'Title'}</label><input data-item-field="${isFaq ? 'question' : 'title'}" value="${esc(isFaq ? item.question || '' : item.title || '')}"></div>
        ${isFaq ? '' : '<div class="builder-field"><label>Link or URL</label><input data-item-field="url" value="' + esc(item.url || '') + '"></div>'}
        <div class="builder-field wide"><label>${isFaq ? 'Answer' : 'Description'}</label><textarea data-item-field="${isFaq ? 'answer' : 'description'}" rows="2">${esc(isFaq ? item.answer || '' : item.description || '')}</textarea></div>
        ${isFaq ? '' : '<div class="builder-field"><label>Category</label><input data-item-field="category" value="' + esc(item.category || block.category || 'General') + '"></div>'}
      </div></div>`).join('');
    return `<div class="sb-section"><h4>${isFaq ? 'Questions' : 'Items'}</h4><div class="sb-repeater">${rows || '<p class="sb-muted">No items yet.</p>'}</div><button type="button" data-add-item>Add ${isFaq ? 'question' : 'item'}</button></div>`;
  };

  const renderBlockInspector = index => {
    const block = activeBlocks[index], box = $('sbInspector'); if (!block) { selectedBlock = -1; renderInspector(); return; }
    let body = '';
    if (block.type === 'heading') body = `<div class="sb-form-grid">${field('Heading text', 'text', block.text, 'text', true)}${field('Eyebrow', 'eyebrow', block.eyebrow)}${select('Level', 'level', block.level || 2, [[2, 'Section heading'], [3, 'Subheading']])}</div>`;
    else if (block.type === 'callout') body = `<div class="sb-form-grid">${field('Title', 'title', block.title, 'text', true)}${area('Text', 'text', block.text, 3)}${select('Style', 'tone', block.tone || 'info', [['info', 'Information'], ['warning', 'Warning'], ['success', 'Success']])}${field('Link', 'link', block.link, 'url')}${field('Link label', 'link_label', block.link_label)}</div>`;
    else if (block.type === 'image') body = `<div class="sb-form-grid">${field('Image URL', 'url', block.url, 'url', true)}${field('Alternative text', 'alt', block.alt)}${field('Caption', 'caption', block.caption)}${field('Optional link', 'link', block.link, 'url')}</div>`;
    else if (block.type === 'embed') body = `<div class="sb-form-grid">${field('Embed URL', 'url', block.url, 'url', true)}${field('Accessible title', 'title', block.title)}${field('Height in pixels', 'height', block.height || 480, 'number')}${field('Caption', 'caption', block.caption)}</div>`;
    else if (['links', 'cards', 'faq'].includes(block.type)) body = `<div class="sb-form-grid">${field('Block heading', 'title', block.title, 'text', true)}${block.type === 'faq' ? '' : field('Category', 'category', block.category)}</div>${itemEditor(block)}`;
    else body = `<p class="sb-tip">Click directly in the preview to edit this text. Select text and press Ctrl+K to add a link.</p>${block.type === 'legacy_html' && currentPage()?.is_home ? '<p class="sb-tip">The home cards below are generated from top-level pages. Drag a card to reorder it, or click one to edit that page.</p>' : anchorEditor(block)}`;
    box.innerHTML = `<div class="sb-inspector-head"><div><p class="builder-kicker">Section ${index + 1}</p><h3>${esc(blockName(block.type))}</h3></div><div class="sb-inspector-actions"><button type="button" data-block-action="page" title="Page settings">Page</button><button type="button" data-block-action="up" title="Move up"${index === 0 ? ' disabled' : ''}>↑</button><button type="button" data-block-action="down" title="Move down"${index === activeBlocks.length - 1 ? ' disabled' : ''}>↓</button><button type="button" data-block-action="duplicate" title="Duplicate">⧉</button><button type="button" class="danger" data-block-action="delete" title="Remove">×</button></div></div><div class="sb-inspector-body">${body}</div>`;
    box.querySelectorAll('[data-block-field]').forEach(el => {
      const key = el.dataset.blockField;
      const apply = () => { block[key] = el.type === 'checkbox' ? el.checked : el.value; markDirty(); };
      el.addEventListener('input', apply);
      el.addEventListener('change', () => { syncInlineEdits(); apply(); if (block.type === 'embed') block.height = Math.max(160, Math.min(1600, Number(block.height) || 480)); if (block.type === 'heading') block.level = Number(block.level) === 3 ? 3 : 2; markDirty(); renderPreview(); });
    });
    box.querySelectorAll('[data-anchor-field]').forEach(el => {
      el.addEventListener('change', () => {
        syncInlineEdits();
        const row = el.closest('[data-anchor-index]'), i = Number(row.dataset.anchorIndex);
        const doc = new DOMParser().parseFromString('<body>' + (block.html || '') + '</body>', 'text/html');
        const anchor = [...doc.querySelectorAll('a')][i]; if (!anchor) return;
        if (el.dataset.anchorField === 'label') anchor.textContent = el.value;
        else { const safe = cleanUrl(el.value); if (safe) anchor.setAttribute('href', safe); else anchor.removeAttribute('href'); }
        block.html = clean(doc.body.innerHTML); markDirty(); renderPreview();
      });
    });
    box.querySelectorAll('[data-item-field]').forEach(el => {
      const row = el.closest('[data-item-index]'), i = Number(row.dataset.itemIndex), key = el.dataset.itemField;
      const apply = () => { if (!Array.isArray(block.items)) block.items = []; block.items[i] = block.items[i] || {}; block.items[i][key] = el.value; };
      el.addEventListener('input', () => { apply(); markDirty(); });
      el.addEventListener('change', () => { syncInlineEdits(); apply(); markDirty(); renderPreview(); });
    });
    box.querySelectorAll('[data-add-item]').forEach(b => b.onclick = () => {
      syncInlineEdits(); if (!Array.isArray(block.items)) block.items = [];
      block.items.push(block.type === 'faq' ? { question: '', answer: '' } : { title: '', url: '', description: '', category: block.category || 'General' });
      markDirty(); renderPreview(); renderInspector();
    });
    box.querySelectorAll('[data-remove-item]').forEach(b => b.onclick = () => {
      syncInlineEdits(); block.items.splice(Number(b.dataset.removeItem), 1); markDirty(); renderPreview(); renderInspector();
    });
    box.querySelectorAll('[data-block-action]').forEach(b => b.onclick = () => {
      const action = b.dataset.blockAction;
      if (action === 'page') selectBlock(-1); else if (action === 'up') moveBlock(index, -1); else if (action === 'down') moveBlock(index, 1); else if (action === 'duplicate') duplicateBlock(index); else if (action === 'delete') removeBlock(index);
    });
  };

  const homeLinkRows = page => {
    const links = Array.isArray(page.home_links) ? page.home_links : [];
    return `${links.map((item, i) => `<div class="sb-repeater-row" data-home-link="${i}"><div class="builder-field"><label>Label</label><input data-home-field="label" value="${esc(item.label || '')}"></div><div class="builder-field"><label>Link</label><input data-home-field="url" value="${esc(item.url || '')}"></div><button type="button" class="sb-remove" data-remove-home="${i}" aria-label="Remove link">×</button></div>`).join('') || '<p class="sb-muted">No quick links yet.</p>'}`;
  };
  const renderPageInspector = () => {
    const page = currentPage(), box = $('sbInspector'); if (!page) { box.innerHTML = '<div class="sb-empty">Choose a page in the tree to edit it.</div>'; return; }
    const slug = editingNew ? (page._draftSlug || page.slug) : page.slug;
    const parentOptions = '<option value="">Top level</option>' + pages.filter(p => !p.is_home && !p.parent_slug && p !== page).sort(order).map(p => `<option value="${esc(p.slug)}"${(page.parent_slug || '') === p.slug ? ' selected' : ''}>${esc(p.title)}</option>`).join('');
    box.innerHTML = `<div class="sb-inspector-head"><div><p class="builder-kicker">${editingNew ? 'New page' : 'Page settings'}</p><h3>${esc(page.title || 'Untitled page')}</h3></div><div class="sb-inspector-actions"><button type="button" data-page-action="site" title="Site settings">⚙</button></div></div><div class="sb-inspector-body">
      <p class="sb-muted">These settings control the page, its navigation label, and its home card.</p>
      <div class="sb-form-grid">
        <div class="builder-field wide"><label for="pTitle">Page title</label><input id="pTitle" value="${esc(page.title || '')}"></div>
        <div class="builder-field wide"><label for="pSlug">Page address (slug)</label><input id="pSlug" value="${esc(slug)}" ${editingNew ? '' : 'disabled'}></div>
        <div class="builder-field"><label for="pParent">Inside section</label><select id="pParent" ${page.is_home ? 'disabled' : ''}>${parentOptions}</select></div>
        <div class="builder-field"><label for="pOrder">Order</label><input id="pOrder" type="number" value="${Number(page.page_order) || 0}"></div>
        <div class="builder-field"><label for="pNav">Navigation label</label><input id="pNav" value="${esc(page.nav_label || '')}"></div>
        <div class="builder-field"><label for="pCategory">Category label</label><input id="pCategory" value="${esc(page.category || '')}"></div>
        <div class="builder-field wide"><label for="pSummary">Short description</label><textarea id="pSummary" rows="3">${esc(page.summary || '')}</textarea></div>
        <div class="builder-field"><label for="pIcon">Card icon</label><input id="pIcon" value="${esc(page.icon || '')}"></div>
        <div class="builder-field"><label for="pAccent">Card accent class</label><input id="pAccent" value="${esc(page.accent || 'navy')}"></div>
        <div class="builder-field"><label for="pPanel">Card panel color</label><input id="pPanel" type="color" value="${/^#[0-9a-f]{6}$/i.test(page.panel_color || '') ? page.panel_color : '#ffffff'}"></div>
        <div class="builder-field"><label for="pLayout">Page layout</label><select id="pLayout">${[['standard', 'Standard'], ['landing', 'Landing page'], ['article', 'Article'], ['directory', 'Directory']].map(([v, t]) => `<option value="${v}"${(page.content_type || 'standard') === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
      </div>
      <div class="sb-checks"><label><input id="pShowNav" type="checkbox"${page.show_in_nav ? ' checked' : ''}> Show in top navigation</label>${page.is_home ? '' : `<label><input id="pShowCard" type="checkbox"${page.show_home_card ? ' checked' : ''}> Show as a home page card</label>`}<label><input id="pPublished" type="checkbox"${page.published ? ' checked' : ''}> Published on the public site</label></div>
      ${page.is_home ? '<p class="sb-tip">Home cards are generated from top-level pages. Drag a card in the preview to reorder it, or click a card to edit that page.</p>' : `<div class="sb-section"><h4>Home card links</h4><p class="sb-muted">These are the quick links under this page’s card on the home page.</p><div class="sb-repeater" id="pHomeLinks">${homeLinkRows(page)}</div><button type="button" id="pAddHomeLink">Add link</button></div>`}
      <div class="sb-actions"><button type="button" id="pSaveDraft">Save draft</button><button type="button" id="pPublish" class="primary">Publish</button></div>
      ${page.is_home ? '' : `<div class="sb-danger"><button type="button" id="pDelete" class="sb-button danger">${editingNew ? 'Discard new page' : 'Delete page'}</button></div>`}
    </div>`;
    const bindPage = (id, apply, opts = {}) => {
      const el = $(id); if (!el) return;
      const run = () => { apply(el.type === 'checkbox' ? el.checked : el.value); markDirty(); };
      el.addEventListener('input', run);
      el.addEventListener('change', () => { run(); if (opts.tree) renderTree(); if (opts.preview) refreshPreview(); });
    };
    bindPage('pTitle', value => { page.title = value; box.querySelector('.sb-inspector-head h3').textContent = value || 'Untitled page'; updatePageHead(); }, { tree: true, preview: true });
    const slugEl = $('pSlug'); if (slugEl) slugEl.addEventListener('input', () => { page._draftSlug = slugEl.value.trim().toLowerCase(); markDirty(); updatePageHead(); });
    bindPage('pParent', value => { page.parent_slug = value || null; }, { tree: true, preview: true });
    bindPage('pOrder', value => { page.page_order = Math.max(0, Number(value) || 0); }, { tree: true });
    bindPage('pNav', value => { page.nav_label = value; }, { tree: true, preview: true });
    bindPage('pCategory', value => { page.category = value; });
    bindPage('pSummary', value => { page.summary = value; }, { preview: true });
    bindPage('pIcon', value => { page.icon = value; });
    bindPage('pAccent', value => { page.accent = value; });
    bindPage('pPanel', value => { page.panel_color = value; });
    bindPage('pLayout', value => { page.content_type = value; });
    bindPage('pShowNav', value => { page.show_in_nav = value; }, { preview: true });
    bindPage('pShowCard', value => { page.show_home_card = value; });
    bindPage('pPublished', value => { page.published = value; updatePageHead(); });
    box.querySelectorAll('[data-home-field]').forEach(el => {
      const row = el.closest('[data-home-link]'), i = Number(row.dataset.homeLink), key = el.dataset.homeField;
      el.addEventListener('input', () => { if (!Array.isArray(page.home_links)) page.home_links = []; page.home_links[i] = page.home_links[i] || {}; page.home_links[i][key] = el.value; markDirty(); });
    });
    $('pAddHomeLink')?.addEventListener('click', () => { if (!Array.isArray(page.home_links)) page.home_links = []; page.home_links.push({ label: '', url: '' }); markDirty(); renderInspector(); });
    box.querySelectorAll('[data-remove-home]').forEach(b => b.onclick = () => { page.home_links.splice(Number(b.dataset.removeHome), 1); markDirty(); renderInspector(); });
    $('pSaveDraft')?.addEventListener('click', () => savePage(false));
    $('pPublish')?.addEventListener('click', () => savePage(true));
    $('pDelete')?.addEventListener('click', deleteActivePage);
    box.querySelector('[data-page-action="site"]')?.addEventListener('click', editSettings);
  };

  const renderSettingsInspector = () => {
    const s = settings, box = $('sbInspector'); const theme = Object.assign(defaultSettings().theme, s.theme || {}); const scrollbar = scrollbarColorsFor(theme), scrollbarPreset = scrollbarPresetFor(theme);
    if (!Array.isArray(s.footer_links)) s.footer_links = [];
    box.innerHTML = `<div class="sb-inspector-head"><div><p class="builder-kicker">Site-wide</p><h3>Branding, hero, and footer</h3></div><div class="sb-inspector-actions"><button type="button" data-page-action="back" title="Back to page">←</button></div></div><div class="sb-inspector-body sb-settings">
      <p class="sb-muted">These values update the header, hero, and footer of the public site.</p>
      <div class="sb-form-grid">
        <div class="builder-field wide"><label for="sOrg">Organization name</label><input id="sOrg" value="${esc(s.organization_name || '')}"></div>
        <div class="builder-field"><label for="sName">Site name</label><input id="sName" value="${esc(s.site_name || '')}"></div>
        <div class="builder-field"><label for="sEyebrow">Hero eyebrow</label><input id="sEyebrow" value="${esc(s.hero_eyebrow || '')}"></div>
        <div class="builder-field wide"><label for="sTitle">Hero title</label><input id="sTitle" value="${esc(s.hero_title || '')}"></div>
        <div class="builder-field wide"><label for="sDescription">Hero description</label><textarea id="sDescription" rows="3">${esc(s.hero_description || '')}</textarea></div>
        <div class="builder-field wide"><label>Banner design</label><div class="sb-banner-picker" role="radiogroup" aria-label="Banner design">${bannerVariants.map(v => { const selected = normalizeBannerVariant(theme.banner_variant) === v.value; return `<label class="sb-banner-option"><input type="radio" name="sBannerVariant" value="${v.value}"${selected ? ' checked' : ''}><span class="sb-banner-thumb sb-banner-thumb-${v.value}"${bannerThumbStyle(v.value)}>${bannerThumb(v.value)}</span><span class="sb-banner-option-copy"><strong>${v.label}</strong><small>${v.note}</small></span></label>`; }).join('')}</div><p class="sb-muted">Preview updates immediately. Save site settings to publish the selected banner.</p><div class="sb-checks"><label><input id="sCompactBanner" type="checkbox"${theme.compact_banner === true ? ' checked' : ''}> Compact banner</label></div><p class="sb-muted">Shrinks the banner artwork, logo, and text so the homepage header uses less vertical space.</p></div>
        <div class="builder-field wide"><label>Banner content</label><p class="sb-muted">Remove individual pieces from the Branded text, Campus photo, and White minimal banner. The Original image and Clean image designs are single artwork images, so these controls do not change them.</p><div class="sb-checks">
          <label><input id="sHideBannerCollegeName" type="checkbox"${theme.hide_banner_college_name === true ? ' checked' : ''}> Hide “York County Community College” text</label>
          <label><input id="sHideBannerLogo" type="checkbox"${theme.hide_banner_logo === true ? ' checked' : ''}> Hide the banner logo</label>
          <label><input id="sHideBannerTitle" type="checkbox"${theme.hide_banner_title === true ? ' checked' : ''}> Hide the “Academic Affairs” title</label>
        </div><p class="sb-muted">With all three selected, only the banner description remains for an unbranded banner.</p></div>
        <div class="builder-field wide"><label for="sHeroImage">Hero background image URL</label><input id="sHeroImage" type="url" value="${esc(s.hero_image_url || '')}"></div>
        <div class="builder-field wide"><label for="sLogo">Logo image URL</label><input id="sLogo" type="url" value="${esc(s.logo_url || '')}"></div>
        <div class="builder-field"><label for="sNavy">Primary navy</label><input id="sNavy" type="color" value="${esc(theme.navy)}"></div>
        <div class="builder-field"><label for="sBlue">Primary blue</label><input id="sBlue" type="color" value="${esc(theme.blue)}"></div>
        <div class="builder-field"><label for="sGold">Gold accent</label><input id="sGold" type="color" value="${esc(theme.gold)}"></div>
        <div class="builder-field"><label for="sGray">Gray accent</label><input id="sGray" type="color" value="${esc(theme.gray)}"></div>
        <div class="builder-field"><label for="sPage">Page background</label><input id="sPage" type="color" value="${esc(theme.page)}"></div>
        <div class="builder-field"><label for="sPanel">Card panel background</label><input id="sPanel" type="color" value="${esc(theme.panel)}"></div>
        <div class="builder-field"><label for="sFooterName">Footer name</label><input id="sFooterName" value="${esc(s.footer_name || '')}"></div>
        <div class="builder-field"><label for="sFooterLabel">Footer label</label><input id="sFooterLabel" value="${esc(s.footer_label || '')}"></div>
      </div>
      <div class="sb-section"><h4>Home page</h4><p class="sb-muted">Card names and descriptions come from each page's title and summary in the site editor.</p><div class="sb-checks">
        <label><input id="sHomeCardsMinimal" type="checkbox"${theme.home_cards_minimal === true ? ' checked' : ''}> Show only the card title and description</label>
        <label><input id="sHomeCardsColorless" type="checkbox"${theme.home_cards_colorless === true ? ' checked' : ''}> Remove color from home page cards</label>
        <label><input id="sHideHomeNav" type="checkbox"${theme.hide_home_nav === true ? ' checked' : ''}> Hide the primary navigation bar on the homepage</label>
        <p class="sb-muted">Plain cards remove the colored banner, icon, and quick links so they match the MCCS Academic Policies cards.</p>
      </div></div>
      <div class="sb-section"><h4>Repeated page links</h4><p class="sb-muted">Choose which repeated page-level link layouts appear on internal pages. Hiding a layout does not delete its content; you can turn it back on later.</p><div class="sb-checks">
        <label><input id="sShowPageSidebar" type="checkbox"${theme.show_page_sidebar !== false ? ' checked' : ''}> Show the page sidebar</label>
        <label><input id="sShowLinkColumns" type="checkbox"${theme.show_link_columns !== false ? ' checked' : ''}> Show large link-column boxes</label>
        <label><input id="sShowModuleCards" type="checkbox"${theme.show_module_cards !== false ? ' checked' : ''}> Show small page cards</label>
        <label><input id="sScrollSections" type="checkbox"${theme.scroll_sections !== false ? ' checked' : ''}> Show each section’s pages as one scrolling page</label>
      </div><p class="sb-muted">With scrolling pages on, a section’s page and everything inside it read as one long page, and the sidebar highlights the part in view.</p></div>
      <div class="sb-section"><h4>Page scrollbar</h4><p class="sb-muted">Choose a preset or set each color independently. These values apply to the public site.</p><div class="sb-form-grid">
        <div class="builder-field wide"><label for="sScrollbarPreset">Color combination</label><select id="sScrollbarPreset">${scrollbarPresets.map(p => `<option value="${p.value}"${scrollbarPreset === p.value ? ' selected' : ''}>${p.label}</option>`).join('')}<option value="custom"${scrollbarPreset === 'custom' ? ' selected' : ''}>Custom colors</option></select></div>
        <div class="builder-field"><label for="sScrollbarTrack">Track color</label><input id="sScrollbarTrack" type="color" value="${scrollbar.track}"></div>
        <div class="builder-field"><label for="sScrollbarThumb">Thumb color</label><input id="sScrollbarThumb" type="color" value="${scrollbar.thumb}"></div>
        <div class="builder-field"><label for="sScrollbarHover">Thumb on hover</label><input id="sScrollbarHover" type="color" value="${scrollbar.hover}"></div>
      </div><div class="sb-checks"><label><input id="sScrollbarTransparentTrack" type="checkbox"${theme.scrollbar_transparent_track === true ? ' checked' : ''}> Transparent track background</label></div><p class="sb-muted">Lets the page background show through behind the scrollbar thumb. This overrides the track color.</p></div>
      <div class="sb-section"><h4>Footer links</h4><div class="sb-repeater" id="sFooterLinks">${s.footer_links.map((item, i) => `<div class="sb-repeater-row" data-footer-link="${i}"><div class="builder-field"><label>Label</label><input data-footer-field="label" value="${esc(item.label || '')}"></div><div class="builder-field"><label>Link</label><input data-footer-field="url" value="${esc(item.url || '')}"></div><button type="button" class="sb-remove" data-remove-footer="${i}" aria-label="Remove link">×</button></div>`).join('') || '<p class="sb-muted">No footer links yet.</p>'}</div><button type="button" id="sAddFooter">Add link</button></div>
      <div class="sb-actions"><button type="button" id="sSave" class="primary">Save site settings</button></div>
    </div>`;
    const bindSetting = (id, apply, preview = true) => {
      const el = $(id); if (!el) return;
      const run = () => apply(el.value);
      el.addEventListener('input', run);
      el.addEventListener('change', () => { run(); if (preview) refreshPreview(); });
    };
    bindSetting('sOrg', v => { s.organization_name = v; });
    bindSetting('sName', v => { s.site_name = v; });
    bindSetting('sEyebrow', v => { s.hero_eyebrow = v; });
    bindSetting('sTitle', v => { s.hero_title = v; });
    bindSetting('sDescription', v => { s.hero_description = v; });
    bindSetting('sHeroImage', v => { s.hero_image_url = v; });
    bindSetting('sLogo', v => { s.logo_url = v; });
    bindSetting('sFooterName', v => { s.footer_name = v; });
    bindSetting('sFooterLabel', v => { s.footer_label = v; });
    $('sScrollbarPreset')?.addEventListener('change', event => {
      const colors = scrollbarPresetColors(event.target.value, Object.assign(defaultSettings().theme, s.theme || {}));
      if (!colors) return;
      s.theme = Object.assign(defaultSettings().theme, s.theme || {});
      s.theme.scrollbar_track = colors.track; s.theme.scrollbar_thumb = colors.thumb; s.theme.scrollbar_thumb_hover = colors.hover;
      [['sScrollbarTrack', colors.track], ['sScrollbarThumb', colors.thumb], ['sScrollbarHover', colors.hover]].forEach(([id, value]) => { const el = $(id); if (el) el.value = value; });
      markDirty(); refreshPreview();
    });
    [['sScrollbarTrack', 'scrollbar_track'], ['sScrollbarThumb', 'scrollbar_thumb'], ['sScrollbarHover', 'scrollbar_thumb_hover']].forEach(([id, key]) => {
      const el = $(id); if (!el) return;
      const apply = () => {
        s.theme = Object.assign(defaultSettings().theme, s.theme || {});
        s.theme[key] = el.value;
        const select = $('sScrollbarPreset'); if (select) select.value = scrollbarPresetFor(Object.assign(defaultSettings().theme, s.theme || {}));
        markDirty();
      };
      el.addEventListener('input', apply);
      el.addEventListener('change', () => { apply(); refreshPreview(); });
    });
    ['navy', 'blue', 'gold', 'gray', 'page', 'panel'].forEach(key => {
      const id = 's' + key[0].toUpperCase() + key.slice(1);
      bindSetting(id, v => { s.theme = Object.assign(defaultSettings().theme, s.theme || {}); s.theme[key] = v; });
    });
    box.querySelectorAll('input[name="sBannerVariant"]').forEach(input => input.addEventListener('change', () => {
      if (!input.checked) return;
      s.theme = Object.assign(defaultSettings().theme, s.theme || {});
      s.theme.banner_variant = normalizeBannerVariant(input.value);
      markDirty();
      refreshPreview();
    }));
    [['sCompactBanner', 'compact_banner'], ['sHideBannerCollegeName', 'hide_banner_college_name'], ['sHideBannerLogo', 'hide_banner_logo'], ['sHideBannerTitle', 'hide_banner_title'], ['sHomeCardsMinimal', 'home_cards_minimal'], ['sHomeCardsColorless', 'home_cards_colorless'], ['sHideHomeNav', 'hide_home_nav'], ['sShowPageSidebar', 'show_page_sidebar'], ['sShowLinkColumns', 'show_link_columns'], ['sShowModuleCards', 'show_module_cards'], ['sScrollSections', 'scroll_sections'], ['sScrollbarTransparentTrack', 'scrollbar_transparent_track']].forEach(([id, key]) => {
      const el = $(id); if (!el) return;
      el.addEventListener('change', () => {
        s.theme = Object.assign(defaultSettings().theme, s.theme || {});
        s.theme[key] = el.checked === true;
        markDirty();
        refreshPreview();
      });
    });
    box.querySelectorAll('[data-footer-field]').forEach(el => {
      const row = el.closest('[data-footer-link]'), i = Number(row.dataset.footerLink), key = el.dataset.footerField;
      el.addEventListener('input', () => { s.footer_links[i] = s.footer_links[i] || {}; s.footer_links[i][key] = el.value; });
      el.addEventListener('change', () => { s.footer_links[i] = s.footer_links[i] || {}; s.footer_links[i][key] = el.value; refreshPreview(); });
    });
    $('sAddFooter')?.addEventListener('click', () => { s.footer_links.push({ label: '', url: '' }); renderInspector(); });
    box.querySelectorAll('[data-remove-footer]').forEach(b => b.onclick = () => { s.footer_links.splice(Number(b.dataset.removeFooter), 1); renderInspector(); });
    $('sSave')?.addEventListener('click', saveSettings);
    box.querySelector('[data-page-action="back"]')?.addEventListener('click', () => { settingsMode = false; renderInspector(); updatePageHead(); });
  };

  const renderInspector = () => {
    if (settingsMode) return renderSettingsInspector();
    if (!currentPage()) { $('sbInspector').innerHTML = '<div class="sb-empty">Choose a page in the tree to edit it.</div>'; return; }
    if (selectedBlock >= 0 && activeBlocks[selectedBlock]) return renderBlockInspector(selectedBlock);
    renderPageInspector();
  };

  const clone = value => JSON.parse(JSON.stringify(value));
  const nowIso = () => new Date().toISOString();
  const formatWhen = value => value ? new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'Unknown time';
  const pageRowFrom = (source, slug, publish) => ({
    slug, parent_slug: source.is_home ? null : (source.parent_slug || null), page_order: Math.max(0, Number(source.page_order) || 0),
    title: (source.title || '').trim() || slug, nav_label: (source.nav_label || '').trim() || (source.title || '').trim() || slug,
    summary: (source.summary || '').trim(), category: (source.category || '').trim(), icon: (source.icon || '').trim(),
    accent: String(source.accent || 'navy').replace(/[^a-z0-9_-]/gi, '') || 'navy',
    panel_color: /^#[0-9a-f]{6}$/i.test(source.panel_color || '') ? source.panel_color : '',
    home_links: (source.home_links || []).map(x => ({ label: String(x.label || '').trim(), url: cleanUrl(x.url) || '' })).filter(x => x.label && x.url),
    content_type: source.content_type || 'standard', blocks: Array.isArray(source.blocks) ? source.blocks : [],
    is_home: !!source.is_home || slug === 'home', show_in_nav: !!source.show_in_nav, show_home_card: !!source.show_home_card,
    published: publish === undefined ? !!source.published : publish ? true : !!source.published,
    updated_by: actor.id, updated_at: nowIso()
  });
  const settingsRowFrom = source => {
    const s = source || {}; const color = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value || '') ? value : fallback;
    const theme = Object.assign(defaultSettings().theme, s.theme || {});
    return {
      singleton: true, organization_name: (s.organization_name || '').trim(), site_name: (s.site_name || '').trim(), hero_eyebrow: (s.hero_eyebrow || '').trim(), hero_title: (s.hero_title || '').trim(), hero_description: (s.hero_description || '').trim(),
      hero_image_url: cleanUrl(s.hero_image_url) || '', logo_url: cleanUrl(s.logo_url) || '',
      theme: { navy: color(theme.navy, '#0a2240'), blue: color(theme.blue, '#00a0df'), gold: color(theme.gold, '#c6b784'), gray: color(theme.gray, '#b1b1b1'), page: color(theme.page, '#f5f6f7'), panel: color(theme.panel, '#ffffff'), banner_variant: normalizeBannerVariant(theme.banner_variant), hide_banner: theme.hide_banner === true, compact_banner: theme.compact_banner === true, hide_banner_college_name: theme.hide_banner_college_name === true, hide_banner_logo: theme.hide_banner_logo === true, hide_banner_title: theme.hide_banner_title === true, home_cards_minimal: theme.home_cards_minimal === true, home_cards_colorless: theme.home_cards_colorless === true, hide_home_nav: theme.hide_home_nav === true, show_page_sidebar: theme.show_page_sidebar !== false, show_link_columns: theme.show_link_columns !== false, show_module_cards: theme.show_module_cards !== false, scrollbar_track: color(theme.scrollbar_track, '#0a2240'), scrollbar_thumb: color(theme.scrollbar_thumb, '#c6b784'), scrollbar_thumb_hover: color(theme.scrollbar_thumb_hover, '#d8c993'), scrollbar_transparent_track: theme.scrollbar_transparent_track === true },
      footer_name: (s.footer_name || '').trim(), footer_label: (s.footer_label || '').trim(),
      footer_links: (s.footer_links || []).map(x => ({ label: String(x.label || '').trim(), url: cleanUrl(x.url) || '' })).filter(x => x.label && x.url), updated_by: actor.id, updated_at: nowIso()
    };
  };
  const recordRevision = async (entityType, entityId, action, before, after) => {
    try {
      const { error } = await sb.from('aa_site_revisions').insert({ entity_type: entityType, entity_id: entityId, action, previous_snapshot: before ? clone(before) : null, snapshot: clone(after) });
      if (error) throw error;
      return true;
    } catch (error) { console.warn('Site revision was not recorded', error); return false; }
  };
  const closeSidePanel = () => { $('sbSidePanel')?.classList.add('hidden'); };
  const openSidePanel = (title, html) => {
    const panel = $('sbSidePanel'); if (!panel) return;
    $('sbSideTitle').textContent = title; $('sbSideBody').innerHTML = html;
    panel.classList.remove('hidden');
  };
  const historyScope = () => settingsMode ? { type: 'settings', id: 'singleton', label: 'Site settings' } : currentPage() ? { type: 'page', id: activeSlug, label: currentPage().title || activeSlug } : null;
  const historyActionLabel = action => ({ baseline: 'Baseline', create: 'Created', draft: 'Saved draft', publish: 'Published', settings: 'Saved settings', delete: 'Deleted', reorder: 'Reordered', restore: 'Restored version', undo: 'Undid change' }[action] || action);
  const renderHistory = () => {
    const target = historyTarget, body = $('sbSideBody'); if (!target || !body) return;
    if (!historyRows.length) { body.innerHTML = '<p class="sb-muted">No saved versions yet. This page may predate history; save it once to start tracking.</p>'; return; }
    const own = historyRows.find(row => row.actor_user_id === actor.id && row.previous_snapshot);
    body.innerHTML = '<div class="sb-history-tools"><button type="button" data-history-action="undo"' + (own ? '' : ' disabled') + '>Undo my last change</button><p class="sb-muted">Restore is admin-only. Undo returns to the snapshot immediately before your latest save.</p></div>' + '<div class="sb-history-list">' + historyRows.map(row => {
      const title = row.snapshot?.title || row.snapshot?.site_name || row.entity_id;
      const who = row.actor_email || 'System';
      return '<article class="sb-history-item"><div><strong>' + esc(historyActionLabel(row.action)) + ' · ' + esc(who) + '</strong><time>' + esc(formatWhen(row.created_at)) + '</time><p>' + esc(title) + '</p></div><button type="button" data-history-restore="' + row.id + '">Restore</button></article>';
    }).join('') + '</div>';
    body.querySelector('[data-history-action="undo"]')?.addEventListener('click', () => { const row = historyRows.find(item => item.actor_user_id === actor.id && item.previous_snapshot); if (!row) return status('No earlier version of your changes is available.', true); restoreRevision({ snapshot: row.previous_snapshot, action: 'undo' }); });
    body.querySelectorAll('[data-history-restore]').forEach(button => button.addEventListener('click', () => { const row = historyRows.find(item => String(item.id) === button.dataset.historyRestore); if (row) restoreRevision(row); }));
  };
  const openHistory = async () => {
    const target = historyScope(); if (!target) return status('Choose a page before opening history.', true);
    historyTarget = target; openSidePanel('History · ' + target.label, '<p class="sb-muted">Loading saved versions…</p>');
    try {
      const { data, error } = await sb.from('aa_site_revisions').select('id,entity_type,entity_id,action,previous_snapshot,snapshot,actor_user_id,actor_email,created_at').eq('entity_type', target.type).eq('entity_id', target.id).order('created_at', { ascending: false }).limit(40);
      if (error) throw error; historyRows = data || []; renderHistory();
    } catch (error) {
      console.warn('Revision history is unavailable', error);
      openSidePanel('History', '<p class="sb-muted">History is not available yet. Apply the latest Supabase migration, then reload this page.</p>');
    }
  };
  const restoreRevision = async (row, options = {}) => {
    const target = options.target || historyScope(); if (!target || !row?.snapshot) return false;
    if (!options.skipConfirm && !confirm('Restore this saved version? The current version stays in History.')) return false;
    try {
      if (target.type === 'page') {
        const { data: before, error } = await sb.from('aa_site_pages').select('*').eq('slug', target.id).maybeSingle(); if (error) throw error; if (!before) throw new Error('That page no longer exists.');
        const { data: after, error: restoreError } = await sb.from('aa_site_pages').update(pageRowFrom(row.snapshot, target.id)).eq('slug', target.id).eq('updated_at', before.updated_at).select('*').maybeSingle(); if (restoreError) throw restoreError; if (!after) throw new Error('This page changed in another session. Reload and try again.');
        await recordRevision('page', target.id, row.action === 'undo' ? 'undo' : 'restore', before, after);
        await refreshData(false); status('Restored “' + (after.title || target.id) + '”.');
      } else {
        const { data: before, error } = await sb.from('aa_site_settings').select('*').eq('singleton', true).maybeSingle(); if (error) throw error; if (!before) throw new Error('Site settings were not found.');
        const restoreRow = settingsRowFrom(row.snapshot);
        const { data: after, error: restoreError } = await sb.from('aa_site_settings').update(restoreRow).eq('singleton', true).eq('updated_at', before.updated_at).select('*').maybeSingle(); if (restoreError) throw restoreError; if (!after) throw new Error('Site settings changed in another session. Reload and try again.');
        await recordRevision('settings', 'singleton', row.action === 'undo' ? 'undo' : 'restore', before, after);
        settings = { ...settings, ...after }; refreshPreview(); renderInspector(); updatePageHead(); status('Restored site settings.');
      }
      if (options.skipSidePanel !== true && historyTarget) await openHistory();
      return true;
    } catch (error) { status(error.message || 'Could not restore that version.', true); return false; }
  };
  const openTemplatePanel = () => {
    const siteUrl = 'https://ycccacademicaffairs.libsite.com/';
    openSidePanel('Template & embed', '<p class="sb-muted">This site is a reusable static template. The front end can be deployed with one click; the editor needs its own Supabase project and migrations.</p>' +
      '<div class="sb-template-links"><a href="https://github.com/YCCCVRLab/yccc-academic-affairs/generate" target="_blank" rel="noopener">Use this GitHub template</a><a href="https://app.netlify.com/start/deploy?repository=https://github.com/YCCCVRLab/yccc-academic-affairs" target="_blank" rel="noopener">Deploy front end to Netlify</a><a href="https://vercel.com/new/clone?repository-url=https://github.com/YCCCVRLab/yccc-academic-affairs" target="_blank" rel="noopener">Deploy front end to Vercel</a><a href="https://github.com/YCCCVRLab/yccc-academic-affairs/blob/main/TEMPLATE.md" target="_blank" rel="noopener">Setup guide</a></div>' +
      '<div class="sb-section"><h4>Export content</h4><p class="sb-muted">Download pages and settings as JSON for another deployment. Drafts are included, so do not publish this file.</p><button type="button" id="sbDownloadTemplate">Download site-template.json</button></div>' +
      '<div class="sb-section"><h4>Embed the public site</h4><p class="sb-muted">Paste this iframe into another site builder. The admin editor stays on its own origin for authentication.</p><textarea id="sbEmbedCode" class="sb-embed-code" readonly rows="4">&lt;iframe src="' + esc(siteUrl) + '" title="YCCC Academic Affairs" style="width:100%;height:900px;border:0" loading="lazy"&gt;&lt;/iframe&gt;</textarea><button type="button" id="sbCopyEmbed">Copy embed code</button></div>');
    $('sbDownloadTemplate')?.addEventListener('click', () => { const exportData = { schema: 'yccc-aa-template', version: 1, exported_at: nowIso(), settings, pages: pages.map(page => { const copy = clone(page); delete copy._draftSlug; return copy; }) }; const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' }); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'site-template.json'; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000); status('Template snapshot downloaded. Treat it as editorial data.'); });
    $('sbCopyEmbed')?.addEventListener('click', async () => { const code = $('sbEmbedCode')?.value || ''; try { await navigator.clipboard.writeText(code); status('Embed code copied.'); } catch { $('sbEmbedCode')?.select(); status('Select the embed code and copy it.', true); } });
  };
  const setLiveNotice = (message, canApply = false) => {
    const box = $('sbLiveNotice'); if (!box) return; box.hidden = !message; const text = box.querySelector('span'); if (text) text.textContent = message || ''; const button = $('sbApplyRemote'); if (button) button.hidden = !canApply;
  };
  const isPreviewEditing = () => { try { const active = frame?.contentDocument?.activeElement; return !!active && (active.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)); } catch { return false; } };
  const applyRemoteDraft = payload => {
    if (payload.settings_mode) { settings = clone(payload.settings_data); settingsMode = true; }
    else { activeBlocks = clone(payload.blocks || []); settingsMode = false; }
    dirty = true; localEditedSinceRemote = false; selectedBlock = -1; pendingDraft = null;
    renderPreview(); renderInspector(); updatePageHead(); if (docMode) renderDocumentEditor(); setLiveNotice('Live edits applied from ' + (payload.email || 'another editor') + '. Save to share the combined version.');
  };
  const applyPendingDraft = () => { if (!pendingDraft) return; applyRemoteDraft(pendingDraft); };
  const setCollabState = message => { const el = $('sbCollabState'); if (el) { el.textContent = message; el.classList.toggle('is-offline', /unavailable|offline|connecting/i.test(message)); } };
  const renderPresence = () => {
    if (!collab) return;
    const states = Object.values(collab.presenceState() || {}).flat().filter(Boolean);
    const byUser = new Map(); states.forEach(state => { if (state.email) byUser.set(state.email, state); });
    const others = [...byUser.values()].filter(state => state.email !== actor.email);
    setCollabState(others.length ? 'Live · ' + others.length + ' other editor' + (others.length === 1 ? '' : 's') : 'Live · only you here');
    const el = $('sbCollabState'); if (el) el.title = byUser.size ? [...byUser.values()].map(state => state.email + ' · ' + (state.settings ? 'Site settings' : state.title || state.slug || 'a page')).join('\n') : 'No other editors connected';
  };
  trackPresence = () => { if (!collabReady || !collab) return; collab.track({ user_id: actor.id, email: actor.email, name: actor.email, slug: settingsMode ? 'settings' : activeSlug, title: settingsMode ? 'Site settings' : currentPage()?.title || activeSlug, settings: settingsMode }).catch(error => console.warn('Presence could not be updated', error)); };
  queueLiveDraft = () => {
    if (!collabReady) return; clearTimeout(collabTimer);
    collabTimer = setTimeout(() => { syncInlineEdits(); if (!collabReady) return; const payload = { client_id: collabKey, user_id: actor.id, email: actor.email, slug: settingsMode ? 'settings' : activeSlug, title: settingsMode ? 'Site settings' : currentPage()?.title || activeSlug, settings_mode: settingsMode, blocks: settingsMode ? undefined : activeBlocks, settings_data: settingsMode ? settings : undefined, at: Date.now() }; collab.send({ type: 'broadcast', event: 'draft', payload }).catch(error => console.warn('Live draft could not be broadcast', error)); }, 500);
  };
  const receiveDraft = payload => {
    if (!payload || payload.user_id === actor.id || payload.client_id === collabKey) return;
    const name = payload.email || 'Another editor';
    if (payload.settings_mode !== settingsMode || payload.slug !== (settingsMode ? 'settings' : activeSlug)) { setLiveNotice(name + ' is editing ' + (payload.title || 'another page') + '.'); return; }
    if (isPreviewEditing() || localEditedSinceRemote) { pendingDraft = payload; setLiveNotice(name + ' has live draft changes.', true); return; }
    applyRemoteDraft(payload);
  };
  const receiveSaved = async payload => {
    if (!payload || payload.user_id === actor.id) return;
    const name = payload.email || 'Another editor';
    if (payload.settings_mode === settingsMode && payload.slug === (settingsMode ? 'settings' : activeSlug) && !dirty && !editingNew) { await refreshData(false); status(name + ' saved this page. Loaded the saved version.'); return; }
    setLiveNotice(name + ' saved changes to ' + (payload.title || 'another page') + '.');
  };
  const sendSaved = payload => { if (!collabReady || !collab) return; collab.send({ type: 'broadcast', event: 'saved', payload: { ...payload, user_id: actor.id, email: actor.email, at: Date.now() } }).catch(error => console.warn('Saved notice could not be broadcast', error)); };
  const startCollab = () => {
    if (!sb || !actor || collab) return;
    collab = sb.channel(collabTopic, { config: { presence: { key: collabKey } } });
    collab.on('presence', { event: 'sync' }, renderPresence);
    collab.on('broadcast', { event: 'draft' }, event => receiveDraft(event.payload));
    collab.on('broadcast', { event: 'saved' }, event => receiveSaved(event.payload));
    collab.subscribe(async status => {
      if (status === 'SUBSCRIBED') { collabReady = true; await trackPresence(); renderPresence(); }
      else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) { collabReady = false; setCollabState('Live collaboration unavailable'); }
    });
    window.addEventListener('beforeunload', () => { try { collab?.untrack(); sb.removeChannel(collab); } catch {} });
  };
  const savePage = async publish => {
    const page = currentPage(); if (!page) return;
    try {
      syncInlineEdits();
      let slug = page.is_home ? 'home' : page.slug;
      if (editingNew) { const el = $('pSlug'); slug = (el ? el.value : page._draftSlug || page.slug).trim().toLowerCase(); }
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) throw new Error('Use lowercase letters, numbers, and hyphens for the page address.');
      if (slug === 'home' && !page.is_home) throw new Error('The home address is reserved.');
      if (pages.some(p => p !== page && p.slug === slug)) throw new Error('That page address is already in use.');
      const parent = page.is_home ? null : (page.parent_slug || null);
      if (parent) { const parentPage = pages.find(p => p.slug === parent); if (!parentPage) throw new Error('Choose an existing section.'); if (parentPage.parent_slug) throw new Error('Choose a top-level section as the parent.'); if (parent === slug) throw new Error('A page cannot be inside itself.'); }
      const row = { ...pageRowFrom(page, slug, publish), blocks: clone(activeBlocks) };
      let before = null, after = null;
      if (editingNew) {
        const saved = await sb.from('aa_site_pages').insert(row).select('*').single(); if (saved.error) throw saved.error;
        after = saved.data;
        await recordRevision('page', slug, 'create', null, after);
        await sb.from('aa_audit_log').insert({ actor_user_id: actor.id, action: 'site_page_created', entity_type: 'site_page', entity_id: slug, details: { title: row.title, published: row.published } });
        activeSlug = slug; editingNew = false;
      } else {
        const current = await sb.from('aa_site_pages').select('*').eq('slug', page.slug).maybeSingle(); if (current.error) throw current.error; before = current.data;
        if (!before) throw new Error('This page no longer exists. Reload the Site Builder.');
        if (page.updated_at && before.updated_at !== page.updated_at) throw new Error('This page changed in another session. Reload it before saving.');
        const saved = await sb.from('aa_site_pages').update(row).eq('slug', page.slug).eq('updated_at', before.updated_at).select('*').maybeSingle();
        if (saved.error) throw saved.error; after = saved.data;
        if (!after) throw new Error('This page changed in another session. Reload it before saving.');
        await recordRevision('page', slug, publish ? 'publish' : 'draft', before, after);
        await sb.from('aa_audit_log').insert({ actor_user_id: actor.id, action: 'site_page_updated', entity_type: 'site_page', entity_id: slug, details: { title: row.title, published: row.published } });
        activeSlug = slug;
      }
      dirty = false; localEditedSinceRemote = false;
      await refreshData(false);
      status((row.published ? 'Published' : 'Saved draft') + ' “' + row.title + '”.');
      setSaveLocation('Saved in Supabase → aa_site_pages · ' + slug + ' · ' + formatWhen(nowIso()));
      sendSaved({ slug, title: row.title, settings_mode: false });
      return true;
    } catch (error) { status(error.message || 'Could not save the page.', true); return false; }
  };
  const deleteActivePage = async () => {
    const page = currentPage(); if (!page || page.is_home) return;
    if (editingNew) { if (dirty && !confirm('Discard this new page?')) return; pages = pages.filter(p => p !== page); editingNew = false; dirty = false; activeSlug = null; const next = pages.find(p => p.is_home) || pages[0]; if (next) openPage(next); else { renderTree(); updatePageHead(); renderPreview(); renderInspector(); } return; }
    if (!confirm('Delete “' + page.title + '” and any pages inside it?')) return;
    const { error } = await sb.from('aa_site_pages').delete().eq('slug', page.slug); if (error) { status(error.message, true); return; }
    await sb.from('aa_audit_log').insert({ actor_user_id: actor.id, action: 'site_page_deleted', entity_type: 'site_page', entity_id: page.slug });
    activeSlug = null; await refreshData(); status('Deleted ' + page.title + '.');
  };
  const movePage = async (page, delta) => {
    if (page._draftSlug) { status('Save the new page before reordering.', true); return; }
    const siblings = pages.filter(p => (p.parent_slug || null) === (page.parent_slug || null) && p.is_home === page.is_home).sort(order);
    const i = siblings.findIndex(p => p.slug === page.slug), j = i + delta;
    if (i < 0 || j < 0 || j >= siblings.length) return;
    const a = siblings[i], b = siblings[j], old = a.page_order; a.page_order = b.page_order; b.page_order = old;
    const results = await Promise.all([a, b].map(p => sb.from('aa_site_pages').update({ page_order: p.page_order, updated_by: actor.id }).eq('slug', p.slug)));
    const error = results.find(r => r.error)?.error;
    if (error) { status(error.message || 'Could not save page order.', true); return; }
    renderTree(); status('Page order saved.');
  };

  const saveSettings = async () => {
    try {
      const s = settings;
      const row = settingsRowFrom(s);
      let before = null, after = null;
      const current = await sb.from('aa_site_settings').select('*').eq('singleton', true).maybeSingle(); if (current.error) throw current.error; before = current.data;
      if (before) {
        if (s.updated_at && before.updated_at !== s.updated_at) throw new Error('Site settings changed in another session. Reload before saving.');
        const saved = await sb.from('aa_site_settings').update(row).eq('singleton', true).eq('updated_at', before.updated_at).select('*').maybeSingle();
        if (saved.error) throw saved.error; after = saved.data;
      } else {
        const saved = await sb.from('aa_site_settings').insert(row).select('*').single();
        if (saved.error) throw saved.error; after = saved.data;
      }
      if (!after) throw new Error('Site settings changed in another session. Reload before saving.');
      await recordRevision('settings', 'singleton', 'settings', before, after);
      await sb.from('aa_audit_log').insert({ actor_user_id: actor.id, action: 'site_settings_updated', entity_type: 'site_settings', details: { site_name: row.site_name } });
      settings = { ...s, ...after }; dirty = false; localEditedSinceRemote = false; refreshPreview(); renderInspector(); updatePageHead();
      status('Site-wide settings saved.'); setSaveLocation('Saved in Supabase → aa_site_settings · ' + formatWhen(nowIso())); sendSaved({ slug: 'settings', title: 'Site settings', settings_mode: true });
    } catch (error) { status(error.message || 'Could not save settings.', true); }
  };

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !docMode && document.body.classList.contains('sb-fullscreen')) { event.preventDefault(); toggleFullscreen(); }
  });

  window.AA_SiteBuilder = {
    init: async (client, user) => {
      sb = client; actor = user; buildShell();
      try { await refreshData(); } catch (error) { status(error.message || 'Site Builder could not load. Apply the site builder migration first.', true); }
      startCollab();
    }
  };
})();
