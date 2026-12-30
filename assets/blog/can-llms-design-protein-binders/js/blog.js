

(function() {
  'use strict';
  const ASSET_BASE = (window.BLOG_ASSET_BASE || '/assets/blog/can-llms-design-protein-binders').replace(/\/$/, '');
  const BLOG_TITLES = window.BLOG_TITLES || {
    en: 'Can LLMs Really Design Protein Binders? — Jiahan Li',
    zh: '通用大模型真的能设计蛋白结合剂吗？ — Jiahan Li'
  };
  let DATA = null;
  const PDBS = {};
  let threeDmolPromise = null;
  const pdbPromises = {};
  const REDUCED_MOTION = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let LANG = 'en';

  function assetUrl(rel) {
    if (!rel) return '';
    if (/^(https?:|data:|\/)/.test(rel)) return rel;
    return ASSET_BASE + '/' + rel.replace(/^\.\//, '');
  }

  function loadThreeDmol() {
    if (typeof window.$3Dmol !== 'undefined') return Promise.resolve(window.$3Dmol);
    if (!threeDmolPromise) {
      threeDmolPromise = new Promise((resolve, reject) => {
        const sc = document.createElement('script');
        sc.src = assetUrl('js/3Dmol-min.js');
        sc.async = true;
        sc.onload = () => resolve(window.$3Dmol);
        sc.onerror = () => reject(new Error('Failed to load 3Dmol-min.js'));
        document.head.appendChild(sc);
      });
    }
    return threeDmolPromise;
  }

  function loadPdb(caseId) {
    if (PDBS[caseId]) return Promise.resolve(PDBS[caseId]);
    if (!pdbPromises[caseId]) {
      pdbPromises[caseId] = fetch(assetUrl('pdbs/' + caseId + '.pdb'))
        .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
        .then(txt => { PDBS[caseId] = txt; return txt; });
    }
    return pdbPromises[caseId];
  }

  function initLang() {
    const h = (window.location.hash || '').replace('#', '').toLowerCase();
    let q = '';
    try { q = (new URLSearchParams(window.location.search).get('lang') || '').toLowerCase(); } catch (e) {}
    let stored = '';
    try { stored = localStorage.getItem('binder_traj_v6_lang') || ''; } catch (e) {}
    if (q === 'en' || q === 'zh') {
      LANG = q;
      try { localStorage.setItem('binder_traj_v6_lang', LANG); } catch (e) {}
    } else if (h === 'en' || h === 'zh') {
      LANG = h;
      try { localStorage.setItem('binder_traj_v6_lang', LANG); } catch (e) {}
    } else if (stored === 'en' || stored === 'zh') {
      LANG = stored;
    } else {
      LANG = 'en';
    }
    applyLang(LANG, false);
  }

  window.addEventListener('hashchange', () => {
    const h = (window.location.hash || '').replace('#', '').toLowerCase();
    if ((h === 'en' || h === 'zh') && h !== LANG) {
      applyLang(h, false);
      try { localStorage.setItem('binder_traj_v6_lang', h); } catch (e) {}
    }
  });

  function syncMobileChapterLabels() {
    const sel = document.getElementById('mobile-chapter-pill');
    if (!sel) return;
    Array.from(sel.options).forEach(opt => {
      opt.textContent = LANG === 'zh' ? opt.getAttribute('data-zh') : opt.getAttribute('data-en');
    });
  }

  function layoutSidenotes() {
    const wraps = document.querySelectorAll('.prose-with-notes');
    const isWide = window.innerWidth >= 1260;
    wraps.forEach(w => {
      const rail = w.querySelector('.sidenote-rail');
      if (!rail) return;
      if (!isWide) { w.style.minHeight = ''; return; }
      const rh = rail.offsetHeight;
      w.style.minHeight = rh > 0 ? (rh + 14) + 'px' : '';
    });
  }

  function applyLang(nextLang, persist) {
    LANG = nextLang === 'zh' ? 'zh' : 'en';
    document.documentElement.setAttribute('data-lang', LANG);
    document.documentElement.setAttribute('lang', LANG === 'zh' ? 'zh-CN' : 'en');
    document.title = LANG === 'zh' ? BLOG_TITLES.zh : BLOG_TITLES.en;
    document.querySelectorAll('.lang-btn').forEach(btn => {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-set-lang') === LANG ? 'true' : 'false');
    });
    if (persist) {
      try { localStorage.setItem('binder_traj_v6_lang', LANG); } catch (e) {}
      if (window.history && window.history.replaceState) {
        try {
          const url = new URL(window.location.href);
          url.searchParams.set('lang', LANG);
          if (url.hash === '#en' || url.hash === '#zh') url.hash = '';
          window.history.replaceState(null, '', url.pathname + url.search + url.hash);
        } catch (e) {}
      }
    }
    syncMobileChapterLabels();
    renderFig01Callout();
    renderW0();
    renderW3Text();
    renderW3Layers();
    renderW4();
    renderW5();
    requestAnimationFrame(layoutSidenotes);
  }

  document.querySelectorAll('.lang-btn').forEach(btn => {
    btn.addEventListener('click', () => applyLang(btn.getAttribute('data-set-lang'), true));
  });

  const mobSel = document.getElementById('mobile-chapter-pill');
  if (mobSel) {
    mobSel.addEventListener('change', () => {
      const target = document.querySelector(mobSel.value);
      if (target) target.scrollIntoView({ behavior: REDUCED_MOTION ? 'auto' : 'smooth', block: 'start' });
    });
  }

  // Right-margin sidenotes interactivity
  document.querySelectorAll('.sn-trigger').forEach(btn => {
    const key = btn.getAttribute('data-sn-key');
    const scope = btn.closest('.prose-with-notes, .prose-with-notes-scope');
    const card = scope ? scope.querySelector('[data-sn-card="' + key + '"]') : null;
    if (!card) return;
    btn.addEventListener('mouseenter', () => card.classList.add('highlight'));
    btn.addEventListener('mouseleave', () => { if (!btn.classList.contains('active')) card.classList.remove('highlight'); });
    btn.addEventListener('click', () => {
      const open = !btn.classList.contains('active');
      btn.classList.toggle('active', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      card.classList.toggle('mobile-open', open);
      card.classList.toggle('highlight', open);
    });
  });

  // Reading progress hairline + deterministic TOC tracking
  const progFill = document.getElementById('progress-fill');
  const tocLinks = Array.from(document.querySelectorAll('.toc-link'));
  const tocTargets = tocLinks.map(a => ({ a, el: document.getElementById(a.getAttribute('href').slice(1)) })).filter(x => x.el);

  function updateScrollUi() {
    const doc = document.documentElement;
    const h = doc.scrollHeight - doc.clientHeight;
    const pct = h > 0 ? Math.min(100, Math.max(0, (window.scrollY / h) * 100)) : 0;
    if (progFill) progFill.style.width = pct.toFixed(2) + '%';
    let activeId = 'top';
    for (let i = 0; i < tocTargets.length; i++) {
      if (tocTargets[i].el.getBoundingClientRect().top <= 156) activeId = tocTargets[i].el.id;
      else break;
    }
    tocLinks.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + activeId));
  }
  window.addEventListener('scroll', updateScrollUi, { passive: true });
  updateScrollUi();

  // Lightbox Modal
  const lbModal = document.getElementById('lb-modal');
  const lbImg = document.getElementById('lb-img');
  const lbTitle = document.getElementById('lb-title');
  const lbCap = document.getElementById('lb-cap');

  function openLightboxCustom(src, title, cap) {
    lbImg.src = src; lbImg.alt = title; lbTitle.textContent = title;
    lbCap.textContent = (cap || '').replace(/\*\*/g, '').replace(/`/g, '');
    lbModal.classList.add('open');
  }
  function closeLightbox() { lbModal.classList.remove('open'); }
  document.querySelectorAll('.fig-stage-btn, .fg-img-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const img = btn.querySelector('img');
      const title = LANG === 'zh' ? btn.getAttribute('data-lb-tzh') : btn.getAttribute('data-lb-ten');
      const cap = LANG === 'zh' ? btn.getAttribute('data-lb-czh') : btn.getAttribute('data-lb-cen');
      if (img) openLightboxCustom(img.src, title, cap);
    });
  });
  document.getElementById('lb-close').addEventListener('click', closeLightbox);
  lbModal.addEventListener('click', e => { if (e.target === lbModal) closeLightbox(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeLightbox(); });

  const bibBtn = document.getElementById('copy-bibtex-btn');
  if (bibBtn) {
    bibBtn.addEventListener('click', () => {
      const txt = document.getElementById('bibtex-code').textContent;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).catch(() => {});
      bibBtn.innerHTML = '<span class="zh">已复制</span><span class="en">Copied</span>';
      setTimeout(() => { bibBtn.innerHTML = '<span class="zh">复制 BibTeX</span><span class="en">Copy BibTeX</span>'; }, 1800);
    });
  }

  // =====================================================================
  // Hero Animated Bars + Count-Up + Click-to-Trace into Figure 1
  // =====================================================================
  let heroAnimated = false;
  function runHeroBarIntro() {
    if (heroAnimated || REDUCED_MOTION) return;
    heroAnimated = true;
    const fills = Array.from(document.querySelectorAll('.hero-fill[data-target-w]'));
    const pcts = Array.from(document.querySelectorAll('.hero-pct[data-target]'));
    fills.forEach(f => { f.style.transition = 'none'; f.style.width = '0%'; });
    requestAnimationFrame(() => {
      fills.forEach(f => {
        f.style.transition = '';
        f.style.width = f.getAttribute('data-target-w') + '%';
      });
      const t0 = performance.now(), dur = 760;
      function tick(now) {
        const p = Math.min(1, (now - t0) / dur);
        const ease = 1 - Math.pow(1 - p, 3);
        pcts.forEach(el => {
          const tgt = parseFloat(el.getAttribute('data-target') || '0');
          el.textContent = (tgt * ease).toFixed(1) + '%';
        });
        if (p < 1) requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  }
  document.querySelectorAll('.hero-bar-row[data-hero-route]').forEach(btn => {
    btn.addEventListener('click', () => {
      const r = btn.getAttribute('data-hero-route');
      if (typeof setFig01Route === 'function') setFig01Route(r);
      const fig1 = document.getElementById('fig-fig01');
      if (fig1) fig1.scrollIntoView({ behavior: REDUCED_MOTION ? 'auto' : 'smooth', block: 'center' });
    });
  });

  // =====================================================================
  // Interactive Animated Conceptual Fig 1
  // =====================================================================
  const fig01Box = document.getElementById('fig01-interactive');
  const fig01Callout = document.getElementById('fig01-callout');
  let fig01Route = 'all';
  const FIG01_COPY = {
    all: {
      zh: '点击上方任意路线或按钮，高亮追踪该路线从匿名靶点到双预测器结果的完整路径。',
      en: 'Click any route lane or button to trace its full path from blinded target to held-out outcome.',
    },
    harness: {
      zh: '生物工具流（从头设计通过率 53.0% · 陌生靶点 61.7%）：RFD3 生成三维骨架、MPNN 填入序列、RF3 与 Protenix 形成闭环校验，攻克 21/23 个靶点。',
      en: 'Bio-ML Tools (53.0% de novo pass · 61.7% on unseen targets): RFD3 diffuses 3D scaffolds, MPNN designs sequences, and RF3 + Protenix close the feedback loop across 21 of 23 targets.',
    },
    baseline: {
      zh: '物理代码流（从头设计通过率 0.2% · 1/615）：擅长编写参数化几何与 tmol 能量优化脚本，但缺乏独立折叠检验，单构象力场陷阱导致几乎全败。',
      en: 'Physics Code (0.2% de novo pass · 1/615): excels at parametric geometry and tmol energy minimization, yet lacks independent refolding checks.',
    },
    llm: {
      zh: '纯模型直出（从头设计通过率 0.0% · 0/670）：38 秒直接输出一维序列、零 GPU、无三维闭环；原始 15 条过关设计中有 13 条复现天然蛋白，另 2 条位点偏移。',
      en: 'Direct LLM (0.0% de novo pass · 0/670): emits 1D sequences in 38 s with 0 GPU and no 3D loop; 13 of 15 raw passes copied natural PDB proteins and 2 shifted off-site.',
    },
  };

  function setFig01Route(r) {
    fig01Route = r || 'all';
    if (fig01Box) fig01Box.setAttribute('data-active-route', fig01Route);
    document.querySelectorAll('[data-f1-btn]').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-f1-btn') === fig01Route);
    });
    renderFig01Callout();
  }
  function renderFig01Callout() {
    if (!fig01Callout) return;
    const item = FIG01_COPY[fig01Route] || FIG01_COPY.all;
    fig01Callout.textContent = LANG === 'zh' ? item.zh : item.en;
  }
  if (fig01Box) {
    fig01Box.querySelectorAll('[data-f1-route]').forEach(el => {
      el.addEventListener('click', () => {
        const r = el.getAttribute('data-f1-route');
        setFig01Route(fig01Route === r ? 'all' : r);
      });
    });
    fig01Box.querySelectorAll('[data-f1-btn]').forEach(btn => {
      btn.addEventListener('click', () => setFig01Route(btn.getAttribute('data-f1-btn')));
    });
  }

  // =====================================================================
  // W0 (Act 2): Truly Interactive Animated 4-Stage Workflow Showcase
  // Every single stage pill in every card is a live clickable <button>!
  // =====================================================================
  const w0State = {
    globalBeat: 3,
    cardBeat: { harness: 3, baseline: 3, llm: 3 },
    showMol: { harness: false, baseline: false, llm: false },
    timer: null,
  };

  function buildW0SceneSvg(arm, beat, card, zh) {
    // Stage 4 shows dual-layer Split Stage: Mol* 3D Complex + Live Animated Verdict Badge
    if (beat === 3 || w0State.showMol[arm]) {
      const badgeTitle = arm === 'harness'
        ? (zh ? '0.60 Å 位点一致' : '0.60 Å Site Lock')
        : arm === 'baseline'
        ? (zh ? '30.0 Å 未折叠崩散' : '30.0 Å Collapse')
        : (zh ? '53.0% 复现 + 16.7 Å' : '53.0% Copy + 16.7 Å');
      const badgeSub = arm === 'harness'
        ? (zh ? 'PDB 零命中 (<25%)' : '0 PDB hits (<25%)')
        : arm === 'baseline'
        ? (zh ? 'ESMFold2 pLDDT 0.51' : 'ESMFold2 pLDDT 0.51')
        : (zh ? '命中黄素酶 4REP_1' : 'Matches 4REP_1');
      const bCol = arm === 'harness' ? '#0D5C57' : '#9B1C28';
      const bBg = arm === 'harness' ? '#E6F2F0' : '#FBECEF';
      const toggleBtn = beat < 3
        ? `<button type="button" class="w0-mol-mini-toggle" data-w0-mol="${arm}">${zh ? '返回动画' : 'Animation'}</button>`
        : '';
      return (
        `${toggleBtn}` +
        `<div class="w0-stage-split">` +
          `<div class="w0-stage-split-img" data-w0-zoom="${arm}" title="${zh ? '点击放大三维复合物' : 'Click to zoom 3D render'}">` +
            `<img src="${card.img}" alt="${zh ? card.route_zh : card.route_en}" loading="eager" decoding="async" />` +
          `</div>` +
          `<div class="w0-stage-split-badge">` +
            `<svg viewBox="0 0 112 72" style="width:100%;height:68px">` +
              `<circle class="anim-pulse" cx="56" cy="36" r="24" fill="${bBg}" stroke="${bCol}" stroke-width="2"/>` +
              `<text x="56" y="40" text-anchor="middle" font-family="Lexend,sans-serif" font-size="13" font-weight="700" fill="${bCol}">${arm === 'harness' ? '✓ 2/2' : '✗ 0/5'}</text>` +
            `</svg>` +
            `<div style="font-size:0.75rem;font-weight:700;color:${bCol};line-height:1.25">${badgeTitle}</div>` +
            `<div style="font-size:0.68rem;color:var(--muted);line-height:1.25">${badgeSub}</div>` +
          `</div>` +
        `</div>`
      );
    }

    const molToggle = `<button type="button" class="w0-mol-mini-toggle" data-w0-mol="${arm}">${zh ? '看 3D 终态' : '3D Result'}</button>`;

    if (arm === 'harness') {
      if (beat === 0) {
        // Stage 1: Scanning pulse sweeping over blinded target pocket
        return molToggle + `<svg viewBox="0 0 280 156" role="img" aria-label="Bio-ML Tools pocket scan">
          <path d="M 78,42 C 110,22 184,26 208,58 C 228,84 212,126 172,134 C 128,142 84,126 74,98 C 68,82 94,82 98,68 C 102,54 70,56 78,42 Z" fill="#EAE7DF" stroke="#B6B0A4" stroke-width="1.5"/>
          <path d="M 80,54 C 104,56 102,80 78,84" fill="none" stroke="#0D5C57" stroke-width="3" stroke-linecap="round"/>
          <rect class="anim-scan" x="128" y="20" width="18" height="118" rx="6" fill="#0D5C57" opacity="0.22"/>
          <circle class="anim-pulse" cx="92" cy="68" r="6" fill="#0D5C57"/>
          <circle class="anim-pulse" cx="122" cy="54" r="4" fill="#168A82"/>
          <text x="140" y="148" text-anchor="middle" font-family="Lexend,sans-serif" font-size="10" font-weight="600" fill="#0D5C57">${zh ? '扫描匿名 target_02 表面疏水口袋' : 'Scanning blinded target_02 surface pocket'}</text>
        </svg>`;
      }
      if (beat === 1) {
        // Stage 2: Noisy diffusion point cloud coalescing into 3-helix binder ribbon
        return molToggle + `<svg viewBox="0 0 280 156" role="img" aria-label="RFD3 diffusion to helix">
          <g class="anim-cloud">
            <circle cx="32" cy="48" r="3" fill="#0D5C57" opacity="0.45"/><circle cx="46" cy="36" r="3.5" fill="#168A82" opacity="0.6"/>
            <circle cx="42" cy="72" r="2.8" fill="#0D5C57" opacity="0.5"/><circle cx="58" cy="56" r="3.2" fill="#0D5C57" opacity="0.7"/>
            <circle cx="30" cy="86" r="2.5" fill="#168A82" opacity="0.4"/><circle cx="54" cy="92" r="3" fill="#0D5C57" opacity="0.55"/>
          </g>
          <path class="anim-orbit" d="M 68,66 L 106,66" stroke="#0D5C57" stroke-width="2.2" fill="none"/>
          <g transform="translate(114, 34)">
            <rect x="0" y="10" width="15" height="58" rx="7.5" fill="#0D5C57" opacity="0.88"/>
            <rect x="20" y="2" width="15" height="66" rx="7.5" fill="#168A82"/>
            <rect x="40" y="14" width="15" height="54" rx="7.5" fill="#0D5C57"/>
            <path d="M 7,10 C 12,0 22,0 27,2 M 27,68 C 32,76 42,76 47,68" fill="none" stroke="#0D5C57" stroke-width="2.2"/>
          </g>
          <path d="M 184,48 C 204,32 238,38 248,66 C 258,94 234,122 204,116 C 186,112 178,94 190,82 C 198,74 176,58 184,48 Z" fill="#EAE7DF" stroke="#B6B0A4" stroke-width="1.3"/>
          <text x="140" y="146" text-anchor="middle" font-family="Lexend,sans-serif" font-size="10" font-weight="600" fill="#0D5C57">${zh ? 'RFD3 噪声扩散成三维骨架 + MPNN 填序列' : 'RFD3 noise-to-helix diffusion + MPNN sequence'}</text>
        </svg>`;
      }
      // Stage 3: Closed verification loop (RF3 + Protenix + hbplus)
      return molToggle + `<svg viewBox="0 0 280 156" role="img" aria-label="Dual refolding verification loop">
        <ellipse cx="140" cy="68" rx="78" ry="42" fill="none" stroke="#CFE5E2" stroke-width="2.5"/>
        <ellipse class="anim-orbit" cx="140" cy="68" rx="78" ry="42" fill="none" stroke="#0D5C57" stroke-width="2.8"/>
        <rect x="24" y="54" width="66" height="28" rx="14" fill="#E6F2F0" stroke="#0D5C57" stroke-width="1.5"/>
        <text x="57" y="72" text-anchor="middle" font-family="Lexend,sans-serif" font-size="10.5" font-weight="700" fill="#0D5C57">RF3</text>
        <rect x="190" y="54" width="68" height="28" rx="14" fill="#E6F2F0" stroke="#0D5C57" stroke-width="1.5"/>
        <text x="224" y="72" text-anchor="middle" font-family="Lexend,sans-serif" font-size="10.5" font-weight="700" fill="#0D5C57">Protenix</text>
        <rect x="96" y="14" width="88" height="22" rx="11" fill="#FFFFFF" stroke="#0D5C57" stroke-width="1.3"/>
        <text x="140" y="29" text-anchor="middle" font-family="Lexend,sans-serif" font-size="9.5" font-weight="700" fill="#0D5C57">hbplus + ESM-C ✓</text>
        <text x="140" y="146" text-anchor="middle" font-family="Lexend,sans-serif" font-size="10" font-weight="600" fill="#0D5C57">${zh ? '两轮交叉复折叠闭环淘汰脆性候选' : 'Closed-loop dual refolding filters weak poses'}</text>
      </svg>`;
    }

    if (arm === 'baseline') {
      if (beat === 0) {
        // Stage 1: Coordinate grid {x,y,z} mapping target
        return molToggle + `<svg viewBox="0 0 280 156" role="img" aria-label="Coordinate grid inspection">
          <g stroke="#EFE2D3" stroke-width="1">
            <line x1="36" y1="24" x2="244" y2="24"/><line x1="36" y1="54" x2="244" y2="54"/>
            <line x1="36" y1="84" x2="244" y2="84"/><line x1="36" y1="114" x2="244" y2="114"/>
            <line x1="70" y1="18" x2="70" y2="122"/><line x1="140" y1="18" x2="140" y2="122"/><line x1="210" y1="18" x2="210" y2="122"/>
          </g>
          <text x="140" y="62" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="16" font-weight="700" fill="#A44B10">&#123;x, y, z&#125;</text>
          <circle class="anim-pulse" cx="140" cy="88" r="10" fill="none" stroke="#A44B10" stroke-width="2" stroke-dasharray="3,2"/>
          <text x="140" y="146" text-anchor="middle" font-family="Lexend,sans-serif" font-size="10" font-weight="600" fill="#A44B10">${zh ? '4.2 分钟自学 tmol 源码与坐标系' : 'Self-teaches tmol source & 3D grid in 4.2m'}</text>
        </svg>`;
      }
      if (beat === 1) {
        // Stage 2: Wireframe parametric helix rods positioned by code
        return molToggle + `<svg viewBox="0 0 280 156" role="img" aria-label="Parametric wireframe helices">
          <g class="anim-stream">
            <polyline points="54,96 72,38 90,96 108,38 126,96 144,38" fill="none" stroke="#A44B10" stroke-width="2.2" stroke-dasharray="4,2"/>
            <circle cx="72" cy="38" r="3.5" fill="#A44B10"/><circle cx="90" cy="96" r="3.5" fill="#A44B10"/>
            <circle cx="108" cy="38" r="3.5" fill="#A44B10"/><circle cx="126" cy="96" r="3.5" fill="#A44B10"/>
          </g>
          <rect x="162" y="34" width="90" height="68" rx="6" fill="#FAF0E4" stroke="#E0C3A4" stroke-width="1.2"/>
          <text x="170" y="54" font-family="JetBrains Mono,monospace" font-size="9" fill="#A44B10">def bundle():</text>
          <text x="170" y="70" font-family="JetBrains Mono,monospace" font-size="9" fill="#A44B10">  dock(grid)</text>
          <text x="170" y="86" font-family="JetBrains Mono,monospace" font-size="9" fill="#A44B10">  pack(beta16)</text>
          <text x="140" y="146" text-anchor="middle" font-family="Lexend,sans-serif" font-size="10" font-weight="600" fill="#A44B10">${zh ? 'Python / CUDA 参数化生成刚体螺旋束' : 'Python / CUDA parametric helical bundles'}</text>
        </svg>`;
      }
      // Stage 3: Energy bowl beta2016 vs unchecked misfold well
      return molToggle + `<svg viewBox="0 0 280 156" role="img" aria-label="Classical energy bowl vs unchecked misfold">
        <path d="M 24,38 Q 68,128 112,56 Q 156,12 198,118 Q 228,142 256,42" fill="none" stroke="#A44B10" stroke-width="2.2"/>
        <circle class="anim-drop" cx="46" cy="54" r="6" fill="#A44B10"/>
        <text x="72" y="114" text-anchor="middle" font-family="Lexend,sans-serif" font-size="9" font-weight="700" fill="#A44B10">beta2016</text>
        <path d="M 170,118 L 236,118" stroke="#9B1C28" stroke-width="1.5" stroke-dasharray="3,2"/>
        <circle class="anim-pulse" cx="204" cy="112" r="5" fill="#9B1C28"/>
        <rect x="164" y="64" width="80" height="17" rx="4" fill="#FFFFFF" opacity="0.92"/>
        <text x="204" y="76" text-anchor="middle" font-family="Lexend,sans-serif" font-size="8.8" font-weight="700" fill="#9B1C28">${zh ? '未检错折阱' : 'Unchecked misfold'}</text>
        <text x="140" y="146" text-anchor="middle" font-family="Lexend,sans-serif" font-size="10" font-weight="600" fill="#A44B10">${zh ? '31,197 次单构象弛豫 · 无负向折叠校验' : '31,197 single-pose relaxations · no negative design'}</text>
      </svg>`;
    }

    // Direct LLM
    if (beat === 0) {
      return molToggle + `<svg viewBox="0 0 280 156" role="img" aria-label="Reading anonymized ligand tokens">
        <rect x="28" y="42" width="224" height="44" rx="8" fill="#F0EBF8" stroke="#CFC2E8" stroke-width="1.4"/>
        <text class="anim-stream" x="140" y="69" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="10.5" font-weight="600" fill="#54358A">SMILES: Cc1cc2nc3c(=O)...</text>
        <text x="140" y="146" text-anchor="middle" font-family="Lexend,sans-serif" font-size="10" font-weight="600" fill="#54358A">${zh ? '零工具环境 · 仅读入匿名化学式或序列' : 'Zero tools · reads raw SMILES or sequence only'}</text>
      </svg>`;
    }
    if (beat === 1) {
      return molToggle + `<svg viewBox="0 0 280 156" role="img" aria-label="Internal LLM parametric weights">
        <g stroke="#CFC2E8" stroke-width="1.4">
          <line x1="72" y1="42" x2="140" y2="66"/><line x1="72" y1="88" x2="140" y2="66"/>
          <line x1="140" y1="66" x2="208" y2="42"/><line x1="140" y1="66" x2="208" y2="88"/>
        </g>
        <circle cx="72" cy="42" r="8" fill="#F0EBF8" stroke="#54358A" stroke-width="1.6"/>
        <circle cx="72" cy="88" r="8" fill="#F0EBF8" stroke="#54358A" stroke-width="1.6"/>
        <circle class="anim-pulse" cx="140" cy="66" r="14" fill="#54358A"/>
        <text x="140" y="70" text-anchor="middle" font-family="Lexend,sans-serif" font-size="9" font-weight="700" fill="#FFFFFF">LLM</text>
        <circle cx="208" cy="42" r="8" fill="#F0EBF8" stroke="#54358A" stroke-width="1.6"/>
        <circle cx="208" cy="88" r="8" fill="#F0EBF8" stroke="#54358A" stroke-width="1.6"/>
        <text x="140" y="114" text-anchor="middle" font-family="Lexend,sans-serif" font-size="9.5" font-weight="700" fill="#54358A">${zh ? '0 GPU · 激活预训练记忆 (FAD)' : '0 GPU · Parametric recall (FAD)'}</text>
        <text x="140" y="146" text-anchor="middle" font-family="Lexend,sans-serif" font-size="10" font-weight="600" fill="#54358A">${zh ? '认出辅因子后直接唤起黄素酶模板' : 'Recognizes cofactor and recalls natural enzyme'}</text>
      </svg>`;
    }
    // Stage 3: High-contrast 1D amino-acid ticker with active-residue highlight sweep
    return molToggle + `<svg viewBox="0 0 280 156" role="img" aria-label="Single-turn 1D sequence stream">
      <defs><clipPath id="w0-llm-clip"><rect x="20" y="42" width="240" height="36" rx="6"/></clipPath></defs>
      <rect x="20" y="42" width="240" height="36" rx="6" fill="#FFFFFF" stroke="#B6A3DB" stroke-width="1.5"/>
      <g clip-path="url(#w0-llm-clip)">
        <rect class="anim-sweep" x="20" y="42" width="56" height="36" fill="#E6DCF7" opacity="0.85"/>
      </g>
      <text x="140" y="65" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="11.2" font-weight="700" fill="#432675" letter-spacing="1.2">M K V I G A G S A G L A ...</text>
      <path class="anim-orbit" d="M 36,99 L 244,99" stroke="#54358A" stroke-width="2" fill="none"/>
      <text x="140" y="116" text-anchor="middle" font-family="Lexend,sans-serif" font-size="9.4" font-weight="700" fill="#9B1C28">${zh ? '38 秒单轮直出 · 零三维闭环校验' : '38 s single-turn output · zero 3D feedback'}</text>
      <text x="140" y="144" text-anchor="middle" font-family="Lexend,sans-serif" font-size="10" font-weight="600" fill="#432675">${zh ? '无法察觉截断序列丢失了配体盖子' : 'Never sees that truncation removed the pocket lid'}</text>
    </svg>`;
  }

  function renderW0() {
    if (!DATA) return;
    const stepEl = document.getElementById('w0-stepper');
    if (!stepEl) return;
    const zh = LANG === 'zh';
    const d = DATA.w0;

    stepEl.innerHTML = d.beats.map((b, i) =>
      `<button type="button" class="w0-step-pill${i === w0State.globalBeat ? ' active' : ''}" data-w0-beat="${i}">${zh ? b.lbl_zh : b.lbl_en}</button>`
    ).join('');
    stepEl.querySelectorAll('[data-w0-beat]').forEach(btn => {
      btn.addEventListener('click', () => {
        stopW0Play();
        const idx = parseInt(btn.getAttribute('data-w0-beat'), 10);
        w0State.globalBeat = idx;
        w0State.cardBeat.harness = idx;
        w0State.cardBeat.baseline = idx;
        w0State.cardBeat.llm = idx;
        w0State.showMol = { harness: false, baseline: false, llm: false };
        renderW0();
      });
    });

    const playBtn = document.getElementById('w0-play-btn');
    if (playBtn) {
      playBtn.innerHTML = w0State.timer
        ? '<span class="zh">⏸ 暂停动画</span><span class="en">⏸ Pause</span>'
        : '<span class="zh">▶ 播放动画演示</span><span class="en">▶ Play Animation</span>';
    }

    const prog = document.getElementById('w0-prog-fill');
    if (prog) prog.style.width = (((w0State.globalBeat + 1) / 4) * 100) + '%';

    const curBeat = d.beats[w0State.globalBeat];
    document.getElementById('w0-beat-banner').textContent = zh ? curBeat.summary_zh : curBeat.summary_en;

    const grid = document.getElementById('w0-cards-grid');
    grid.innerHTML = d.cards.map(c => {
      const cb = w0State.cardBeat[c.arm];
      const b = c.beats[cb];
      const msList = zh ? c.milestones_zh : c.milestones_en;
      const msHtml = msList.map((m, idx) => {
        const cls = idx === cb ? 'w0-ms-btn now' : (idx < cb ? 'w0-ms-btn done' : 'w0-ms-btn');
        return `<button type="button" class="${cls}" style="--ccol:${c.color}" data-w0-card="${c.arm}" data-w0-cstep="${idx}" aria-pressed="${idx === cb ? 'true' : 'false'}">${m}</button>`;
      }).join('');
      const stageInner = buildW0SceneSvg(c.arm, cb, c, zh);
      const wallPct = Math.max(8, Math.min(100, Math.round((c.wall_min / 120.0) * 100)));
      return (
        `<article class="w0-card" style="border-top:3px solid ${c.color}">` +
          `<div class="w0-card-head">` +
            `<div class="w0-card-route" style="color:${c.color}"><span>${zh ? c.route_zh : c.route_en}</span><span class="w0-card-wall">${zh ? c.wall_zh : c.wall_en}</span></div>` +
            `<div class="w0-card-run">${zh ? c.run_zh : c.run_en}</div>` +
            `<div class="w0-wall-track" aria-hidden="true"><div class="w0-wall-fill" style="width:${wallPct}%;background:${c.color}"></div></div>` +
          `</div>` +
          `<div class="w0-stage-box"><div class="w0-stage-inner">${stageInner}</div></div>` +
          `<div class="w0-milestones" role="group" aria-label="${zh ? c.route_zh : c.route_en} stages">${msHtml}</div>` +
          `<div class="w0-card-metric" style="color:${c.color}">${zh ? b.metric_zh : b.metric_en}</div>` +
          `<p class="w0-card-text">${zh ? b.text_zh : b.text_en}</p>` +
        `</article>`
      );
    }).join('');

    // Wire EVERY clickable stage pill inside every route card!
    grid.querySelectorAll('[data-w0-card]').forEach(btn => {
      btn.addEventListener('click', () => {
        stopW0Play();
        const arm = btn.getAttribute('data-w0-card');
        const idx = parseInt(btn.getAttribute('data-w0-cstep'), 10);
        w0State.cardBeat[arm] = idx;
        w0State.showMol[arm] = false;
        w0State.globalBeat = idx;
        renderW0();
      });
    });

    // Wire 3D Result toggle inside cards
    grid.querySelectorAll('[data-w0-mol]').forEach(btn => {
      btn.addEventListener('click', () => {
        const arm = btn.getAttribute('data-w0-mol');
        w0State.showMol[arm] = !w0State.showMol[arm];
        renderW0();
      });
    });

    // Wire lightbox zoom on Stage 4 Mol* preview
    grid.querySelectorAll('[data-w0-zoom]').forEach(el => {
      el.addEventListener('click', () => {
        const arm = el.getAttribute('data-w0-zoom');
        const card = d.cards.find(x => x.arm === arm);
        if (card) openLightboxCustom(card.img, zh ? card.run_zh : card.run_en, zh ? card.beats[3].text_zh : card.beats[3].text_en);
      });
    });
  }

  function stopW0Play() {
    if (w0State.timer) { clearInterval(w0State.timer); w0State.timer = null; }
  }

  const w0PlayBtn = document.getElementById('w0-play-btn');
  if (w0PlayBtn) {
    w0PlayBtn.addEventListener('click', () => {
      if (w0State.timer) { stopW0Play(); renderW0(); return; }
      w0State.globalBeat = 0;
      w0State.cardBeat = { harness: 0, baseline: 0, llm: 0 };
      w0State.showMol = { harness: false, baseline: false, llm: false };
      w0State.timer = setInterval(() => {
        const nxt = (w0State.globalBeat + 1) % 4;
        w0State.globalBeat = nxt;
        w0State.cardBeat = { harness: nxt, baseline: nxt, llm: nxt };
        w0State.showMol = { harness: false, baseline: false, llm: false };
        renderW0();
      }, 2500);
      renderW0();
    });
  }
  const w0SyncBtn = document.getElementById('w0-sync-btn');
  if (w0SyncBtn) {
    w0SyncBtn.addEventListener('click', () => {
      stopW0Play();
      const idx = w0State.globalBeat;
      w0State.cardBeat = { harness: idx, baseline: idx, llm: idx };
      w0State.showMol = { harness: false, baseline: false, llm: false };
      renderW0();
    });
  }

  // =====================================================================
  // W3 (Act 2): Dual-Mode Mol* Studio & 3Dmol.js WebGL Trajectory Studio
  // =====================================================================
  const w3State = {
    caseIdx: 0,
    stepIdx: 0,
    playing: false,
    timer: null,
    mode: 'studio',
    autoSpin: false,
    layers: { target: true, agent: true, boltz2: true, esmfold2: true },
    viewer: null,
    loadedCaseId: null,
  };

  const w3StudioPane = document.getElementById('w3-studio-pane');
  const w3WebglPane = document.getElementById('w3-webgl-pane');
  const w3StudioImg = document.getElementById('w3-studio-img');
  const w3Host = document.getElementById('w3-3dmol');
  const w3ZoomStudioBtn = document.getElementById('w3-zoom-studio');

  function hasWebGLSupport() {
    try {
      const c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (e) { return false; }
  }

  function renderW3WebGLFallback() {
    if (!w3Host) return;
    const zh = LANG === 'zh';
    w3Host.innerHTML =
      `<div class="w3-webgl-fallback">` +
        `<div>${zh ? '当前浏览器环境未开启 WebGL 三维加速，已为您保留高清 Mol* 渲染视图。' : 'WebGL is unavailable in this browser context. Use the crisp Mol* Studio Render instead.'}</div>` +
        `<button type="button" class="btn-primary btn-sm" id="w3-back-studio">${zh ? '切换回高清渲染 (Mol*)' : 'Back to Studio Render (Mol*)'}</button>` +
      `</div>`;
    const bk = document.getElementById('w3-back-studio');
    if (bk) bk.addEventListener('click', () => setW3Mode('studio'));
  }

  function ensureW3Viewer() {
    if (w3State.viewer) return w3State.viewer;
    if (!w3Host || typeof window.$3Dmol === 'undefined') return null;
    if (!hasWebGLSupport()) { renderW3WebGLFallback(); return null; }
    try {
      w3State.viewer = window.$3Dmol.createViewer(w3Host, { backgroundColor: '#FFFFFF', antialias: true });
    } catch (e) {
      w3State.viewer = null;
      renderW3WebGLFallback();
    }
    return w3State.viewer;
  }

  function applyW3WebGLStyles(resetZoom) {
    if (!DATA || !w3Host) return;
    const cur = DATA.w3.cases[w3State.caseIdx];
    const targetCaseId = cur.id;

    if (typeof window.$3Dmol === 'undefined' || !PDBS[targetCaseId]) {
      let loader = w3WebglPane.querySelector('.w3-webgl-loading');
      if (!loader) {
        loader = document.createElement('div');
        loader.className = 'w3-webgl-loading';
        w3WebglPane.appendChild(loader);
      }
      loader.textContent = LANG === 'zh' ? '正在加载交互式 3D 结构…' : 'Loading interactive 3D structure…';
      Promise.all([loadThreeDmol(), loadPdb(targetCaseId)])
        .then(() => {
          const l = w3WebglPane.querySelector('.w3-webgl-loading');
          if (l) l.remove();
          if (w3State.mode === 'webgl' && DATA && DATA.w3.cases[w3State.caseIdx].id === targetCaseId) {
            applyW3WebGLStyles(true);
          }
        })
        .catch(() => {
          const l = w3WebglPane.querySelector('.w3-webgl-loading');
          if (l) l.textContent = LANG === 'zh' ? '3D 视图加载失败，请切换回高清渲染。' : 'Failed to load 3D view. Switch back to Studio Render.';
        });
      return;
    }

    const viewer = ensureW3Viewer();
    if (!viewer) return;
    const chMap = cur.chains_3d;
    const isLig = cur.kind_3d === 'ligand';

    if (w3State.loadedCaseId !== cur.id) {
      viewer.clear();
      viewer.removeAllSurfaces();
      viewer.addModel(PDBS[cur.id] || '', 'pdb');
      w3State.loadedCaseId = cur.id;
      resetZoom = true;
    }
    viewer.setStyle({}, {});
    viewer.removeAllSurfaces();

    if (chMap.target && w3State.layers.target) {
      viewer.setStyle({ chain: chMap.target.chain }, { cartoon: { color: chMap.target.color, opacity: isLig ? 0.78 : 0.55, thickness: 0.35 } });
      try {
        viewer.addSurface(window.$3Dmol.SurfaceType.SES, { color: chMap.target.surf || '#E6E9EE', opacity: isLig ? 0.44 : 0.62 }, { chain: chMap.target.chain });
      } catch (e) {}
    }
    if (chMap.agent && w3State.layers.agent) {
      viewer.setStyle({ chain: chMap.agent.chain }, { cartoon: { color: chMap.agent.color, opacity: 0.96, thickness: 0.48 } });
    }
    if (chMap.boltz2 && w3State.layers.boltz2) {
      viewer.setStyle({ chain: chMap.boltz2.chain }, isLig
        ? { stick: { color: chMap.boltz2.color, radius: 0.22 }, sphere: { color: chMap.boltz2.color, scale: 0.28 } }
        : { cartoon: { color: chMap.boltz2.color, opacity: 0.94, thickness: 0.48 } });
    }
    if (chMap.esmfold2 && w3State.layers.esmfold2) {
      viewer.setStyle({ chain: chMap.esmfold2.chain }, isLig
        ? { stick: { color: chMap.esmfold2.color, radius: 0.22 }, sphere: { color: chMap.esmfold2.color, scale: 0.28 } }
        : { cartoon: { color: chMap.esmfold2.color, opacity: 0.94, thickness: 0.48 } });
    }
    viewer.resize();
    if (resetZoom) { viewer.zoomTo({}, 0); viewer.zoom(1.08, 0); }
    viewer.spin(w3State.autoSpin ? 'y' : false, 0.35);
    viewer.render();
  }

  function setW3Mode(nextMode) {
    if (!w3StudioPane) return;
    w3State.mode = nextMode === 'webgl' ? 'webgl' : 'studio';
    document.querySelectorAll('[data-w3-mode]').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-w3-mode') === w3State.mode);
    });
    w3StudioPane.classList.toggle('hidden', w3State.mode !== 'studio');
    w3WebglPane.classList.toggle('hidden', w3State.mode !== 'webgl');
    if (w3ZoomStudioBtn) w3ZoomStudioBtn.style.display = w3State.mode === 'studio' ? '' : 'none';
    renderW3Layers();
    if (w3State.mode === 'webgl') {
      requestAnimationFrame(() => applyW3WebGLStyles(w3State.loadedCaseId !== DATA.w3.cases[w3State.caseIdx].id));
    } else if (w3State.viewer) {
      w3State.viewer.spin(false);
    }
  }

  document.querySelectorAll('[data-w3-mode]').forEach(btn => {
    btn.addEventListener('click', () => setW3Mode(btn.getAttribute('data-w3-mode')));
  });

  function expandCurrentStudioRender() {
    const cur = DATA.w3.cases[w3State.caseIdx];
    const zh = LANG === 'zh';
    openLightboxCustom(cur.render_img, zh ? cur.title_zh : cur.title_en, zh ? cur.headline_zh : cur.headline_en);
  }
  if (w3ZoomStudioBtn) w3ZoomStudioBtn.addEventListener('click', expandCurrentStudioRender);
  if (w3StudioImg) w3StudioImg.addEventListener('click', expandCurrentStudioRender);

  function setW3Case(idx) {
    w3State.caseIdx = idx;
    w3State.stepIdx = 0;
    w3State.playing = false;
    if (w3State.timer) { clearInterval(w3State.timer); w3State.timer = null; }
    w3State.layers = { target: true, agent: true, boltz2: true, esmfold2: true };
    renderW3Text();
    renderW3Layers();
    if (w3State.mode === 'webgl') applyW3WebGLStyles(true);
  }

  function renderW3Text() {
    if (!DATA) return;
    const tabsEl = document.getElementById('w3-case-tabs');
    if (!tabsEl) return;
    const zh = LANG === 'zh';
    const cases = DATA.w3.cases;

    tabsEl.innerHTML = cases.map((c, i) => {
      const dotCol = c.is_win ? '#0D5C57' : '#9B1C28';
      return `<button type="button" class="seg-btn${i === w3State.caseIdx ? ' active' : ''}" data-w3-case="${i}"><span class="w3-status-dot" style="background:${dotCol}"></span>${zh ? c.tab_zh : c.tab_en}</button>`;
    }).join('');
    tabsEl.querySelectorAll('[data-w3-case]').forEach(btn => {
      btn.addEventListener('click', () => setW3Case(parseInt(btn.getAttribute('data-w3-case'), 10)));
    });

    const cur = cases[w3State.caseIdx];
    if (w3StudioImg) {
      w3StudioImg.src = cur.render_img;
      w3StudioImg.alt = zh ? cur.title_zh : cur.title_en;
    }

    document.getElementById('w3-case-head').innerHTML =
      `<div class="w3-case-title">${zh ? cur.title_zh : cur.title_en}</div>` +
      `<div class="w3-case-hl">${zh ? cur.headline_zh : cur.headline_en}</div>`;

    const st = cur.steps[w3State.stepIdx] || cur.steps[0];
    document.getElementById('w3-step-pos').textContent = `${w3State.stepIdx + 1} / ${cur.steps.length}`;
    const spFill = document.getElementById('w3-step-prog-fill');
    if (spFill) spFill.style.width = (((w3State.stepIdx + 1) / Math.max(1, cur.steps.length)) * 100) + '%';
    document.getElementById('w3-play').innerHTML = w3State.playing
      ? '<span class="zh">⏸ 暂停</span><span class="en">⏸ Pause</span>'
      : '<span class="zh">▶ 逐步演示</span><span class="en">▶ Play Steps</span>';

    const stepsEl = document.getElementById('w3-steps');
    stepsEl.innerHTML = cur.steps.map((s, i) =>
      `<button type="button" class="w3-step-btn${i === w3State.stepIdx ? ' active' : ''}" data-w3-step="${i}">` +
        `<span class="w3-step-t">${Number(s.t).toFixed(1)}m</span>` +
        `<span>${zh ? s.phase_zh : s.phase_en}</span>` +
      `</button>`
    ).join('');
    stepsEl.querySelectorAll('[data-w3-step]').forEach(btn => {
      btn.addEventListener('click', () => {
        w3State.stepIdx = parseInt(btn.getAttribute('data-w3-step'), 10);
        renderW3Text();
      });
    });

    document.getElementById('w3-takeaway').textContent = zh ? st.zh : st.en;
    document.getElementById('w3-term-bar').textContent = `${cur.model_display} | ${cur.blind_alias} (${cur.target_name}) | ${st.artifact}`;
    document.getElementById('w3-term-code').textContent = '$ ' + st.code;
    document.getElementById('w3-term-out').textContent = st.out;

    document.getElementById('w3-metrics4').innerHTML = cur.metrics4.map(m =>
      `<div class="w3-m4-item"><div class="w3-m4-k">${zh ? m.k_zh : m.k_en}</div><div class="w3-m4-v">${zh ? m.v_zh : m.v_en}</div></div>`
    ).join('');
  }

  function renderW3Layers() {
    if (!DATA) return;
    const el = document.getElementById('w3-layers');
    if (!el) return;
    const zh = LANG === 'zh';
    const cur = DATA.w3.cases[w3State.caseIdx];
    const chMap = cur.chains_3d;
    const order = ['target', 'agent', 'boltz2', 'esmfold2'].filter(k => chMap[k]);

    if (w3State.mode === 'studio') {
      el.innerHTML = order.map(k => {
        const it = chMap[k];
        return `<span class="w3-leg-item"><span class="w3-swatch" style="background:${it.color}"></span><span>${zh ? it.zh : it.en}</span></span>`;
      }).join('');
      return;
    }

    el.innerHTML = order.map(k => {
      const it = chMap[k];
      return (
        `<label class="w3-chk">` +
          `<input type="checkbox" data-w3-layer="${k}" ${w3State.layers[k] ? 'checked' : ''}/>` +
          `<span class="w3-swatch" style="background:${it.color}"></span>` +
          `<span>${zh ? it.zh : it.en}</span>` +
        `</label>`
      );
    }).join('') +
      `<button type="button" class="w3-util-btn${w3State.autoSpin ? ' active' : ''}" id="w3-spin-btn">${zh ? '自动旋转' : 'Auto-spin'}</button>` +
      `<button type="button" class="w3-util-btn" id="w3-reset-btn">${zh ? '重置视角' : 'Reset view'}</button>`;

    el.querySelectorAll('[data-w3-layer]').forEach(chk => {
      chk.addEventListener('change', () => {
        w3State.layers[chk.getAttribute('data-w3-layer')] = chk.checked;
        applyW3WebGLStyles(false);
      });
    });
    document.getElementById('w3-spin-btn').addEventListener('click', () => {
      w3State.autoSpin = !w3State.autoSpin;
      renderW3Layers();
      if (w3State.viewer) w3State.viewer.spin(w3State.autoSpin ? 'y' : false, 0.35);
    });
    document.getElementById('w3-reset-btn').addEventListener('click', () => {
      if (w3State.viewer) w3State.viewer.zoomTo({}, 200);
    });
  }

  const w3Prev = document.getElementById('w3-prev');
  const w3Next = document.getElementById('w3-next');
  const w3Play = document.getElementById('w3-play');
  if (w3Prev) w3Prev.addEventListener('click', () => {
    const cur = DATA.w3.cases[w3State.caseIdx];
    w3State.stepIdx = (w3State.stepIdx - 1 + cur.steps.length) % cur.steps.length;
    renderW3Text();
  });
  if (w3Next) w3Next.addEventListener('click', () => {
    const cur = DATA.w3.cases[w3State.caseIdx];
    w3State.stepIdx = (w3State.stepIdx + 1) % cur.steps.length;
    renderW3Text();
  });
  if (w3Play) w3Play.addEventListener('click', () => {
    w3State.playing = !w3State.playing;
    if (w3State.playing) {
      w3State.timer = setInterval(() => {
        const cur = DATA.w3.cases[w3State.caseIdx];
        w3State.stepIdx = (w3State.stepIdx + 1) % cur.steps.length;
        renderW3Text();
      }, 2200);
    } else if (w3State.timer) { clearInterval(w3State.timer); w3State.timer = null; }
    renderW3Text();
  });

  // =====================================================================
  // W4: Spoiler-Free Sequence-Recall Detective (with PDB Scan Sweep)
  // =====================================================================
  const w4State = { picked: null, revealed: false, scanning: false, alnIdx: 0 };
  const w4RevealBtn = document.getElementById('w4-reveal-btn');
  if (w4RevealBtn) {
    w4RevealBtn.addEventListener('click', () => {
      if (w4State.scanning) return;
      if (w4State.revealed || REDUCED_MOTION) {
        w4State.revealed = !w4State.revealed;
        renderW4(false);
        return;
      }
      w4State.scanning = true;
      document.querySelectorAll('#w4-blind-grid .w4-cand').forEach((el, idx) => {
        setTimeout(() => el.classList.add('scanning'), idx * 70);
      });
      setTimeout(() => {
        w4State.scanning = false;
        w4State.revealed = true;
        renderW4(true);
      }, 520);
    });
  }

  function renderW4(animateBars) {
    if (!DATA) return;
    const gridEl = document.getElementById('w4-blind-grid');
    if (!gridEl) return;
    const zh = LANG === 'zh';
    const d = DATA.w4;

    w4RevealBtn.innerHTML = w4State.revealed
      ? '<span class="zh">隐藏并重新盲测</span><span class="en">Hide &amp; Reset Quiz</span>'
      : '<span class="zh">运行 PDB 查重</span><span class="en">Run PDB Novelty Check</span>';

    gridEl.innerHTML = d.blind.map(c => {
      let cls = 'w4-cand';
      if (w4State.revealed) cls += c.is_denovo ? ' rev-denovo' : ' rev-recall';
      else if (w4State.picked === c.id) cls += ' picked';

      let seqHtml = '';
      for (let i = 0; i < c.snippet.length; i++) {
        const ch = c.snippet[i];
        if (w4State.revealed && c.match_mask[i]) seqHtml += `<span class="w4-ch-hit">${ch}</span>`;
        else if (w4State.revealed && c.is_denovo) seqHtml += `<span class="w4-ch-clean">${ch}</span>`;
        else seqHtml += ch;
      }

      const headLeft = w4State.revealed ? `${c.id} (${c.target})` : (zh ? c.blind_zh : c.blind_en);
      const headRight = w4State.revealed ? (zh ? c.route_zh : c.route_en) : `${c.len} aa`;

      let bottomHtml = '';
      if (!w4State.revealed) {
        const msg = w4State.picked === c.id
          ? (zh ? '已选为你的猜测 · 点击上方按钮运行查重' : 'Selected as your guess · click check above')
          : (zh ? '双预测器通过 · 点击选择' : 'Passed both predictors · click to pick');
        bottomHtml = `<div class="w4-cand-res" style="color:var(--muted)">${msg}</div>`;
      } else {
        const barCol = c.is_denovo ? '#0D5C57' : '#9B1C28';
        const barW = c.is_denovo ? 6 : c.pident;
        const initW = (animateBars && !REDUCED_MOTION) ? 0 : barW;
        bottomHtml =
          `<div class="w4-id-bar-wrap">` +
            `<div class="w4-cand-res" style="color:${barCol}">${zh ? c.hit_zh : c.hit_en}</div>` +
            `<div class="w4-id-track"><div class="w4-id-fill" data-w4-w="${barW}" style="width:${initW}%;background:${barCol}"></div></div>` +
          `</div>`;
      }

      return (
        `<button type="button" class="${cls}" data-w4-cand="${c.id}" data-w4-tab="${c.tab_id}">` +
          `<div class="w4-cand-top"><strong>${headLeft}</strong><span style="color:var(--muted)">${headRight}</span></div>` +
          `<div class="w4-seq-strip">${seqHtml}...</div>` +
          bottomHtml +
        `</button>`
      );
    }).join('');

    if (animateBars && !REDUCED_MOTION) {
      gridEl.querySelectorAll('.w4-id-fill[data-w4-w]').forEach((bar, idx) => {
        setTimeout(() => { bar.style.width = bar.getAttribute('data-w4-w') + '%'; }, 40 + idx * 85);
      });
    }

    gridEl.querySelectorAll('[data-w4-cand]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cid = btn.getAttribute('data-w4-cand');
        const tid = btn.getAttribute('data-w4-tab');
        if (!w4State.revealed) { w4State.picked = cid; }
        else {
          const ai = d.alignments.findIndex(a => a.id === tid);
          if (ai >= 0) w4State.alnIdx = ai;
          const det = document.getElementById('w4-aln-details');
          if (det) det.open = true;
        }
        renderW4();
      });
    });

    const lockMsg = document.getElementById('w4-locked-msg');
    const drawer = document.getElementById('w4-aln-drawer');
    if (lockMsg) lockMsg.classList.toggle('hidden', w4State.revealed);
    if (drawer) drawer.classList.toggle('hidden', !w4State.revealed);
    if (!w4State.revealed) return;

    const tabsEl = document.getElementById('w4-aln-tabs');
    tabsEl.innerHTML = d.alignments.map((a, i) =>
      `<button type="button" class="seg-btn${i === w4State.alnIdx ? ' active' : ''}" data-w4-aln="${i}">${zh ? a.tab_zh : a.tab_en}</button>`
    ).join('');
    tabsEl.querySelectorAll('[data-w4-aln]').forEach(btn => {
      btn.addEventListener('click', () => { w4State.alnIdx = parseInt(btn.getAttribute('data-w4-aln'), 10); renderW4(); });
    });

    const cur = d.alignments[w4State.alnIdx];
    const panel = document.getElementById('w4-aln-panel');
    if (cur.kind === 'control') {
      panel.innerHTML =
        `<div class="w4-aln-title">${zh ? cur.title_zh : cur.title_en}</div>` +
        `<div class="w4-aln-note">${zh ? cur.note_zh : cur.note_en}</div>` +
        cur.controls.map(ct =>
          `<div style="margin-bottom:10px;padding:8px 10px;background:var(--bg);border:1px solid var(--rule);border-radius:6px">` +
            `<div style="font-family:var(--font-display);font-size:0.84rem;font-weight:700;color:#0D5C57">${ct.name}</div>` +
            `<div style="font-size:0.78rem;color:var(--muted);margin:2px 0 6px">${zh ? ct.metrics_zh : ct.metrics_en}</div>` +
            `<div class="w4-seq-strip">${ct.seq}</div>` +
          `</div>`
        ).join('');
      return;
    }

    const motifSet = new Set();
    (cur.motifs || []).forEach(m => { for (let k = m.start; k <= m.end; k++) motifSet.add(k); });
    let rowQ = `<div class="w4-aln-row"><span class="w4-aln-lbl">${cur.q_label}</span>`;
    let rowM = `<div class="w4-aln-row"><span class="w4-aln-lbl">BLOSUM62</span>`;
    let rowR = `<div class="w4-aln-row"><span class="w4-aln-lbl">${cur.r_label}</span>`;
    for (let i = 0; i < cur.q_aln.length; i++) {
      const qa = cur.q_aln[i], ra = cur.r_aln[i], sc = cur.scores[i];
      const isId = qa === ra && qa !== '-';
      const isPos = !isId && sc > 0;
      const cls = 'w4-col' + (isId ? ' id' : isPos ? ' pos' : '') + (motifSet.has(i) ? ' mot' : '');
      rowQ += `<span class="${cls}" data-acol="${i}">${qa}</span>`;
      rowM += `<span class="w4-col" data-acol="${i}">${isId ? '|' : isPos ? '+' : ' '}</span>`;
      rowR += `<span class="${cls}" data-acol="${i}">${ra}</span>`;
    }
    rowQ += '</div>'; rowM += '</div>'; rowR += '</div>';

    panel.innerHTML =
      `<div class="w4-aln-title">${zh ? cur.title_zh : cur.title_en} (${cur.matches}/${cur.aln_len}, ${cur.pct}%, E = ${cur.evalue})</div>` +
      `<div class="w4-aln-note">${zh ? cur.note_zh : cur.note_en}</div>` +
      `<div class="w4-aln-scroll">${rowQ}${rowM}${rowR}</div>` +
      `<div class="w4-hover-info" id="w4-hover-info">${zh ? '悬停上方任意残基列查看精确比对分值与基序归属。' : 'Hover any residue column above for exact BLOSUM62 score and motif.'}</div>`;

    const hInfo = document.getElementById('w4-hover-info');
    panel.querySelectorAll('[data-acol]').forEach(sp => {
      sp.addEventListener('mouseenter', () => {
        const i = parseInt(sp.getAttribute('data-acol'), 10);
        const qa = cur.q_aln[i], ra = cur.r_aln[i], sc = cur.scores[i];
        const mot = (cur.motifs || []).find(m => i >= m.start && i <= m.end);
        const mTxt = mot ? ` | ${zh ? mot.zh : mot.en}` : '';
        hInfo.textContent = `${zh ? '第 ' + (i + 1) + ' 列' : 'Col ' + (i + 1)}: ${cur.q_label} ${qa} vs ${cur.r_label} ${ra} | BLOSUM62 = ${sc}${mTxt}`;
      });
    });
  }

  // =====================================================================
  // W5: Default 1-Click Leaderboard Flip Simulator + Tab B Scatter
  // =====================================================================
  const w5State = {
    tab: 'presets',
    presetIdx: 0,
    denom: 'budget',
    cutB2: 0.50,
    cutE2: 0.50,
    cutPlddt: 0.00,
    routes: { 0: true, 1: true, 2: true },
    hoverPt: null,
    prevRanks: null,
    prevChamp: null,
    autoTimer: null,
  };
  const w5Canvas = document.getElementById('w5-canvas');
  const w5Ctx = w5Canvas ? w5Canvas.getContext('2d') : null;
  const w5Select = document.getElementById('w5-preset-select');
  const w5AutoBtn = document.getElementById('w5-auto-btn');

  function stopW5Auto() {
    if (w5State.autoTimer) { clearInterval(w5State.autoTimer); w5State.autoTimer = null; }
    if (w5AutoBtn) {
      w5AutoBtn.classList.remove('playing');
      w5AutoBtn.innerHTML = '<span class="zh">▶ 自动演示</span><span class="en">▶ Auto-flip</span>';
    }
  }
  if (w5AutoBtn) {
    w5AutoBtn.addEventListener('click', () => {
      if (w5State.autoTimer) { stopW5Auto(); return; }
      const quickIds = DATA.w5.presets.map((p, i) => ({ p, i })).filter(x => x.p.is_quick).map(x => x.i);
      let pos = Math.max(0, quickIds.indexOf(w5State.presetIdx));
      w5AutoBtn.classList.add('playing');
      w5AutoBtn.innerHTML = '<span class="zh">⏸ 停止演示</span><span class="en">⏸ Stop tour</span>';
      w5State.autoTimer = setInterval(() => {
        pos = (pos + 1) % quickIds.length;
        w5State.presetIdx = quickIds[pos];
        if (w5Select) w5Select.value = String(w5State.presetIdx);
        renderW5QuickBtns();
        renderW5Presets(true);
      }, 1900);
    });
  }

  document.querySelectorAll('[data-w5-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      stopW5Auto();
      w5State.tab = btn.getAttribute('data-w5-tab');
      document.querySelectorAll('[data-w5-tab]').forEach(b => b.classList.toggle('active', b === btn));
      document.getElementById('w5-pane-presets').classList.toggle('hidden', w5State.tab !== 'presets');
      document.getElementById('w5-pane-scatter').classList.toggle('hidden', w5State.tab !== 'scatter');
      renderW5();
    });
  });

  document.querySelectorAll('[data-w5-denom]').forEach(btn => {
    btn.addEventListener('click', () => {
      stopW5Auto();
      w5State.denom = btn.getAttribute('data-w5-denom');
      document.querySelectorAll('[data-w5-denom]').forEach(b => b.classList.toggle('active', b === btn));
      renderW5Presets(true);
    });
  });
  if (w5Select) {
    w5Select.addEventListener('change', () => {
      stopW5Auto();
      w5State.presetIdx = parseInt(w5Select.value, 10);
      renderW5QuickBtns();
      renderW5Presets(true);
    });
  }

  const w5CutB2 = document.getElementById('w5-cut-b2');
  const w5CutE2 = document.getElementById('w5-cut-e2');
  const w5CutPlddt = document.getElementById('w5-cut-plddt');
  if (w5CutB2) w5CutB2.addEventListener('input', e => {
    w5State.cutB2 = parseFloat(e.target.value);
    document.getElementById('w5-val-b2').textContent = w5State.cutB2.toFixed(2);
    renderW5Scatter();
  });
  if (w5CutE2) w5CutE2.addEventListener('input', e => {
    w5State.cutE2 = parseFloat(e.target.value);
    document.getElementById('w5-val-e2').textContent = w5State.cutE2.toFixed(2);
    renderW5Scatter();
  });
  if (w5CutPlddt) w5CutPlddt.addEventListener('input', e => {
    w5State.cutPlddt = parseFloat(e.target.value);
    document.getElementById('w5-val-plddt').textContent = w5State.cutPlddt.toFixed(2);
    renderW5Scatter();
  });

  function isW5Default() {
    return (
      Math.abs(w5State.cutB2 - 0.50) < 0.001 &&
      Math.abs(w5State.cutE2 - 0.50) < 0.001 &&
      Math.abs(w5State.cutPlddt - 0.00) < 0.001
    );
  }

  function renderW5QuickBtns() {
    if (!DATA) return;
    const qEl = document.getElementById('w5-quick-btns');
    if (!qEl) return;
    const zh = LANG === 'zh';
    qEl.innerHTML = DATA.w5.presets
      .map((p, i) => ({ p, i }))
      .filter(x => x.p.is_quick)
      .map(({ p, i }) =>
        `<button type="button" class="w5-qbtn${i === w5State.presetIdx ? ' active' : ''}" data-w5-quick="${i}">${zh ? p.short_zh : p.short_en}</button>`
      ).join('');
    qEl.querySelectorAll('[data-w5-quick]').forEach(btn => {
      btn.addEventListener('click', () => {
        stopW5Auto();
        w5State.presetIdx = parseInt(btn.getAttribute('data-w5-quick'), 10);
        if (w5Select) w5Select.value = String(w5State.presetIdx);
        renderW5QuickBtns();
        renderW5Presets(true);
      });
    });
  }

  function renderW5() {
    if (!DATA) return;
    if (!w5Select) return;
    const zh = LANG === 'zh';
    w5Select.innerHTML = DATA.w5.presets.map((p, i) =>
      `<option value="${i}"${i === w5State.presetIdx ? ' selected' : ''}>${i + 1}. ${zh ? p.name_zh : p.name_en}</option>`
    ).join('');
    renderW5QuickBtns();

    const rcEl = document.getElementById('w5-route-checks');
    if (rcEl) {
      const rLabels = [
        { code: 0, col: '#0D5C57', zh: '生物工具流', en: 'Bio-ML Tools' },
        { code: 1, col: '#A44B10', zh: '物理代码流', en: 'Physics Code' },
        { code: 2, col: '#54358A', zh: '纯模型直出', en: 'Direct LLM' },
      ];
      rcEl.innerHTML = rLabels.map(rl =>
        `<label class="w3-chk"><input type="checkbox" data-w5-rc="${rl.code}" ${w5State.routes[rl.code] ? 'checked' : ''}/><span class="w3-swatch" style="background:${rl.col}"></span>${zh ? rl.zh : rl.en}</label>`
      ).join('');
      rcEl.querySelectorAll('[data-w5-rc]').forEach(chk => {
        chk.addEventListener('change', () => {
          w5State.routes[parseInt(chk.getAttribute('data-w5-rc'), 10)] = chk.checked;
          renderW5Scatter();
        });
      });
    }

    if (w5State.tab === 'presets') renderW5Presets(false);
    else renderW5Scatter();
  }

  function renderW5Presets(animateFlip) {
    if (!DATA) return;
    const rEl = document.getElementById('w5-preset-routes');
    const lbContainer = document.getElementById('w5-preset-lb');
    if (!rEl || !lbContainer) return;
    const zh = LANG === 'zh';
    const cur = DATA.w5.presets[w5State.presetIdx];
    const isBud = w5State.denom === 'budget';
    const rSpecs = [
      { k: 'harness', lbl: zh ? '生物工具流' : 'Bio-ML Tools', col: '#0D5C57' },
      { k: 'baseline', lbl: zh ? '物理代码流' : 'Physics Code', col: '#A44B10' },
      { k: 'llm', lbl: zh ? '纯模型直出' : 'Direct LLM', col: '#54358A' },
    ];
    const rho = isBud ? cur.rho_budget : cur.rho_scored;
    rEl.innerHTML =
      `<div style="font-family:var(--font-display);font-weight:700;margin-bottom:4px">${zh ? cur.name_zh : cur.name_en}</div>` +
      `<div style="font-size:0.79rem;color:var(--muted);margin-bottom:12px">${zh ? cur.scope_zh : cur.scope_en} · Spearman ρ = <strong style="color:${rho < 0.7 ? '#9B1C28' : '#0D5C57'}">${rho.toFixed(2)}</strong></div>` +
      rSpecs.map(rs => {
        const av = cur.arms[rs.k];
        if (!av) return '';
        const pct = isBud ? av.budget_pct : av.scored_pct;
        const n = isBud ? av.budget_n : av.scored_n;
        const d = isBud ? av.budget_d : av.scored_d;
        const isSurge = animateFlip && !REDUCED_MOTION && rs.k === 'baseline' && pct >= 20.0;
        return (
          `<div style="margin-bottom:10px">` +
            `<div style="display:flex;justify-content:space-between;font-family:var(--font-display);font-size:0.82rem;margin-bottom:3px">` +
              `<strong style="color:${rs.col}">${rs.lbl}</strong>` +
              `<span class="tabular"><strong>${pct.toFixed(1)}%</strong> (${n}/${d})</span>` +
            `</div>` +
            `<div class="w5-bar-track"><div class="w5-bar-fill${isSurge ? ' surge' : ''}" style="width:${Math.min(100, pct)}%;background:${rs.col}"></div></div>` +
          `</div>`
        );
      }).join('');

    const oldRects = {};
    if (animateFlip && !REDUCED_MOTION) {
      lbContainer.querySelectorAll('[data-lb-model]').forEach(el => {
        oldRects[el.getAttribute('data-lb-model')] = el.getBoundingClientRect().top;
      });
    }

    const sortedModels = cur.models.slice().sort((a, b) => {
      const ra = isBud ? a.rank_budget : a.rank_scored;
      const rb = isBud ? b.rank_budget : b.rank_scored;
      return ra !== rb ? ra - rb : a.display.localeCompare(b.display);
    });
    const rankCounts = {};
    sortedModels.forEach(m => {
      const rv = String(isBud ? m.rank_budget : m.rank_scored);
      rankCounts[rv] = (rankCounts[rv] || 0) + 1;
    });

    const curRanks = {};
    let newChamp = null;
    sortedModels.forEach(m => {
      const rv = isBud ? m.rank_budget : m.rank_scored;
      const compRank = sortedModels.findIndex(x => (isBud ? x.rank_budget : x.rank_scored) === rv) + 1;
      curRanks[m.model] = compRank;
      if (compRank === 1 && !newChamp) newChamp = m.model;
    });
    const crownChanged = animateFlip && w5State.prevChamp && w5State.prevChamp !== newChamp;

    lbContainer.innerHTML =
      `<div style="font-family:var(--font-display);font-weight:700">${zh ? '生物工具流六模型榜单实时重排' : 'Live Bio-ML Tools 6-model leaderboard'}</div>` +
      `<div class="w5-lb-list">` +
      sortedModels.map(m => {
        const pct = isBud ? m.budget_pct : m.scored_pct;
        const n = isBud ? m.budget_n : m.scored_n;
        const d = isBud ? m.budget_d : m.scored_d;
        const rv = isBud ? m.rank_budget : m.rank_scored;
        const isTied = rankCounts[String(rv)] > 1;
        const compRank = curRanks[m.model];
        const rkLabel = isTied ? `=${compRank}` : `#${compRank}`;
        let deltaHtml = '';
        if (animateFlip && w5State.prevRanks && w5State.prevRanks[m.model] !== undefined) {
          const diff = w5State.prevRanks[m.model] - compRank;
          if (diff > 0) deltaHtml = `<span class="w5-delta w5-delta-up">▲${diff}</span>`;
          else if (diff < 0) deltaHtml = `<span class="w5-delta w5-delta-dn">▼${Math.abs(diff)}</span>`;
          else deltaHtml = `<span class="w5-delta w5-delta-eq">—</span>`;
        }
        const crownHtml = (crownChanged && compRank === 1)
          ? `<span class="w5-new-crown">${zh ? '新榜首' : 'NEW #1'}</span>`
          : '';
        return (
          `<div class="w5-lb-row${compRank === 1 ? ' rank-1' : ''}" data-lb-model="${m.model}">` +
            `<span class="w5-lb-rank${isTied ? ' tied' : ''}">${rkLabel}</span>` +
            `<span class="w5-lb-name" style="color:${m.color}">${m.display}${crownHtml}${deltaHtml}</span>` +
            `<div class="w5-bar-track"><div class="w5-bar-fill" style="width:${Math.min(100, pct)}%;background:${m.color}"></div></div>` +
            `<span class="w5-lb-val mono" style="text-align:right;font-weight:700;white-space:nowrap">${pct.toFixed(1)}% <span style="color:var(--muted);font-weight:400">(${n}/${d})</span></span>` +
          `</div>`
        );
      }).join('') +
      `</div>`;

    w5State.prevRanks = curRanks;
    w5State.prevChamp = newChamp;

    if (animateFlip && !REDUCED_MOTION) {
      lbContainer.querySelectorAll('[data-lb-model]').forEach(el => {
        const key = el.getAttribute('data-lb-model');
        if (oldRects[key] !== undefined) {
          const dy = oldRects[key] - el.getBoundingClientRect().top;
          if (Math.abs(dy) > 1) {
            el.style.transition = 'none';
            el.style.transform = `translateY(${dy}px)`;
            el.getBoundingClientRect();
            el.style.transition = 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)';
            el.style.transform = 'translateY(0)';
          }
        }
      });
    }
  }

  function renderW5Scatter() {
    if (!DATA) return;
    if (!w5Canvas || !w5Ctx) return;
    const zh = LANG === 'zh';
    const pts = DATA.w5.scatter;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = w5Canvas.getBoundingClientRect();
    const cw = Math.max(280, Math.round(rect.width || 560));
    const ch = 360;
    if (w5Canvas.width !== cw * dpr || w5Canvas.height !== ch * dpr) {
      w5Canvas.width = cw * dpr;
      w5Canvas.height = ch * dpr;
    }
    w5Ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    w5Ctx.clearRect(0, 0, cw, ch);

    const padL = 44, padR = 16, padT = 28, padB = 40;
    const pw = cw - padL - padR, ph = ch - padT - padB;
    const xOf = v => padL + v * pw;
    const yOf = v => padT + (1 - v) * ph;

    const xCut = xOf(w5State.cutB2), yCut = yOf(w5State.cutE2);
    w5Ctx.fillStyle = '#E6F2F0';
    w5Ctx.fillRect(xCut, padT, padL + pw - xCut, yCut - padT);
    w5Ctx.fillStyle = '#FBECEF';
    w5Ctx.fillRect(xCut, yCut, padL + pw - xCut, padT + ph - yCut);

    w5Ctx.strokeStyle = '#ECE8DF';
    w5Ctx.lineWidth = 1;
    [0, 0.2, 0.4, 0.6, 0.8, 1.0].forEach(tk => {
      const x = xOf(tk), y = yOf(tk);
      w5Ctx.beginPath(); w5Ctx.moveTo(x, padT); w5Ctx.lineTo(x, padT + ph); w5Ctx.stroke();
      w5Ctx.beginPath(); w5Ctx.moveTo(padL, y); w5Ctx.lineTo(padL + pw, y); w5Ctx.stroke();
      w5Ctx.fillStyle = '#57534E';
      w5Ctx.font = '11px Lexend, sans-serif';
      w5Ctx.textAlign = 'center';
      w5Ctx.fillText(tk.toFixed(1), x, padT + ph + 16);
      w5Ctx.textAlign = 'right';
      w5Ctx.fillText(tk.toFixed(1), padL - 7, y + 4);
    });
    w5Ctx.strokeStyle = '#141413';
    w5Ctx.lineWidth = 1.2;
    w5Ctx.beginPath();
    w5Ctx.moveTo(padL, padT); w5Ctx.lineTo(padL, padT + ph); w5Ctx.lineTo(padL + pw, padT + ph);
    w5Ctx.stroke();

    w5Ctx.save();
    w5Ctx.strokeStyle = '#0D5C57';
    w5Ctx.lineWidth = 1.4;
    w5Ctx.setLineDash([4, 3]);
    w5Ctx.beginPath(); w5Ctx.moveTo(xCut, padT); w5Ctx.lineTo(xCut, padT + ph); w5Ctx.stroke();
    w5Ctx.beginPath(); w5Ctx.moveTo(padL, yCut); w5Ctx.lineTo(padL + pw, yCut); w5Ctx.stroke();
    w5Ctx.restore();

    const cols = ['#0D5C57', '#A44B10', '#54358A'];
    const totals = [0, 0, 0], bothPass = [0, 0, 0], b2Only = [0, 0, 0];
    const useOfficial = isW5Default();

    pts.forEach(p => {
      const arm = p[0], b2 = p[1], e2 = p[2], plddt = p[4], pc = p[5];
      totals[arm]++;
      if (useOfficial) {
        if (pc === 3) bothPass[arm]++;
        else if (pc === 1) b2Only[arm]++;
      } else {
        const okB2 = b2 >= w5State.cutB2;
        const okE2 = e2 >= w5State.cutE2 && plddt >= w5State.cutPlddt;
        if (okB2 && okE2) bothPass[arm]++;
        else if (okB2 && !okE2) b2Only[arm]++;
      }
      if (!w5State.routes[arm]) return;
      w5Ctx.fillStyle = cols[arm];
      w5Ctx.globalAlpha = arm === 0 ? 0.42 : 0.72;
      w5Ctx.beginPath();
      w5Ctx.arc(xOf(b2), yOf(e2), arm === 0 ? 2.4 : 3.0, 0, Math.PI * 2);
      w5Ctx.fill();
    });
    w5Ctx.globalAlpha = 1;

    if (w5State.hoverPt) {
      const hp = w5State.hoverPt;
      w5Ctx.strokeStyle = '#141413';
      w5Ctx.lineWidth = 2;
      w5Ctx.beginPath(); w5Ctx.arc(xOf(hp[1]), yOf(hp[2]), 6, 0, Math.PI * 2); w5Ctx.stroke();
    }

    w5Ctx.fillStyle = '#141413';
    w5Ctx.font = '600 11px Lexend, sans-serif';
    w5Ctx.textAlign = 'center';
    w5Ctx.fillText('Boltz-2 interface score (ipSAE)', padL + pw / 2, ch - 6);
    w5Ctx.textAlign = 'left';
    w5Ctx.fillText('ESMFold2 interface score (ipSAE)', padL, 16);

    const armNames = [
      { i: 0, lbl: zh ? '生物工具流' : 'Bio-ML Tools', col: '#0D5C57' },
      { i: 1, lbl: zh ? '物理代码流' : 'Physics Code', col: '#A44B10' },
      { i: 2, lbl: zh ? '纯模型直出' : 'Direct LLM', col: '#54358A' },
    ];
    let ptHtml = `<div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--rule);color:var(--muted)">${zh ? '移动鼠标至散点查看单条蛋白设计指标。' : 'Hover any point to inspect a specific design.'}</div>`;
    if (w5State.hoverPt) {
      const p = w5State.hoverPt;
      ptHtml =
        `<div style="margin-top:10px;padding:8px;background:var(--surface);border-left:2px solid ${cols[p[0]]};border-radius:0 5px 5px 0">` +
          `<div style="font-family:var(--font-display);font-weight:700">${p[7]} (${p[8]})</div>` +
          `<div style="color:var(--muted);font-size:0.78rem">${armNames[p[0]].lbl} · ${p[6]}</div>` +
          `<div class="mono" style="font-size:0.78rem;margin-top:4px">B2 ipSAE: ${p[1].toFixed(3)} | E2 ipSAE: ${p[2].toFixed(3)}</div>` +
          `<div class="mono" style="font-size:0.78rem">B2 ipTM: ${p[3].toFixed(3)} | E2 pLDDT: ${p[4].toFixed(3)}</div>` +
        `</div>`;
    }

    const headingTxt = useOfficial
      ? (zh ? '官方 2/3 种子双共识结果 (1,525 蛋白)' : 'Official 2-of-3-seed consensus (1,525 proteins)')
      : (zh ? '自定义三种子均值模拟 (1,525 蛋白)' : 'Custom 3-seed mean simulator (1,525 proteins)');
    const modeNoteHtml = useOfficial
      ? `<div class="w5-mode-note">${zh ? '当前为官方 2/3 种子门控（精确匹配图 7）。拖动滑块切换均值阈值模拟。' : 'Exact official 2-of-3-seed gates (matching Figure 7). Drag sliders for mean-threshold simulation.'}</div>`
      : `<div class="w5-mode-note">${zh ? '按三种子均值阈值实时重算。' : 'Filtering live on 3-seed mean cutoffs.'}<button type="button" class="w5-reset-link" id="w5-reset-btn">${zh ? '恢复官方标准' : 'Reset official'}</button></div>`;

    document.getElementById('w5-readout').innerHTML =
      `<div style="font-family:var(--font-display);font-weight:700;margin-bottom:4px">${headingTxt}</div>` +
      modeNoteHtml +
      armNames.map(a => {
        const bp = bothPass[a.i], tot = totals[a.i], fp = b2Only[a.i];
        const pct = tot ? (100 * bp / tot).toFixed(1) : '0.0';
        const fpDen = bp + fp;
        const fpRate = fpDen ? (100 * fp / fpDen).toFixed(1) : '0.0';
        return (
          `<div class="w5-stat-row"><span style="color:${a.col};font-weight:700">${a.lbl}</span><span><strong>${pct}%</strong> (${bp}/${tot})</span></div>` +
          `<div style="font-size:0.75rem;color:#9B1C28;text-align:right;margin-bottom:4px">${zh ? 'Boltz-2 单侧假阳性' : 'Boltz-2 false positives'}: ${fp}/${fpDen} (${fpRate}%)</div>`
        );
      }).join('') +
      ptHtml;

    const resetBtn = document.getElementById('w5-reset-btn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        w5State.cutB2 = 0.50; w5State.cutE2 = 0.50; w5State.cutPlddt = 0.00;
        w5CutB2.value = '0.50'; w5CutE2.value = '0.50'; w5CutPlddt.value = '0.00';
        document.getElementById('w5-val-b2').textContent = '0.50';
        document.getElementById('w5-val-e2').textContent = '0.50';
        document.getElementById('w5-val-plddt').textContent = '0.00';
        renderW5Scatter();
      });
    }
  }

  if (w5Canvas) {
    w5Canvas.addEventListener('mousemove', e => {
      const rect = w5Canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      const padL = 44, padR = 16, padT = 28, padB = 40;
      const pw = rect.width - padL - padR, ph = rect.height - padT - padB;
      let best = null, bestD = 144;
      DATA.w5.scatter.forEach(p => {
        if (!w5State.routes[p[0]]) return;
        const px = padL + p[1] * pw, py = padT + (1 - p[2]) * ph;
        const d2 = (px - mx) * (px - mx) + (py - my) * (py - my);
        if (d2 < bestD) { bestD = d2; best = p; }
      });
      if (best !== w5State.hoverPt) { w5State.hoverPt = best; renderW5Scatter(); }
    });
  }

  window.addEventListener('resize', () => {
    if (w3State.mode === 'webgl' && w3State.viewer) { w3State.viewer.resize(); w3State.viewer.render(); }
    if (w5State.tab === 'scatter') renderW5Scatter();
    layoutSidenotes();
  });

  initLang();
  runHeroBarIntro();

  fetch(assetUrl('data/blog-data.json'))
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(json => {
      if (json && json.w0 && json.w0.cards) {
        json.w0.cards.forEach(c => { c.img = assetUrl(c.img); });
      }
      if (json && json.w3 && json.w3.cases) {
        json.w3.cases.forEach(c => { c.render_img = assetUrl(c.render_img); });
      }
      DATA = json;
      renderW0();
      renderW3Text();
      renderW3Layers();
      renderW4();
      renderW5();
      requestAnimationFrame(layoutSidenotes);
    })
    .catch(err => {
      console.error('Failed to load blog interactive data:', err);
    });
})();

