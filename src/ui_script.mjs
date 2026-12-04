export const UI_VERSION = 'wb-capsule-1.6.5';

export function buildInjectorBootstrap() {
  const script = `(() => {
    const VERSION = ${JSON.stringify(UI_VERSION)};
    if (window.__wbCapsuleVersion === VERSION && window.__wbCapsuleUpdate) return 'already-installed';
    if (window.__wbCapsuleCleanup) {
      try { window.__wbCapsuleCleanup(); } catch {}
    }

    const THEME_STORAGE_KEY = 'wb-capsule:slider-theme';
    const EFFECT_STORAGE_KEY = 'wb-capsule:effect-style';
    const SKIN_STORAGE_KEY = 'wb-capsule:card-skin';
    const FILTER_MODE_KEY = 'wb-capsule:filter-compact';
    const CARD_SKINS = [
      { id: 'obsidian', label: '曜石暗夜', icon: '◆' },
      { id: 'frosted', label: '毛玻璃', icon: '❖' },
      { id: 'cyber', label: '赛博霓虹', icon: '⚡' },
      { id: 'terminal', label: '复古终端', icon: '⌘' },
    ];
    const EFFECT_STYLES = [
      { id: 'dither-ocean', label: '点阵海浪', icon: '≋' },
      { id: 'dither-lines', label: '声波点阵', icon: '〰' },
      { id: 'nebula', label: '星云流光', icon: '✦' },
      { id: 'static', label: '极简静态', icon: '◌' },
    ];
    const SLIDER_THEMES = [
      { id: 'auto', label: '跟随模型' },
      { id: 'rose', label: '粉紫星云', accent: '#f45b84', grad: 'linear-gradient(90deg, #5b1030 0%, #9d174d 45%, #e11d62 82%, #fb7185 100%)', glow: 'rgba(244, 91, 132, 0.38)', dither: [[66,14,40],[157,23,77],[244,63,116],[255,196,216]] },
      { id: 'cyan', label: '极光青蓝', accent: '#38bdf8', grad: 'linear-gradient(90deg, #0c2d48 0%, #0369a1 48%, #0ea5e9 82%, #7dd3fc 100%)', glow: 'rgba(56, 189, 248, 0.36)', dither: [[12,42,68],[3,105,161],[56,189,248],[214,244,255]] },
      { id: 'emerald', label: '赛博翠绿', accent: '#34d399', grad: 'linear-gradient(90deg, #052e22 0%, #047857 48%, #10b981 82%, #6ee7b7 100%)', glow: 'rgba(16, 185, 129, 0.36)', dither: [[6,54,40],[5,132,96],[34,211,153],[209,250,229]] },
      { id: 'amber', label: '暖橙星芒', accent: '#f59e0b', grad: 'linear-gradient(90deg, #451a03 0%, #b45309 48%, #ea580c 82%, #fbbf24 100%)', glow: 'rgba(245, 158, 11, 0.36)', dither: [[68,24,6],[180,83,9],[245,158,11],[254,240,168]] },
      { id: 'violet', label: '星云紫罗兰', accent: '#a855f7', grad: 'linear-gradient(90deg, #2e1065 0%, #6d28d9 48%, #9333ea 82%, #c084fc 100%)', glow: 'rgba(168, 85, 247, 0.38)', dither: [[44,16,96],[109,40,217],[168,85,247],[238,218,255]] },
    ];
    const BAYER4 = [
      0, 8, 2, 10,
      12, 4, 14, 6,
      3, 11, 1, 9,
      15, 7, 13, 5,
    ];

    const EFFORT_LABELS = {
      off: 'Off',
      low: 'Low',
      medium: 'Medium',
      high: 'High',
      xhigh: 'XHigh',
      max: 'Max',
    };

    const state = {
      telemetry: null,
      ctxPinned: false,
      ctxHover: false,
      modelOpen: false,
      sliderTheme: localStorage.getItem(THEME_STORAGE_KEY) || 'auto',
      effectStyle: localStorage.getItem(EFFECT_STORAGE_KEY) || 'dither-ocean',
      cardSkin: localStorage.getItem(SKIN_STORAGE_KEY) || 'obsidian',
      compactList: localStorage.getItem(FILTER_MODE_KEY) === '1',
      closeTimer: null,
      dragging: false,
      dragValueIndex: null,
      nativeOpen: false,
      hoveredModelDesc: '',
      lastScrollModelId: null,
      lastEffortByModel: {},
      pendingWin: null,
      ditherRaf: 0,
      ditherTimer: 0,
      ditherLastFrame: 0,
      ditherPhase: 0,
      ditherEnergy: 0.85,
      ditherSurge: 0,
      ditherTiltX: 0,
      lastPtrX: null,
      sweepMap: new WeakMap(),
      winThumbPos: { modelId: null, left: null, width: null },
      winSyncTimer: null,
      updateMeta: {
        status: 'idle',
        currentVersion: VERSION.replace(/^wb-capsule-/, ''),
        latestVersion: null,
        hasUpdate: false,
        message: '',
      },
      ditherPalette: [[66,14,40],[157,23,77],[244,63,116],[255,196,216]],
    };

    function modelPalette(id = '', name = '') {
      const s = (id + ' ' + name).toLowerCase();
      if (/deepseek|v4-pro/.test(s)) {
        return { dot: '#f43f74', text: '#f47296', grad: 'linear-gradient(90deg, #5b1030 0%, #9d174d 45%, #e11d62 82%, #fb7185 100%)', glow: 'rgba(244, 63, 116, 0.38)', dither: [[66,14,40],[157,23,77],[244,63,116],[255,196,216]] };
      }
      if (/claude|opus|sonnet/.test(s)) {
        return { dot: '#e07a47', text: '#ee9264', grad: 'linear-gradient(90deg, #4c1d0d 0%, #9a3412 48%, #ea580c 82%, #fb923c 100%)', glow: 'rgba(234, 88, 12, 0.36)', dither: [[68,24,10],[154,52,18],[234,88,12],[254,215,170]] };
      }
      if (/minimax|m4|m3/.test(s)) {
        return { dot: '#a855f7', text: '#c084fc', grad: 'linear-gradient(90deg, #2e1065 0%, #6d28d9 48%, #9333ea 82%, #c084fc 100%)', glow: 'rgba(168, 85, 247, 0.38)', dither: [[44,16,96],[109,40,217],[168,85,247],[238,218,255]] };
      }
      if (/kimi/.test(s)) {
        return { dot: '#38bdf8', text: '#67d2ff', grad: 'linear-gradient(90deg, #0c2d48 0%, #0369a1 48%, #0ea5e9 82%, #7dd3fc 100%)', glow: 'rgba(56, 189, 248, 0.36)', dither: [[12,42,68],[3,105,161],[56,189,248],[214,244,255]] };
      }
      if (/hy4|hunyuan/.test(s)) {
        return { dot: '#10b981', text: '#34d399', grad: 'linear-gradient(90deg, #064e3b 0%, #047857 48%, #10b981 82%, #6ee7b7 100%)', glow: 'rgba(16, 185, 129, 0.34)', dither: [[6,54,40],[5,132,96],[34,211,153],[209,250,229]] };
      }
      if (/glm|qwen|step|mimo|space/.test(s)) {
        return { dot: '#f59e0b', text: '#fbbf24', grad: 'linear-gradient(90deg, #451a03 0%, #b45309 48%, #d97706 82%, #fbbf24 100%)', glow: 'rgba(245, 158, 11, 0.36)', dither: [[68,24,6],[180,83,9],[245,158,11],[254,240,168]] };
      }
      if (/fast|balanced|deep|auto/.test(s)) {
        return { dot: '#60a5fa', text: '#93c5fd', grad: 'linear-gradient(90deg, #172554 0%, #1d4ed8 48%, #3b82f6 82%, #93c5fd 100%)', glow: 'rgba(59, 130, 246, 0.36)', dither: [[20,36,84],[29,78,216],[96,165,250],[219,234,254]] };
      }
      return { dot: '#f43f74', text: '#f47296', grad: 'linear-gradient(90deg, #5b1030 0%, #9d174d 45%, #e11d62 82%, #fb7185 100%)', glow: 'rgba(244, 63, 116, 0.38)', dither: [[66,14,40],[157,23,77],[244,63,116],[255,196,216]] };
    }

    function activeSliderPalette(model) {
      const custom = SLIDER_THEMES.find(t => t.id === state.sliderTheme && t.id !== 'auto');
      if (custom) return { dot: custom.accent, text: custom.accent, grad: custom.grad, glow: custom.glow, dither: custom.dither };
      return modelPalette(model?.id, model?.name);
    }

    function fmtTokens(n) {
      if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return '0';
      if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(/\\.?0+$/, '') + 'M';
      if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1).replace(/\\.0$/, '') + 'K';
      return String(Math.round(n));
    }

    function fmtWindow(n) {
      if (!n) return '';
      if (n >= 1e6) return (n / 1e6).toFixed(n % 1e6 === 0 ? 0 : 1) + 'M';
      return Math.round(n / 1e3) + 'K';
    }

    function escapeHtml(s) {
      return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function isLightTheme() {
      const el = document.querySelector('.cr-theme') || document.documentElement;
      const dt = el.getAttribute('data-theme') || el.getAttribute('data-cr-theme') || '';
      if (dt === 'light') return true;
      if (dt === 'dark') return false;
      const bg = getComputedStyle(document.body).backgroundColor || '';
      const m = bg.match(/\\d+/g);
      if (m && m.length >= 3) return (Number(m[0]) * 0.299 + Number(m[1]) * 0.587 + Number(m[2]) * 0.114) > 140;
      return false;
    }

    // Read both ModelSelectorImpl provider AND InputBoxStore (for full native state sync!)
    function getModelContext() {
      const trigger = document.querySelector('.cr-model-selector__trigger');
      if (!trigger) return { trigger: null, provider: null, store: null, draftModel: null };
      const fk = Object.keys(trigger).find(k => k.startsWith('__reactFiber$'));
      let cur = fk ? trigger[fk] : null;
      let provider = null;
      let store = null;
      for (let i = 0; i < 48 && cur; i++, cur = cur.return) {
        const p = cur.memoizedProps;
        if (!provider && p?.provider && Array.isArray(p.provider.options)) {
          provider = p.provider;
        }
        if (!store && p?.value?.api && typeof p.value.api.setModel === 'function') {
          store = p.value;
        }
        if (provider && store) break;
      }
      let draftModel = null;
      try {
        draftModel = store?.api?.getDraft?.()?.selections?.model || null;
      } catch {}
      return { trigger, provider, store, draftModel };
    }

    function collectOptions(provider) {
      if (!provider) return [];
      const list = [...(provider.options || [])];
      if (Array.isArray(provider.groupMenuItems)) {
        for (const gm of provider.groupMenuItems) {
          if (Array.isArray(gm.items)) list.push(...gm.items);
          else if (Array.isArray(gm.options)) list.push(...gm.options);
        }
      }
      return list;
    }

    function resolveActiveSelection(provider, draftModel) {
      const opts = collectOptions(provider);
      const selId = draftModel?.id || provider?.selectedModel?.id;
      const opt = opts.find(o => o.id === selId) || opts[0] || null;
      const sel = (draftModel && draftModel.id === opt?.id)
        ? draftModel
        : (provider?.selectedModel && provider.selectedModel.id === opt?.id ? provider.selectedModel : null);
      return { opts, opt, sel };
    }

    function defaultIsThinking(opt) {
      if (!opt) return false;
      if (typeof opt.isThinking === 'boolean') return opt.isThinking;
      if (opt.onlyReasoning) return true;
      return Boolean(opt.supportsReasoning);
    }

    function getEffortSteps(opt) {
      if (!opt) return [];
      const steps = [];
      if (opt.canDisableThinking) steps.push('off');
      const supported = Array.isArray(opt.supportedEfforts) && opt.supportedEfforts.length
        ? opt.supportedEfforts
        : (opt.supportsReasoning ? [opt.reasoningEffort || opt.defaultEffort || 'high'] : []);
      for (const e of supported) {
        if (e && !steps.includes(e)) steps.push(e);
      }
      return steps;
    }

    function getCurrentEffort(opt, sel) {
      if (!opt) return null;
      const isThinking = sel?.id === opt.id && typeof sel.isThinking === 'boolean'
        ? sel.isThinking
        : defaultIsThinking(opt);
      if (opt.canDisableThinking && isThinking === false) return 'off';
      if (!opt.supportsReasoning && !Array.isArray(opt.supportedEfforts)?.length) return null;
      return (sel?.id === opt.id ? sel.reasoningEffort : null) || opt.reasoningEffort || opt.defaultEffort || 'high';
    }

    function buildModelSelection(opt, isThinking, reasoningEffort) {
      const think = opt.canDisableThinking ? Boolean(isThinking) : Boolean(opt.supportsReasoning || opt.onlyReasoning || isThinking);
      const eff = think
        ? (reasoningEffort && reasoningEffort !== 'off' ? reasoningEffort : (opt.reasoningEffort || opt.defaultEffort || 'high'))
        : undefined;
      const out = {
        id: opt.id,
        name: opt.name,
        isThinking: think,
      };
      if (eff) out.reasoningEffort = eff;
      return out;
    }

    // Exact match to WorkBuddy native ModelSelectorImpl handlers (zero duplicate async callbacks!)
    function commitSelectModel(ctx, opt) {
      if (!ctx?.provider || !opt || opt.disabled) return;
      const think = defaultIsThinking(opt);
      const eff = state.lastEffortByModel[opt.id] || opt.reasoningEffort || opt.defaultEffort || (think ? 'high' : undefined);
      const selObj = buildModelSelection(opt, think, eff);
      ctx.store?.api?.setModel?.(selObj);
      ctx.provider.onChange?.(selObj);
    }

    function commitEffortStep(ctx, opt, step) {
      if (!ctx?.provider || !opt || !step) return;
      if (step === 'off') {
        commitThinkingToggle(ctx, opt, false);
      } else {
        state.lastEffortByModel[opt.id] = step;
        const selObj = buildModelSelection(opt, true, step);
        ctx.store?.api?.setModel?.(selObj);
        ctx.provider.onChange?.(selObj);
      }
    }

    function commitThinkingToggle(ctx, opt, enabled) {
      if (!ctx?.provider || !opt || !opt.canDisableThinking) return;
      const prevEff = ctx.draftModel?.id === opt.id
        ? (ctx.draftModel.reasoningEffort || state.lastEffortByModel[opt.id] || opt.reasoningEffort || opt.defaultEffort || 'high')
        : (state.lastEffortByModel[opt.id] || opt.reasoningEffort || opt.defaultEffort || 'high');
      if (!enabled && prevEff && prevEff !== 'off') {
        state.lastEffortByModel[opt.id] = prevEff;
      }
      const selObj = buildModelSelection(opt, Boolean(enabled), prevEff);
      ctx.store?.api?.setModel?.(selObj);
      ctx.provider.onChange?.(selObj);
    }

    function commitContextWindow(ctx, opt, winSize) {
      if (!ctx?.provider || !opt || !Number.isFinite(winSize)) return;
      state.pendingWin = { id: opt.id, win: winSize, until: Date.now() + 1200 };
      if (ctx.draftModel?.id !== opt.id) {
        const selObj = buildModelSelection(opt, defaultIsThinking(opt), opt.reasoningEffort || opt.defaultEffort);
        ctx.store?.api?.setModel?.(selObj);
        ctx.provider.onChange?.(selObj);
      }
      ctx.provider.onContextWindowChange?.(opt.id, winSize);
    }

    function refreshModelUiNow() {
      renderModelCapsuleButton();
      if (state.modelOpen) renderModelPopover(false);
      setTimeout(() => {
        renderModelCapsuleButton();
        if (state.modelOpen) renderModelPopover(false);
      }, 120);
    }

    // Global CSS for non-destructive hiding of native trigger
    const GLOBAL_STYLE_ID = 'wb-capsule-global-style';
    let globalStyle = document.getElementById(GLOBAL_STYLE_ID);
    if (!globalStyle) {
      globalStyle = document.createElement('style');
      globalStyle.id = GLOBAL_STYLE_ID;
      document.head.appendChild(globalStyle);
    }
    globalStyle.textContent = [
      '.cr-model-selector.wb-capsule-enhanced > .cr-model-selector__trigger { position: absolute !important; width: 1px !important; height: 1px !important; opacity: 0 !important; pointer-events: none !important; overflow: hidden !important; }',
      '.cr-model-selector.wb-capsule-enhanced { display: inline-flex !important; align-items: center !important; position: relative !important; }',
    ].join('\\n');

    // Floating portal host
    const PORTAL_ID = 'wb-capsule-portal-host';
    let portalHost = document.getElementById(PORTAL_ID);
    if (portalHost) portalHost.remove();
    portalHost = document.createElement('div');
    portalHost.id = PORTAL_ID;
    portalHost.style.cssText = 'position:fixed;inset:0;z-index:2147483640;pointer-events:none;';
    const portalShadow = portalHost.attachShadow({ mode: 'open' });
    document.body.appendChild(portalHost);

    const SHARED_CSS = \`
      :host {
        --wb-font: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Hiragino Sans GB", sans-serif;
        --wb-bg: #1c1d21;
        --wb-bg-hover: rgba(255, 255, 255, 0.07);
        --wb-bg-active: rgba(255, 255, 255, 0.105);
        --wb-border: rgba(255, 255, 255, 0.12);
        --wb-hairline: rgba(255, 255, 255, 0.09);
        --wb-ink-1: rgba(244, 244, 245, 0.92);
        --wb-ink-2: rgba(244, 244, 245, 0.62);
        --wb-ink-3: rgba(244, 244, 245, 0.44);
        --wb-track: rgba(255, 255, 255, 0.10);
        --wb-shadow: 0 14px 38px rgba(0, 0, 0, 0.56), 0 2px 10px rgba(0, 0, 0, 0.35);
        font-family: var(--wb-font);
        -webkit-font-smoothing: antialiased;
        -moz-osx-font-smoothing: grayscale;
        text-rendering: optimizeLegibility;
      }
      :host([data-theme="light"]) {
        --wb-bg: #ffffff;
        --wb-bg-hover: rgba(15, 23, 42, 0.055);
        --wb-bg-active: rgba(15, 23, 42, 0.09);
        --wb-border: rgba(15, 23, 42, 0.12);
        --wb-hairline: rgba(15, 23, 42, 0.08);
        --wb-ink-1: rgba(15, 23, 42, 0.92);
        --wb-ink-2: rgba(15, 23, 42, 0.62);
        --wb-ink-3: rgba(15, 23, 42, 0.44);
        --wb-track: rgba(15, 23, 42, 0.09);
        --wb-shadow: 0 12px 32px rgba(15, 23, 42, 0.16), 0 2px 8px rgba(15, 23, 42, 0.08);
      }
      /* Card Skins */
      :host([data-skin="frosted"]) {
        --wb-bg: rgba(24, 26, 33, 0.72);
        --wb-border: rgba(255, 255, 255, 0.22);
        --wb-hairline: rgba(255, 255, 255, 0.12);
        --wb-shadow: 0 18px 46px rgba(0, 0, 0, 0.50), inset 0 1px 0 rgba(255, 255, 255, 0.18);
      }
      :host([data-theme="light"][data-skin="frosted"]) {
        --wb-bg: rgba(255, 255, 255, 0.76);
        --wb-border: rgba(15, 23, 42, 0.16);
        --wb-shadow: 0 16px 40px rgba(15, 23, 42, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.9);
      }
      :host([data-skin="cyber"]) {
        --wb-bg: linear-gradient(165deg, rgba(16, 19, 32, 0.96) 0%, rgba(11, 13, 22, 0.98) 100%);
        --wb-border: color-mix(in srgb, var(--wb-accent, #f43f74) 48%, rgba(255, 255, 255, 0.14));
        --wb-hairline: color-mix(in srgb, var(--wb-accent, #f43f74) 18%, rgba(255, 255, 255, 0.08));
        --wb-shadow: 0 14px 40px rgba(0, 0, 0, 0.65), 0 0 22px color-mix(in srgb, var(--wb-accent, #f43f74) 24%, transparent);
      }
      :host([data-theme="light"][data-skin="cyber"]) {
        --wb-bg: linear-gradient(165deg, rgba(250, 252, 255, 0.97) 0%, rgba(242, 246, 255, 0.98) 100%);
        --wb-border: color-mix(in srgb, var(--wb-accent, #f43f74) 44%, rgba(15, 23, 42, 0.12));
        --wb-shadow: 0 12px 32px rgba(15, 23, 42, 0.14), 0 0 18px color-mix(in srgb, var(--wb-accent, #f43f74) 16%, transparent);
      }
      :host([data-skin="terminal"]) {
        --wb-bg: #0b110e;
        --wb-bg-hover: rgba(52, 211, 153, 0.10);
        --wb-bg-active: rgba(52, 211, 153, 0.16);
        --wb-border: rgba(52, 211, 153, 0.34);
        --wb-hairline: rgba(52, 211, 153, 0.16);
        --wb-ink-1: rgba(218, 252, 236, 0.94);
        --wb-ink-2: rgba(152, 224, 192, 0.70);
        --wb-ink-3: rgba(110, 184, 152, 0.50);
        --wb-shadow: 0 14px 36px rgba(0, 0, 0, 0.72), 0 0 18px rgba(16, 185, 129, 0.16);
      }
      :host([data-theme="light"][data-skin="terminal"]) {
        --wb-bg: #f3faf6;
        --wb-border: rgba(5, 150, 105, 0.32);
        --wb-hairline: rgba(5, 150, 105, 0.14);
        --wb-ink-1: rgba(6, 54, 40, 0.94);
        --wb-ink-2: rgba(6, 78, 59, 0.68);
        --wb-ink-3: rgba(6, 95, 70, 0.48);
      }
      * { box-sizing: border-box; }
    \`;

    portalShadow.innerHTML = \`
      <style>
        \${SHARED_CSS}
        .pop {
          position: fixed;
          pointer-events: auto;
          background: var(--wb-bg);
          border: 1px solid var(--wb-border);
          border-radius: 12px;
          box-shadow: var(--wb-shadow);
          color: var(--wb-ink-2);
          font-size: 12.5px;
          line-height: 1.4;
          display: none;
          animation: wbPopIn 140ms cubic-bezier(0.22, 1, 0.36, 1);
          backdrop-filter: blur(22px) saturate(1.25);
          -webkit-backdrop-filter: blur(22px) saturate(1.25);
          overflow: hidden;
          transform-style: preserve-3d;
          transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
          will-change: transform;
        }
        :host([data-skin="terminal"]) .pop::before {
          content: "";
          position: absolute;
          inset: 0;
          background: repeating-linear-gradient(0deg, rgba(52, 211, 153, 0.035) 0px, rgba(52, 211, 153, 0.035) 1px, transparent 1px, transparent 3px);
          pointer-events: none;
          z-index: 0;
        }
        :host([data-skin="terminal"]) .pop > :not(.wb-sweep-canvas) { position: relative; z-index: 1; }
        :host([data-skin="cyber"]) .pop::before {
          content: "";
          position: absolute;
          top: 0; left: 12%; right: 12%; height: 1px;
          background: linear-gradient(90deg, transparent, var(--wb-accent, #f43f74), transparent);
          opacity: 0.85;
          pointer-events: none;
        }
        .pop.open { display: block; }
        .pop-body { display: flex; flex-direction: column; min-height: 0; width: 100%; }
        .model-pop.open { display: flex; flex-direction: column; }
        .model-pop .pop-body { flex: 1 1 auto; min-height: 0; }
        .ctx-pop { max-height: calc(100vh - 20px); overflow-y: auto; }
        .model-pop { max-height: calc(100vh - 20px); }
        .m-dither-banner, .m-top-bar, .m-desc-line, .m-win-bar, .m-effort-sec, .m-fx-row, .m-foot-tools { flex: none; }
        @keyframes wbPopIn {
          from { opacity: 0; transform: translateY(5px) scale(0.985); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        /* Context Popover */
        .ctx-pop { width: 280px; padding: 12px 14px; }
        .ctx-cache-block { padding-bottom: 9px; margin-bottom: 9px; border-bottom: 1px solid var(--wb-hairline); display: flex; flex-direction: column; gap: 4px; }
        .ctx-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .ctx-cache-main { display: inline-flex; align-items: center; gap: 6px; color: var(--wb-ink-1); font-weight: 500; font-size: 12.5px; }
        .ctx-cache-pct { font-variant-numeric: tabular-nums; font-weight: 500; }
        .ctx-cache-pct.cold { text-decoration: line-through; color: var(--wb-ink-2); }
        .ctx-cache-status { display: inline-flex; align-items: center; font-size: 12px; }
        .ctx-sub-row { display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: var(--wb-ink-2); font-variant-numeric: tabular-nums; }
        .ctx-sub-val { color: var(--wb-ink-1); font-weight: 500; }
        .ctx-used-line { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 3px; }
        .ctx-used-pct { font-size: 13px; font-weight: 600; color: var(--wb-ink-1); font-variant-numeric: tabular-nums; }
        .ctx-used-label { font-size: 12.5px; color: var(--wb-ink-2); margin-left: 4px; }
        .ctx-frac { font-size: 12.5px; color: var(--wb-ink-2); font-variant-numeric: tabular-nums; }
        .ctx-rem-line { display: flex; align-items: center; justify-content: space-between; font-size: 11.5px; color: var(--wb-ink-3); margin-bottom: 8px; font-variant-numeric: tabular-nums; }
        .ctx-track { width: 100%; height: 5px; border-radius: 999px; background: var(--wb-track); display: flex; gap: 1.5px; overflow: hidden; margin-bottom: 10px; }
        .ctx-seg { height: 100%; border-radius: 999px; transition: width 220ms ease; }
        .ctx-list { display: grid; grid-template-columns: 7px minmax(0, 1fr) auto auto; align-items: center; column-gap: 8px; row-gap: 7px; }
        .ctx-dot { width: 7px; height: 7px; border-radius: 50%; }
        .ctx-cat-label { font-size: 12.5px; color: var(--wb-ink-2); }
        .ctx-cat-pct { font-size: 12px; color: var(--wb-ink-3); text-align: right; font-variant-numeric: tabular-nums; margin-right: 4px; }
        .ctx-cat-val { font-size: 12.5px; font-weight: 500; color: var(--wb-ink-1); text-align: right; font-variant-numeric: tabular-nums; }
        .ctx-foot { margin-top: 10px; padding-top: 9px; border-top: 1px solid var(--wb-hairline); display: flex; align-items: baseline; justify-content: space-between; font-size: 12px; color: var(--wb-ink-2); font-variant-numeric: tabular-nums; }
        .ctx-speed-val { font-size: 12.5px; font-weight: 500; color: var(--wb-ink-1); }
        .ctx-speed-avg { color: var(--wb-ink-2); font-weight: 400; font-size: 11.5px; margin-left: 4px; }
        .ctx-empty { font-size: 12px; color: var(--wb-ink-3); padding: 4px 0 2px; }

        /* Model & Effort Picker Card */
        .model-pop { width: 326px; padding: 8px; border-radius: 14px; }
        .m-top-bar {
          display: flex; align-items: center; justify-content: space-between;
          padding: 4px 8px 7px; margin-bottom: 4px;
          border-bottom: 1px solid var(--wb-hairline);
          font-size: 12px; color: var(--wb-ink-1);
        }
        .m-switch {
          position: relative; width: 30px; height: 17px; border-radius: 999px;
          background: var(--wb-track); border: 1px solid var(--wb-border);
          cursor: pointer; transition: background 150ms ease;
        }
        .m-switch.on { background: #3b82f6; border-color: transparent; }
        .m-switch::after {
          content: ""; position: absolute; top: 1px; left: 1px; width: 13px; height: 13px;
          border-radius: 50%; background: #fff; transition: transform 150ms ease;
        }
        .m-switch.on::after { transform: translateX(13px); }
        .m-list {
          flex: 1 1 auto; min-height: 76px; max-height: 262px; overflow-y: auto; display: flex; flex-direction: column;
          gap: 2px; padding-right: 2px; scrollbar-width: thin;
        }
        .m-list::-webkit-scrollbar { width: 4px; }
        .m-list::-webkit-scrollbar-thumb { background: var(--wb-border); border-radius: 99px; }
        .m-group-label {
          font-size: 10.5px; font-weight: 600; color: var(--wb-ink-3);
          padding: 6px 9px 2px; letter-spacing: 0.02em;
        }
        .m-item {
          appearance: none; border: 0; background: transparent; width: 100%;
          display: flex; align-items: center; gap: 7px; padding: 6.5px 9px;
          border-radius: 9px; cursor: pointer; text-align: left;
          color: var(--wb-ink-2); font-family: inherit; font-size: 12.5px;
          transition: background 120ms ease, color 120ms ease;
        }
        .m-item:hover { background: var(--wb-bg-hover); color: var(--wb-ink-1); }
        .m-item.selected { background: var(--wb-bg-active); color: var(--wb-ink-1); }
        .m-item.disabled { opacity: 0.42; cursor: not-allowed; }
        .m-dot { width: 7px; height: 7px; border-radius: 50%; flex: none; }
        .m-name { font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 148px; }
        .m-item.selected .m-name { font-weight: 600; color: var(--wb-ink-1); }
        .m-eff { font-size: 11.5px; font-weight: 600; flex: none; }
        .m-badge {
          font-size: 10px; line-height: 1; padding: 2.5px 5.5px; border-radius: 999px;
          background: var(--wb-bg-hover); color: var(--wb-ink-2);
          border: 1px solid var(--wb-hairline); flex: none; white-space: nowrap;
        }
        .m-badge.promo { color: #34d399; border-color: rgba(52, 211, 153, 0.28); background: rgba(52, 211, 153, 0.09); }
        .m-badge.free { color: #fb7185; border-color: rgba(251, 113, 133, 0.3); background: rgba(251, 113, 133, 0.1); }
        .m-badge.busy { color: #f59e0b; border-color: rgba(245, 158, 11, 0.3); background: rgba(245, 158, 11, 0.1); }
        .m-right-meta { margin-left: auto; display: inline-flex; align-items: center; gap: 5px; flex: none; }
        .m-credit { font-size: 11px; color: var(--wb-ink-3); font-variant-numeric: tabular-nums; display: inline-flex; align-items: center; gap: 4px; }
        .m-credit-orig { text-decoration: line-through; opacity: 0.55; }
        .m-credit-promo { color: #34d399; font-weight: 500; }
        .m-edit-btn {
          appearance: none; border: 0; background: transparent; color: var(--wb-ink-3);
          padding: 2px; border-radius: 4px; cursor: pointer; display: inline-flex;
        }
        .m-edit-btn:hover { background: var(--wb-bg-hover); color: var(--wb-ink-1); }
        .m-check { width: 14px; height: 14px; flex: none; color: var(--wb-ink-1); }

        .m-desc-line {
          margin: 5px 4px 0; padding: 0 5px; font-size: 11px; color: var(--wb-ink-3);
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-height: 16px;
        }

        /* Context Window Capsule Bar */
        .m-win-bar {
          margin: 7px 2px 2px; padding: 4px; border-radius: 999px;
          border: 1px solid var(--wb-border); background: rgba(255, 255, 255, 0.025);
          display: flex; align-items: center; justify-content: space-between; gap: 4px;
          user-select: none; -webkit-user-select: none;
        }
        .m-win-label { font-size: 11px; color: var(--wb-ink-2); padding-left: 10px; white-space: nowrap; }
        .m-win-btns { position: relative; display: inline-flex; align-items: center; gap: 3px; }
        .m-win-thumb {
          position: absolute; top: 0; bottom: 0; left: 0; width: 0;
          border-radius: 999px;
          background: var(--wb-bg-active);
          border: 1px solid color-mix(in srgb, var(--wb-win-accent, var(--wb-accent, #f43f74)) 58%, var(--wb-border));
          box-shadow: 0 0 12px color-mix(in srgb, var(--wb-win-accent, var(--wb-accent, #f43f74)) 28%, transparent);
          pointer-events: none; z-index: 0; opacity: 0;
          transform: translate3d(0, 0, 0);
          transition: transform 420ms cubic-bezier(0.22, 1, 0.36, 1), width 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease;
          will-change: transform, width;
        }
        .m-win-btn {
          position: relative; z-index: 1;
          appearance: none; border: 0; background: transparent; color: var(--wb-ink-2);
          font-family: inherit; font-size: 11.5px; font-weight: 500;
          padding: 3px 9px; border-radius: 999px; cursor: pointer; font-variant-numeric: tabular-nums;
          transition: color 240ms ease;
        }
        .m-win-btn:hover { color: var(--wb-ink-1); }
        .m-win-btn.active { color: var(--wb-ink-1); font-weight: 600; }

        /* Glowing Effort Slider */
        .m-effort-sec { margin-top: 8px; padding: 9px 4px 4px; border-top: 1px solid var(--wb-hairline); }
        .m-effort-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; padding: 0 2px; }
        .m-effort-left { display: inline-flex; align-items: center; gap: 7px; }
        .m-effort-title { font-size: 12.5px; font-weight: 600; color: var(--wb-ink-1); }
        .m-think-pill {
          appearance: none; border: 1px solid var(--wb-border); background: transparent;
          color: var(--wb-ink-2); font-family: inherit; font-size: 10.5px; font-weight: 500;
          padding: 1.5px 7px; border-radius: 999px; cursor: pointer;
          transition: background 140ms ease, color 140ms ease, border-color 140ms ease;
        }
        .m-think-pill:hover { background: var(--wb-bg-hover); color: var(--wb-ink-1); }
        .m-think-pill.on { background: var(--wb-bg-active); color: var(--wb-ink-1); }
        .m-effort-val { font-size: 12.5px; font-weight: 600; letter-spacing: 0.01em; }
        .m-slider {
          position: relative; height: 32px; border-radius: 999px;
          background: rgba(255, 255, 255, 0.06); border: 1px solid var(--wb-border);
          cursor: pointer; user-select: none; overflow: hidden; touch-action: none;
        }
        :host([data-theme="light"]) .m-slider { background: rgba(15, 23, 42, 0.06); }
        .m-slider.is-off { box-shadow: none !important; }
        .m-slider-fill {
          position: absolute; top: 0; left: 0; bottom: 0; border-radius: 999px;
          transition: width 160ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease;
          overflow: hidden;
        }
        .m-slider.is-off .m-slider-fill { opacity: 0.25; }
        .m-slider.dragging .m-slider-fill, .m-slider.dragging .m-slider-thumb { transition: none; }
        .m-slider-streaks { position: absolute; inset: 0; pointer-events: none; }
        .m-slider-streaks i {
          position: absolute; height: 1.5px; border-radius: 99px;
          background: linear-gradient(90deg, transparent, rgba(255,255,255,0.68), transparent);
          animation: wbStreak 2.6s linear infinite; opacity: 0.72;
        }
        .m-slider-streaks i:nth-child(1) { top: 26%; left: -30%; width: 42%; animation-delay: 0s; }
        .m-slider-streaks i:nth-child(2) { top: 54%; left: -20%; width: 52%; animation-delay: -0.9s; height: 1.8px; }
        .m-slider-streaks i:nth-child(3) { top: 76%; left: -35%; width: 36%; animation-delay: -1.7s; }
        @keyframes wbStreak {
          0% { transform: translateX(0); opacity: 0; }
          18% { opacity: 0.75; }
          82% { opacity: 0.65; }
          100% { transform: translateX(320%); opacity: 0; }
        }
        .m-slider-ticks { position: absolute; inset: 0; pointer-events: none; }
        .m-tick {
          position: absolute; top: 50%; width: 4px; height: 4px; border-radius: 50%;
          transform: translate(-50%, -50%); background: rgba(255, 255, 255, 0.38);
        }
        :host([data-theme="light"]) .m-tick { background: rgba(15, 23, 42, 0.28); }
        .m-slider-thumb {
          position: absolute; top: 50%; width: 24px; height: 24px; border-radius: 50%;
          background: #ffffff; transform: translate(-50%, -50%);
          box-shadow: 0 2px 10px rgba(0, 0, 0, 0.42), 0 0 0 1px rgba(255, 255, 255, 0.35);
          transition: left 160ms cubic-bezier(0.22, 1, 0.36, 1), transform 120ms ease;
          pointer-events: none;
        }
        .m-slider:hover .m-slider-thumb { transform: translate(-50%, -50%) scale(1.06); }
        .m-dither-canvas {
          position: absolute; inset: 0; width: 100%; height: 100%;
          image-rendering: pixelated; pointer-events: none; display: block;
        }
        .wb-sweep-canvas {
          position: absolute !important; inset: 0 !important; width: 100% !important; height: 100% !important;
          image-rendering: pixelated; pointer-events: none; display: block;
          z-index: 30 !important; border-radius: inherit;
        }
        .ctx-dither-banner {
          position: relative; height: 56px; margin: -12px -14px 10px;
          border-radius: 12px 12px 0 0; overflow: hidden;
          background: rgba(7, 8, 13, 0.92);
          border-bottom: 1px solid var(--wb-hairline);
        }
        :host([data-theme="light"]) .ctx-dither-banner,
        :host([data-theme="light"]) .m-dither-banner {
          background: rgba(235, 240, 248, 0.72);
        }
        .ctx-dither-banner::after {
          content: ""; position: absolute; inset: 0;
          background: linear-gradient(180deg, transparent 58%, var(--wb-bg) 100%);
          pointer-events: none;
        }
        .dither-badge-row {
          position: relative; z-index: 2; height: 100%; padding: 7px 12px;
          display: flex; align-items: flex-start; justify-content: space-between;
          pointer-events: none;
        }
        .dither-tag {
          font-size: 9.5px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase;
          padding: 2px 6px; border-radius: 999px;
          background: rgba(0, 0, 0, 0.42); color: rgba(255, 255, 255, 0.88);
          border: 1px solid rgba(255, 255, 255, 0.14);
          backdrop-filter: blur(6px);
        }
        :host([data-theme="light"]) .dither-tag {
          background: rgba(255, 255, 255, 0.82); color: rgba(18, 22, 34, 0.88);
          border-color: rgba(18, 22, 34, 0.14);
        }
        .m-dither-banner {
          position: relative; height: 38px; margin: -6px -6px 6px;
          border-radius: 12px 12px 0 0; overflow: hidden;
          background: rgba(7, 8, 13, 0.92);
          border-bottom: 1px solid var(--wb-hairline);
        }
        .m-dither-banner::after {
          content: ""; position: absolute; inset: 0;
          background: linear-gradient(180deg, transparent 55%, var(--wb-bg) 100%);
          pointer-events: none;
        }
        .m-fx-row {
          margin-top: 7px; padding: 6px 2px 0; border-top: 1px solid var(--wb-hairline);
          display: flex; align-items: center; justify-content: space-between; gap: 4px;
        }
        .m-fx-chip {
          appearance: none; border: 1px solid var(--wb-hairline); background: var(--wb-bg-hover);
          color: var(--wb-ink-2); font-family: inherit; font-size: 10.5px; font-weight: 500;
          padding: 2.5px 7px; border-radius: 999px; cursor: pointer;
          display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;
          transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
        }
        .m-fx-chip:hover { background: var(--wb-bg-active); color: var(--wb-ink-1); border-color: var(--wb-border); }
        .m-fx-chip.is-live { color: var(--wb-ink-1); border-color: color-mix(in srgb, var(--wb-accent, #f43f74) 48%, var(--wb-border)); }
        .m-fx-swatch { width: 7px; height: 7px; border-radius: 50%; flex: none; }

        .m-foot-tools {
          margin-top: 6px; padding: 5px 4px 0; border-top: 1px solid var(--wb-hairline);
          display: flex; align-items: center; justify-content: space-between; gap: 6px;
          font-size: 11px; color: var(--wb-ink-3);
        }
        .m-foot-group { display: inline-flex; align-items: center; gap: 4px; }
        .m-foot-link {
          appearance: none; border: 0; background: transparent; color: var(--wb-ink-2);
          font-family: inherit; font-size: 11px; cursor: pointer;
          padding: 3px 6px; border-radius: 6px;
          transition: background 120ms ease, color 120ms ease;
        }
        .m-foot-link:hover { background: var(--wb-bg-hover); color: var(--wb-ink-1); }
        .m-foot-link:disabled { opacity: 0.55; cursor: default; }
        .m-foot-link.has-update { color: #34d399; font-weight: 600; }
        .m-foot-link.is-err { color: #fb7185; }
        .m-upd-dot {
          display: inline-block; width: 6px; height: 6px; border-radius: 50%;
          background: #34d399; margin-right: 4px; vertical-align: middle;
          box-shadow: 0 0 6px rgba(52, 211, 153, 0.75);
        }
        .m-fx-chip:focus-visible, .m-win-btn:focus-visible, .m-foot-link:focus-visible, .m-think-pill:focus-visible, .m-item:focus-visible {
          outline: 1.5px solid color-mix(in srgb, var(--wb-accent, #38bdf8) 72%, #ffffff);
          outline-offset: 1px;
        }
        :host([data-motion="static"]) .pop { animation: none !important; transition: none !important; transform: none !important; }
        :host([data-motion="static"]) .m-slider-streaks i { animation: none !important; opacity: 0.42 !important; }
        :host([data-motion="static"]) .m-win-thumb,
        :host([data-motion="static"]) .m-slider-fill,
        :host([data-motion="static"]) .m-slider-thumb,
        :host([data-motion="static"]) .m-item,
        :host([data-motion="static"]) .m-fx-chip,
        :host([data-motion="static"]) .m-win-btn,
        :host([data-motion="static"]) .m-think-pill,
        :host([data-motion="static"]) .m-foot-link,
        :host([data-motion="static"]) .m-switch,
        :host([data-motion="static"]) .m-switch::after {
          transition: none !important;
        }
      </style>
      <div class="pop ctx-pop" id="wb-ctx-pop"><div class="pop-body" id="wb-ctx-body"></div></div>
      <div class="pop model-pop" id="wb-model-pop"><div class="pop-body" id="wb-model-body"></div></div>
    \`;

    const ctxPop = portalShadow.getElementById('wb-ctx-pop');
    const ctxBody = portalShadow.getElementById('wb-ctx-body');
    const modelPop = portalShadow.getElementById('wb-model-pop');
    const modelBody = portalShadow.getElementById('wb-model-body');

    // Ordered Bayer 4x4 Dither Waves renderer (explicit in-panel static mode so Windows remote/perf settings never freeze chosen effects)
    const isStaticMode = () => state.effectStyle === 'static';

    function drawDitherCanvas(canvas, variant, phase, palette, energy, isLight, softFade = false, surge = 0, tiltX = 0) {
      if (!canvas) return;
      const w = canvas.width;
      const h = canvas.height;
      const ctx2d = canvas.getContext('2d');
      if (!ctx2d) return;
      const img = ctx2d.createImageData(w, h);
      const data = img.data;
      const c0 = palette[0], c1 = palette[1], c2 = palette[2], c3 = palette[3];
      const amp = 0.76 + energy * 0.28 + surge * 0.24;

      for (let y = 0; y < h; y++) {
        const ny = (y + 0.5) / h;
        const rowOff = (y & 3) * 4;
        for (let x = 0; x < w; x++) {
          const nx = (x + 0.5) / w;
          const bayer = (BAYER4[rowOff + (x & 3)] + 0.5) / 16;
          const tiltSlope = (nx - 0.5) * tiltX * 0.11;
          let level = 0;
          let crest = false;

          if (variant === 'dither-lines') {
            const env = Math.pow(Math.sin(nx * Math.PI), 0.72);
            const w1 = 0.50 + tiltSlope + Math.sin(nx * 8.5 - phase * 0.72) * 0.26 * env * amp;
            const w2 = 0.50 + tiltSlope * 0.7 + Math.sin(nx * 12.5 + phase * 0.96 + 1.4) * 0.19 * env * amp;
            const w3 = 0.50 - tiltSlope * 0.5 + Math.cos(nx * 6.0 - phase * 0.54 + 2.5) * 0.30 * env * amp;
            const d1 = Math.abs(ny - w1);
            const d2 = Math.abs(ny - w2);
            const d3 = Math.abs(ny - w3);
            const minD = Math.min(d1, d2, d3);
            if (minD < 0.062) {
              crest = d1 < 0.062;
              level = 0.98;
            } else {
              level = Math.max(0, 1 - minD * 2.8) * (0.48 + 0.52 * env);
            }
          } else {
            // Layered ocean swells with calm, nebula-like gentle rhythm
            const yFar = 0.25 + tiltSlope * 0.45 + (Math.sin(nx * 5.2 - phase * 0.45) * 0.09 + Math.cos(nx * 9.8 + phase * 0.28) * 0.04) * amp;
            const yMid = 0.50 + tiltSlope * 0.75 + (Math.sin(nx * 4.2 - phase * 0.68 + 1.2) * 0.11 + Math.sin(nx * 8.2 - phase * 0.38) * 0.04) * amp;
            const yNear = 0.73 + tiltSlope * 1.0 + (Math.sin(nx * 3.4 - phase * 0.92 + 2.7) * 0.12 + Math.cos(nx * 6.8 + phase * 0.48) * 0.045) * amp;
            const pxStep = 1 / h;
            if (Math.abs(ny - yNear) < pxStep * 0.82 || Math.abs(ny - yMid) < pxStep * 0.72 || Math.abs(ny - yFar) < pxStep * 0.65) {
              crest = true;
              level = 1.0;
            } else if (ny > yNear) {
              level = 0.84 + (ny - yNear) * 0.35;
            } else if (ny > yMid) {
              level = 0.58 + (ny - yMid) * 0.52;
            } else if (ny > yFar) {
              level = 0.32 + (ny - yFar) * 0.55;
            } else {
              level = Math.max(0, 0.16 * (1 - (yFar - ny) * 3.0));
            }
          }

          if (softFade) level *= 0.90;
          const idx = (y * w + x) * 4;
          if (crest) {
            const cr = isLight ? c1 : c3;
            data[idx] = cr[0]; data[idx + 1] = cr[1]; data[idx + 2] = cr[2]; data[idx + 3] = isLight ? 245 : 255;
          } else {
            const scaled = Math.max(0, Math.min(1, level)) * 3;
            const band = Math.floor(scaled);
            const frac = scaled - band;
            const pick = band + (frac > bayer ? 1 : 0);
            if (pick <= 0) {
              data[idx + 3] = 0;
            } else {
              const col = isLight
                ? (pick === 1 ? c2 : (pick === 2 ? c1 : c0))
                : (pick === 1 ? c0 : (pick === 2 ? c1 : c2));
              data[idx] = col[0];
              data[idx + 1] = col[1];
              data[idx + 2] = col[2];
              data[idx + 3] = isLight ? (pick === 1 ? 155 : 220) : (pick === 1 ? 185 : 245);
            }
          }
        }
      }
      ctx2d.putImageData(img, 0, 0);
    }

    function stopDitherLoop() {
      if (state.ditherRaf) {
        cancelAnimationFrame(state.ditherRaf);
        state.ditherRaf = 0;
      }
      if (state.ditherTimer) {
        clearInterval(state.ditherTimer);
        state.ditherTimer = 0;
      }
    }

    function syncCanvasGrid(canvas, cellPx = 2.5) {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect || rect.width < 4 || rect.height < 4) return;
      const tw = Math.max(12, Math.min(220, Math.round(rect.width / cellPx)));
      const th = Math.max(8, Math.min(80, Math.round(rect.height / cellPx)));
      if (canvas.width !== tw) canvas.width = tw;
      if (canvas.height !== th) canvas.height = th;
    }

    function paintDitherOnce() {
      const light = isLightTheme();
      const surge = state.ditherSurge;
      const tiltX = state.ditherTiltX;
      const sliderCanvas = modelPop.querySelector('#m-dither-canvas');
      if (sliderCanvas && modelPop.classList.contains('open')) {
        syncCanvasGrid(sliderCanvas, 2.5);
        drawDitherCanvas(sliderCanvas, state.effectStyle, state.ditherPhase, state.ditherPalette, state.ditherEnergy, light, false, surge, tiltX);
      }
      const modelTopCanvas = modelPop.querySelector('#m-top-dither-canvas');
      if (modelTopCanvas && modelPop.classList.contains('open')) {
        syncCanvasGrid(modelTopCanvas, 2.5);
        drawDitherCanvas(modelTopCanvas, state.effectStyle, state.ditherPhase * 0.92 + 0.8, state.ditherPalette, 0.88, light, false, surge, tiltX);
      }
      const ctxCanvas = ctxPop.querySelector('#ctx-dither-canvas');
      if (ctxCanvas && ctxPop.classList.contains('open')) {
        syncCanvasGrid(ctxCanvas, 2.5);
        drawDitherCanvas(ctxCanvas, state.effectStyle, state.ditherPhase * 0.88, state.ditherPalette, 0.88, light, false, surge, tiltX);
      }
    }

    function ensureDitherLoop() {
      const isDither = state.effectStyle === 'dither-ocean' || state.effectStyle === 'dither-lines';
      const anyOpen = modelPop.classList.contains('open') || ctxPop.classList.contains('open');
      if (!isDither || !anyOpen || isStaticMode()) {
        stopDitherLoop();
        if (!isDither || isStaticMode()) {
          ctxPop.style.transform = '';
          modelPop.style.transform = '';
        }
        return;
      }
      // Paint immediately so frame 0 is never blank
      paintDitherOnce();
      const stepFrame = (now) => {
        const stillOpen = modelPop.classList.contains('open') || ctxPop.classList.contains('open');
        const stillDither = state.effectStyle === 'dither-ocean' || state.effectStyle === 'dither-lines';
        if (!stillOpen || !stillDither || isStaticMode()) {
          stopDitherLoop();
          return false;
        }
        if (!state.ditherLastFrame || now - state.ditherLastFrame >= 33) {
          const dt = state.ditherLastFrame ? Math.min(0.08, (now - state.ditherLastFrame) / 1000) : 0.033;
          state.ditherLastFrame = now;
          state.ditherPhase += dt * (0.52 + state.ditherEnergy * 0.34 + state.ditherSurge * 0.65);
          state.ditherSurge *= Math.pow(0.14, dt);
          if (state.ditherSurge < 0.005) state.ditherSurge = 0;
          state.ditherTiltX *= Math.pow(0.18, dt);
          if (Math.abs(state.ditherTiltX) < 0.005) state.ditherTiltX = 0;
          paintDitherOnce();
        }
        return true;
      };
      const tickFrame = (now) => {
        if (stepFrame(now)) {
          state.ditherRaf = requestAnimationFrame(tickFrame);
        }
      };
      if (!state.ditherRaf) {
        state.ditherLastFrame = performance.now();
        state.ditherRaf = requestAnimationFrame(tickFrame);
      }
      // Watchdog fallback for Windows remote desktop / throttled rAF environments (stops immediately on close)
      if (!state.ditherTimer) {
        state.ditherTimer = setInterval(() => {
          const now = performance.now();
          if (!state.ditherLastFrame || now - state.ditherLastFrame >= 120) {
            stepFrame(now);
          }
        }, 42);
      }
    }

    function triggerDitherSweep(popEl, palette, direction = 'lr') {
      const isDither = state.effectStyle === 'dither-ocean' || state.effectStyle === 'dither-lines';
      if (!isDither || isStaticMode() || !popEl || !popEl.classList.contains('open')) return;
      const rect = popEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const prev = state.sweepMap.get(popEl);
      if (prev?.raf) cancelAnimationFrame(prev.raf);
      if (prev?.timer) clearInterval(prev.timer);

      let canvas = popEl.querySelector(':scope > .wb-sweep-canvas');
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.className = 'wb-sweep-canvas';
        popEl.appendChild(canvas);
      }
      const cell = 5;
      const cw = Math.max(24, Math.round(rect.width / cell));
      const ch = Math.max(24, Math.round(rect.height / cell));
      if (canvas.width !== cw) canvas.width = cw;
      if (canvas.height !== ch) canvas.height = ch;

      const ctx2d = canvas.getContext('2d');
      if (!ctx2d) return;
      const pal = palette || state.ditherPalette;
      const c0 = pal[0], c1 = pal[1], c2 = pal[2], c3 = pal[3];
      const light = isLightTheme();
      const duration = 680;
      const startTime = performance.now();

      const drawSweep = (now) => {
        if (!popEl.classList.contains('open') || !canvas.isConnected) {
          state.sweepMap.delete(popEl);
          return;
        }
        const t = Math.min(1, (now - startTime) / duration);
        const eased = 1 - Math.pow(1 - t, 2.2);
        const front = -0.20 + eased * 1.48;
        const img = ctx2d.createImageData(cw, ch);
        const data = img.data;
        const bandWidth = 0.28;

        for (let y = 0; y < ch; y++) {
          const ny = (y + 0.5) / ch;
          const rowOff = (y & 3) * 4;
          for (let x = 0; x < cw; x++) {
            const nx = (x + 0.5) / cw;
            const axis = direction === 'bt' ? (1 - ny) : nx;
            const perp = direction === 'bt' ? nx : ny;
            const wobble = Math.sin(perp * 8.5 + eased * 7.5) * 0.065 + Math.cos(perp * 15.0 - eased * 5.0) * 0.03;
            const dist = front - (axis + wobble);
            if (dist < -0.05 || dist > bandWidth) continue;

            const bayer = (BAYER4[rowOff + (x & 3)] + 0.5) / 16;
            const idx = (y * cw + x) * 4;
            let intensity = 0;
            let isLeading = false;
            if (dist < 0.035) {
              intensity = 1 - Math.abs(dist) / 0.05;
              isLeading = dist > -0.015;
            } else {
              const tail = 1 - (dist - 0.035) / (bandWidth - 0.035);
              intensity = Math.max(0, tail * tail);
            }
            const fadeOut = t > 0.78 ? (1 - (t - 0.78) / 0.22) : 1;
            intensity *= fadeOut;

            if (isLeading && intensity > bayer * 0.55) {
              const lc = light ? c1 : c3;
              data[idx] = lc[0]; data[idx + 1] = lc[1]; data[idx + 2] = lc[2];
              data[idx + 3] = Math.round((light ? 225 : 245) * fadeOut);
            } else {
              const scaled = intensity * 3.2;
              const band = Math.floor(scaled);
              const frac = scaled - band;
              const pick = band + (frac > bayer ? 1 : 0);
              if (pick > 0) {
                const col = light
                  ? (pick === 1 ? c2 : (pick === 2 ? c1 : c0))
                  : (pick === 1 ? c0 : (pick === 2 ? c1 : c2));
                data[idx] = col[0]; data[idx + 1] = col[1]; data[idx + 2] = col[2];
                data[idx + 3] = Math.round((light ? 190 : 225) * Math.min(1, 0.45 + intensity));
              }
            }
          }
        }
        ctx2d.putImageData(img, 0, 0);

        if (t < 1) {
          const raf = requestAnimationFrame(drawSweep);
          const entry = state.sweepMap.get(popEl) || {};
          entry.raf = raf;
          entry.lastTick = now;
          state.sweepMap.set(popEl, entry);
        } else {
          const entry = state.sweepMap.get(popEl);
          if (entry?.timer) clearInterval(entry.timer);
          ctx2d.clearRect(0, 0, cw, ch);
          canvas.remove();
          state.sweepMap.delete(popEl);
        }
      };

      const timer = setInterval(() => {
        const entry = state.sweepMap.get(popEl);
        if (!entry) { clearInterval(timer); return; }
        const now = performance.now();
        if (!entry.lastTick || now - entry.lastTick >= 90) {
          drawSweep(now);
        }
      }, 36);
      const raf = requestAnimationFrame(drawSweep);
      state.sweepMap.set(popEl, { raf, timer, lastTick: startTime });
    }

    function attachCardTilt(popEl) {
      popEl.addEventListener('pointermove', (e) => {
        const isDither = state.effectStyle === 'dither-ocean' || state.effectStyle === 'dither-lines';
        if (!isDither || isStaticMode() || !popEl.classList.contains('open')) {
          popEl.style.transform = '';
          return;
        }
        const rect = popEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const rx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ry = ((e.clientY - rect.top) / rect.height) * 2 - 1;
        const compactScreen = window.innerWidth < 760 || window.innerHeight < 600;
        const maxY = compactScreen ? 2.4 : 4.2;
        const maxX = compactScreen ? 2.0 : 3.4;
        const degY = (rx * maxY).toFixed(2);
        const degX = (-ry * maxX).toFixed(2);
        popEl.style.transform = \`perspective(820px) rotateX(\${degX}deg) rotateY(\${degY}deg)\`;
        if (state.lastPtrX != null) {
          const dx = e.clientX - state.lastPtrX;
          state.ditherSurge = Math.min(0.65, state.ditherSurge + Math.min(0.18, Math.abs(dx) * 0.008));
          state.ditherTiltX = Math.max(-0.75, Math.min(0.75, rx * 0.65 + Math.max(-0.3, Math.min(0.3, dx * 0.02))));
        }
        state.lastPtrX = e.clientX;
      });
      popEl.addEventListener('pointerleave', () => {
        popEl.style.transform = '';
        state.lastPtrX = null;
      });
    }
    attachCardTilt(ctxPop);
    attachCardTilt(modelPop);

    ctxPop.addEventListener('pointerenter', () => {
      clearTimeout(state.closeTimer);
      state.ctxHover = true;
    });
    ctxPop.addEventListener('pointerleave', () => {
      state.ctxHover = false;
      ctxPop.style.transform = '';
      scheduleCtxClose();
    });

    function scheduleCtxClose() {
      clearTimeout(state.closeTimer);
      if (state.ctxPinned) return;
      state.closeTimer = setTimeout(() => {
        if (!state.ctxHover && !state.ctxPinned) {
          ctxPop.classList.remove('open');
          ensureDitherLoop();
        }
      }, 150);
    }

    function positionPopover(popEl, anchorEl, alignRight = false) {
      if (!anchorEl || !anchorEl.isConnected) return;
      const wasOpen = popEl.classList.contains('open');
      const r = anchorEl.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const margin = 10;
      const gap = 8;
      const spaceAbove = Math.max(0, r.top - margin - gap);
      const spaceBelow = Math.max(0, vh - r.bottom - margin - gap);
      const placeAbove = spaceAbove >= 220 || spaceAbove >= spaceBelow;
      const maxAvail = Math.min(vh - margin * 2, Math.max(160, placeAbove ? spaceAbove : spaceBelow));
      popEl.style.maxHeight = Math.round(maxAvail) + 'px';
      popEl.classList.add('open');
      const pw = popEl.offsetWidth || 280;
      const ph = popEl.offsetHeight || 200;
      let left = alignRight ? (r.right - pw) : r.left;
      if (left + pw > vw - margin) left = vw - pw - margin;
      if (left < margin) left = margin;
      let top = placeAbove ? (r.top - ph - gap) : (r.bottom + gap);
      if (top < margin) top = margin;
      if (top + ph > vh - margin) top = Math.max(margin, vh - ph - margin);
      popEl.style.left = Math.round(left) + 'px';
      popEl.style.top = Math.round(top) + 'px';
      ensureDitherLoop();
      if (!wasOpen) triggerDitherSweep(popEl, state.ditherPalette, 'bt');
    }

    let ctxHost = null;
    let ctxShadow = null;
    let modelBtnHost = null;
    let modelBtnShadow = null;

    function syncThemeAttr() {
      const mode = isLightTheme() ? 'light' : 'dark';
      const skin = CARD_SKINS.some(s => s.id === state.cardSkin) ? state.cardSkin : 'obsidian';
      const motion = isStaticMode() ? 'static' : 'active';
      const ctx = getModelContext();
      const { opt } = resolveActiveSelection(ctx.provider, ctx.draftModel);
      const accent = activeSliderPalette(opt).dot;
      for (const host of [portalHost, ctxHost, modelBtnHost]) {
        if (!host) continue;
        host.setAttribute('data-theme', mode);
        host.setAttribute('data-skin', skin);
        host.setAttribute('data-motion', motion);
        host.style.setProperty('--wb-accent', accent);
      }
    }

    function createCtxCapsuleHost() {
      const host = document.createElement('div');
      host.id = 'wb-capsule-ctx-host';
      host.style.cssText = 'display:inline-flex;align-items:center;margin-right:4px;flex:none;';
      const sr = host.attachShadow({ mode: 'open' });
      sr.innerHTML = \`
        <style>
          \${SHARED_CSS}
          .pill {
            appearance: none; border: 1px solid transparent; background: transparent;
            color: var(--wb-ink-2); font-family: var(--wb-font); font-size: 12px; font-weight: 500;
            line-height: 1; height: 28px; padding: 0 8px; border-radius: 8px;
            display: inline-flex; align-items: center; gap: 5px; cursor: pointer;
            white-space: nowrap; font-variant-numeric: tabular-nums;
            transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
          }
          .pill:hover, .pill.pinned { background: var(--wb-bg-hover); border-color: var(--wb-hairline); color: var(--wb-ink-1); }
          .pill svg { width: 13px; height: 13px; flex: none; opacity: 0.85; }
          .pill.warn .pct, .pill.warn svg { color: #e5a00d; }
          .pill.crit .pct, .pill.crit svg { color: #f45b69; }
          .pill.cache-cold svg { color: #f45b69; }
          .pill.cache-warn svg { color: #e5a00d; }
          .spd { display: inline-flex; align-items: center; gap: 4px; color: var(--wb-ink-2); font-weight: 400; }
          .spd-dot { width: 5px; height: 5px; border-radius: 50%; background: currentColor; opacity: 0.85; }
          .spd.fast .spd-dot { background: #34d399; }
          .spd.mid .spd-dot { background: #f59e0b; }
          .spd.slow .spd-dot { background: #f45b69; }
        </style>
        <button type="button" class="pill" id="ctx-pill" title="悬停查看上下文与缓存详情 · 点击固定">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4.03 3 9 3s9-1.34 9-3V5"/><path d="M3 12c0 1.66 4.03 3 9 3s9-1.34 9-3"/></svg>
          <span class="pct" id="pill-pct">0%</span>
          <span class="spd" id="pill-spd" style="display:none"><span class="spd-dot"></span><span id="pill-spd-val"></span></span>
        </button>
      \`;
      const btn = sr.getElementById('ctx-pill');
      btn.addEventListener('pointerenter', () => {
        clearTimeout(state.closeTimer);
        state.ctxHover = true;
        renderCtxPopover();
        positionPopover(ctxPop, btn, true);
      });
      btn.addEventListener('pointerleave', () => {
        state.ctxHover = false;
        scheduleCtxClose();
      });
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        state.ctxPinned = !state.ctxPinned;
        btn.classList.toggle('pinned', state.ctxPinned);
        if (state.ctxPinned) {
          closeModelPopover();
          renderCtxPopover();
          positionPopover(ctxPop, btn, true);
        } else {
          ctxPop.classList.remove('open');
        }
      });
      return { host, sr };
    }

    function createModelCapsuleHost() {
      const host = document.createElement('div');
      host.id = 'wb-capsule-model-host';
      host.style.cssText = 'display:inline-flex;align-items:center;flex:none;';
      const sr = host.attachShadow({ mode: 'open' });
      sr.innerHTML = \`
        <style>
          \${SHARED_CSS}
          .m-btn {
            appearance: none; border: 1px solid var(--wb-hairline); background: var(--wb-bg-hover);
            color: var(--wb-ink-1); font-family: var(--wb-font); font-size: 12.5px; font-weight: 500;
            line-height: 1; height: 28px; padding: 0 9px; border-radius: 999px;
            display: inline-flex; align-items: center; gap: 6px; cursor: pointer;
            white-space: nowrap; max-width: 250px;
            transition: background 120ms ease, border-color 120ms ease, opacity 120ms ease;
          }
          .m-btn:hover, .m-btn.open { background: var(--wb-bg-active); border-color: var(--wb-border); }
          .m-btn.disabled { opacity: 0.5; cursor: not-allowed; }
          .dot { width: 7px; height: 7px; border-radius: 50%; flex: none; }
          .name { overflow: hidden; text-overflow: ellipsis; max-width: 138px; }
          .eff { font-size: 12px; font-weight: 600; flex: none; }
          .chev { width: 12px; height: 12px; opacity: 0.6; flex: none; transition: transform 150ms ease; }
          .m-btn.open .chev { transform: rotate(180deg); }
          .upd-badge {
            width: 15px; height: 15px; border-radius: 50%; flex: none;
            display: inline-flex; align-items: center; justify-content: center;
            background: rgba(16, 185, 129, 0.22); color: #34d399;
            border: 1px solid rgba(52, 211, 153, 0.58);
            box-shadow: 0 0 8px rgba(52, 211, 153, 0.42);
            animation: wbUpdPulse 2.4s ease-in-out infinite;
          }
          :host([data-theme="light"]) .upd-badge {
            background: rgba(16, 185, 129, 0.16); color: #059669;
            border-color: rgba(5, 150, 105, 0.48);
          }
          .upd-badge svg { width: 9px; height: 9px; display: block; }
          @keyframes wbUpdPulse {
            0%, 100% { box-shadow: 0 0 5px rgba(52, 211, 153, 0.32); transform: scale(1); }
            50% { box-shadow: 0 0 11px rgba(52, 211, 153, 0.68); transform: scale(1.06); }
          }
          :host([data-motion="static"]) .upd-badge { animation: none !important; }
          :host([data-motion="static"]) .chev { transition: none !important; }
        </style>
        <button type="button" class="m-btn" id="wb-model-btn" title="切换模型与思考强度（Shift+点击打开原生菜单）">
          <span class="dot" id="mb-dot"></span>
          <span class="name" id="mb-name">模型</span>
          <span class="eff" id="mb-eff"></span>
          <span class="upd-badge" id="mb-upd" style="display:none" title="wb-capsule 有新版本，点开菜单底栏一键更新">
            <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9.5V2.5M3 5.2L6 2.2L9 5.2"/></svg>
          </span>
          <svg class="chev" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4.5L6 7.5L9 4.5"/></svg>
        </button>
      \`;
      const btn = sr.getElementById('wb-model-btn');
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const ctx = getModelContext();
        if (ctx.provider?.disabledTooltip) return;
        if (e.shiftKey) {
          openNativeModelMenu();
          return;
        }
        state.modelOpen = !state.modelOpen;
        btn.classList.toggle('open', state.modelOpen);
        if (state.modelOpen) {
          state.ctxPinned = false;
          ctxPop.classList.remove('open');
          ctxShadow?.getElementById('ctx-pill')?.classList.remove('pinned');
          state.hoveredModelDesc = '';
          renderModelPopover(true);
          positionPopover(modelPop, btn, true);
        } else {
          modelPop.classList.remove('open');
        }
      });
      return { host, sr };
    }

    function closeModelPopover() {
      state.modelOpen = false;
      modelPop.classList.remove('open');
      modelPop.style.transform = '';
      modelBtnShadow?.getElementById('wb-model-btn')?.classList.remove('open');
      ensureDitherLoop();
    }

    function openNativeModelMenu() {
      closeModelPopover();
      const { trigger } = getModelContext();
      if (!trigger) return;
      const parent = trigger.closest('.cr-model-selector');
      if (parent) parent.classList.remove('wb-capsule-enhanced');
      if (modelBtnHost) modelBtnHost.style.display = 'none';
      state.nativeOpen = true;
      trigger.click();

      // Watch for native popover close, then restore enhanced capsule cleanly
      const checkClosed = () => {
        const nativePop = document.querySelector('.cr-model-selector__popover');
        const expanded = trigger.getAttribute('aria-expanded') === 'true';
        if (!nativePop && !expanded) {
          state.nativeOpen = false;
          if (modelBtnHost) modelBtnHost.style.display = 'inline-flex';
          ensureMounted();
        } else {
          setTimeout(checkClosed, 180);
        }
      };
      setTimeout(checkClosed, 320);
    }

    function renderCtxCapsule() {
      if (!ctxShadow) return;
      const t = state.telemetry;
      const pill = ctxShadow.getElementById('ctx-pill');
      const pctEl = ctxShadow.getElementById('pill-pct');
      const spdWrap = ctxShadow.getElementById('pill-spd');
      const spdVal = ctxShadow.getElementById('pill-spd-val');
      if (!t || !t.hasData) {
        pctEl.textContent = '0%';
        spdWrap.style.display = 'none';
        pill.className = 'pill' + (state.ctxPinned ? ' pinned' : '');
        return;
      }
      const pctInt = Math.round(t.usedPct);
      pctEl.textContent = pctInt + '%';
      const elapsedMin = t.lastActivityAt ? (Date.now() - t.lastActivityAt) / 60000 : 0;
      const classes = ['pill'];
      if (state.ctxPinned) classes.push('pinned');
      if (t.usedPct >= 90) classes.push('crit');
      else if (t.usedPct >= 75) classes.push('warn');
      else if (t.lastCachePct !== null && elapsedMin >= 4) classes.push('cache-cold');
      else if (t.lastCachePct !== null && elapsedMin >= 3) classes.push('cache-warn');
      pill.className = classes.join(' ');

      if (t.lastTps != null) {
        spdWrap.style.display = 'inline-flex';
        spdVal.textContent = t.lastTps.toFixed(1) + ' tok/s';
        spdWrap.className = 'spd ' + (t.lastTps >= 25 ? 'fast' : (t.lastTps >= 10 ? 'mid' : 'slow'));
      } else {
        spdWrap.style.display = 'none';
      }
    }

    function renderCtxPopover() {
      const t = state.telemetry;
      if (!t || !t.hasData) {
        const ctx = getModelContext();
        const { opt, sel } = resolveActiveSelection(ctx.provider, ctx.draftModel);
        const maxStr = fmtWindow(sel?.maxInputTokens || opt?.selectedContextWindow || t?.maxTokens || 300000);
        ctxBody.innerHTML = \`
          <div class="ctx-used-line">
            <div><span class="ctx-used-pct">0%</span><span class="ctx-used-label">已用</span></div>
            <div class="ctx-frac">0 / \${maxStr}</div>
          </div>
          <div class="ctx-empty">当前为新对话或暂无 Token 采样，发出首条消息后实时显示上下文构成与缓存命中。</div>
        \`;
        return;
      }

      const elapsedMin = t.lastActivityAt ? (Date.now() - t.lastActivityAt) / 60000 : 0;
      const isCold = t.lastCachePct !== null && elapsedMin >= 4;
      const isWarn = t.lastCachePct !== null && elapsedMin >= 3 && !isCold;
      const statusHtml = t.lastCachePct === null
        ? ''
        : isCold
          ? '<span class="ctx-cache-status" style="color:#f45b69" title="距离上次请求已超 4 分钟，缓存可能已冷">✕</span>'
          : isWarn
            ? '<span class="ctx-cache-status" style="color:#e5a00d" title="缓存接近过期窗口">●</span>'
            : '<span class="ctx-cache-status" style="color:#34d399" title="缓存处于热态">✓</span>';

      const missText = t.cacheMissCount > 0 ? \` (\${t.cacheMissCount} 未命中)\` : '';
      const cachePctText = t.lastCachePct !== null ? \`\${Math.round(t.lastCachePct)}%\${missText}\` : '—';
      const totalCacheHtml = t.totalCachePct !== null
        ? \`<div class="ctx-sub-row"><span>累计缓存</span><span class="ctx-sub-val">\${t.totalCachePct.toFixed(1)}% · \${fmtTokens(t.totalCacheRead)}</span></div>\`
        : '';

      const pctText = (t.usedPct >= 10 ? Math.round(t.usedPct) : t.usedPct.toFixed(1)) + '%';
      const creditText = t.creditsTotal != null ? \`\${t.creditsTotal} 积分\` : (t.requestCount ? \`\${t.requestCount} 次请求\` : '');

      let barHtml = '';
      let listHtml = '';
      if (Array.isArray(t.categories) && t.categories.length) {
        barHtml = '<div class="ctx-track">' + t.categories.map(c => {
          const w = Math.max(1.2, Math.min(100, c.pctOfWindow));
          return \`<div class="ctx-seg" style="width:\${w}%;background:\${c.color}"></div>\`;
        }).join('') + '</div>';
        listHtml = '<div class="ctx-list">' + t.categories.map(c => {
          const p = c.pctOfWindow >= 1 ? Math.round(c.pctOfWindow) + '%' : '<1%';
          return \`<span class="ctx-dot" style="background:\${c.color}"></span><span class="ctx-cat-label">\${c.label}</span><span class="ctx-cat-pct">\${p}</span><span class="ctx-cat-val">\${fmtTokens(c.tokens)}</span>\`;
        }).join('') + '</div>';
      } else {
        const w = Math.max(1.5, Math.min(100, t.usedPct));
        barHtml = \`<div class="ctx-track"><div class="ctx-seg" style="width:\${w}%;background:#388bfd"></div></div>\`;
      }

      const leftFoot = t.lastDurationSec != null ? \`耗时 \${t.lastDurationSec}s\` : \`请求 \${t.requestCount} 次\`;
      const rightFoot = t.lastTps != null
        ? \`<span class="ctx-speed-val">\${t.lastTps.toFixed(1)} tok/s</span>\` + (t.avgTps != null ? \`<span class="ctx-speed-avg">· 均 \${Math.round(t.avgTps)}</span>\` : '')
        : \`<span class="ctx-speed-val">\${fmtTokens(t.totalOutput)} 输出</span>\`;

      const isDither = state.effectStyle === 'dither-ocean' || state.effectStyle === 'dither-lines';
      const ctxInfo = getModelContext();
      const { opt: curModelOpt } = resolveActiveSelection(ctxInfo.provider, ctxInfo.draftModel);
      state.ditherPalette = activeSliderPalette(curModelOpt).dither;
      const fxTagLabel = state.effectStyle === 'dither-lines' ? 'DITHER LINES' : 'DITHER WAVES';
      const ditherBannerHtml = isDither
        ? \`<div class="ctx-dither-banner"><canvas class="m-dither-canvas" id="ctx-dither-canvas" width="140" height="28"></canvas><div class="dither-badge-row"><span class="dither-tag">\${fxTagLabel}</span><span class="dither-tag">\${escapeHtml(curModelOpt?.name || 'WorkBuddy')}</span></div></div>\`
        : '';

      ctxBody.innerHTML = \`
        \${ditherBannerHtml}
        <div class="ctx-cache-block">
          <div class="ctx-row">
            <div class="ctx-cache-main">
              <span>缓存</span>
              <span class="ctx-cache-pct\${isCold ? ' cold' : ''}">\${cachePctText}</span>
              \${statusHtml}
            </div>
            <span style="font-size:11.5px;color:var(--wb-ink-3)">\${t.lastCacheRead > 0 ? fmtTokens(t.lastCacheRead) : ''}</span>
          </div>
          \${totalCacheHtml}
        </div>
        <div class="ctx-used-line">
          <div><span class="ctx-used-pct">\${pctText}</span><span class="ctx-used-label">已用</span></div>
          <div class="ctx-frac">\${fmtTokens(t.usedTokens)} / \${fmtWindow(t.maxTokens)}</div>
        </div>
        <div class="ctx-rem-line">
          <span>剩余可用 \${fmtTokens(t.remainingTokens)}</span>
          <span>\${creditText}</span>
        </div>
        \${barHtml}
        \${listHtml}
        <div class="ctx-foot">
          <span>\${leftFoot}</span>
          <div>\${rightFoot}</div>
        </div>
      \`;
      ensureDitherLoop();
    }

    function renderModelCapsuleButton() {
      if (!modelBtnShadow) return;
      const ctx = getModelContext();
      if (!ctx.provider) return;
      const { opt, sel } = resolveActiveSelection(ctx.provider, ctx.draftModel);
      const pal = modelPalette(opt?.id, opt?.name);
      const eff = getCurrentEffort(opt, sel);

      const btn = modelBtnShadow.getElementById('wb-model-btn');
      const dotEl = modelBtnShadow.getElementById('mb-dot');
      const nameEl = modelBtnShadow.getElementById('mb-name');
      const effEl = modelBtnShadow.getElementById('mb-eff');
      const updBadge = modelBtnShadow.getElementById('mb-upd');
      if (updBadge) {
        const um = state.updateMeta || {};
        if (um.hasUpdate && um.latestVersion) {
          updBadge.style.display = 'inline-flex';
          updBadge.title = \`wb-capsule 有新版本 v\${um.latestVersion}，点开菜单底栏一键更新\`;
        } else {
          updBadge.style.display = 'none';
        }
      }

      const disabledTip = ctx.provider.disabledTooltip;
      btn.classList.toggle('disabled', Boolean(disabledTip));
      btn.title = disabledTip || '切换模型与思考强度（Shift+点击打开原生菜单）';

      dotEl.style.background = opt?.busyLevel === 'unavailable' ? '#f45b69' : pal.dot;
      nameEl.textContent = opt?.name || sel?.name || '选择模型';
      if (eff && EFFORT_LABELS[eff]) {
        effEl.textContent = EFFORT_LABELS[eff];
        effEl.style.color = eff === 'off' ? 'var(--wb-ink-3)' : pal.text;
        effEl.style.display = 'inline';
      } else {
        effEl.style.display = 'none';
      }
    }

    function renderBadgeHtml(o) {
      if (o.busyLevel === 'unavailable') return '<span class="m-badge busy">暂不可用</span>';
      if (Array.isArray(o.badges) && o.badges[0]?.label) {
        const lbl = o.badges[0].label;
        const cls = /免费/.test(lbl) ? 'free' : (/折扣/.test(lbl) ? 'promo' : '');
        return \`<span class="m-badge \${cls}">\${escapeHtml(lbl)}</span>\`;
      }
      if (Array.isArray(o.tierBadges) && o.tierBadges[0]) {
        const lbl = typeof o.tierBadges[0] === 'string' ? o.tierBadges[0] : o.tierBadges[0].label;
        if (lbl) return \`<span class="m-badge">\${escapeHtml(lbl)}</span>\`;
      }
      return '';
    }

    function renderModelPopover(scrollToSelected = false) {
      const prevFocused = portalShadow.activeElement;
      let restoreFocus = null;
      if (prevFocused && modelPop.contains(prevFocused)) {
        if (prevFocused.id) restoreFocus = { type: 'id', val: prevFocused.id };
        else if (prevFocused.hasAttribute('data-win')) restoreFocus = { type: 'win', val: prevFocused.getAttribute('data-win') };
        else if (prevFocused.hasAttribute('data-model-id')) restoreFocus = { type: 'model', val: prevFocused.getAttribute('data-model-id') };
      }

      const ctx = getModelContext();
      const { provider } = ctx;
      if (!provider || !Array.isArray(provider.options)) {
        modelBody.innerHTML = '<div style="padding:10px;font-size:12px;color:var(--wb-ink-2)">未检测到模型选择器</div>';
        return;
      }

      const { opts: allOpts, opt: activeOpt, sel } = resolveActiveSelection(provider, ctx.draftModel);
      const featuredIds = new Set([
        activeOpt?.id,
        'deepseek-v4-pro', 'deepseek-v4.1-flash',
        'kimi-k3.1-pro', 'minimax-m4', 'hy4std', 'hy4flash-free', 'glm-5.4', 'step-5',
        'deep-model', 'balanced-model', 'fast-model'
      ]);
      const visibleOpts = state.compactList
        ? allOpts.filter(o => featuredIds.has(o.id) || o.groupId === 'custom')
        : allOpts;
      const finalOpts = visibleOpts.length >= 3 ? visibleOpts : allOpts;

      // Preserve group labels (e.g. 企业模型 / 自定义模型)
      const groupMap = new Map((provider.groups || []).map(g => [g.id, g.label]));
      let lastGroup = null;
      const listHtml = finalOpts.map(o => {
        let groupHeader = '';
        if (o.groupId && groupMap.has(o.groupId) && o.groupId !== lastGroup) {
          lastGroup = o.groupId;
          groupHeader = \`<div class="m-group-label">\${escapeHtml(groupMap.get(o.groupId))}</div>\`;
        }
        const isSel = o.id === activeOpt?.id;
        const pal = modelPalette(o.id, o.name);
        const eff = getCurrentEffort(o, isSel ? sel : null);
        const effStr = eff && EFFORT_LABELS[eff] ? EFFORT_LABELS[eff] : '';
        const effColor = eff === 'off' ? 'var(--wb-ink-3)' : pal.text;
        const badgeHtml = renderBadgeHtml(o);
        const renderCreditHtml = (opt) => {
          const pc = opt.promotionCredits;
          if (pc && typeof pc === 'object') {
            const disc = typeof pc.discounted === 'string' ? pc.discounted.trim() : '';
            const orig = typeof pc.original === 'string' ? pc.original.trim() : '';
            if (disc && orig && disc !== orig && pc.displayMode !== 'replace') {
              return \`<span class="m-credit"><span class="m-credit-orig">\${escapeHtml(orig)}</span><span class="m-credit-promo">\${escapeHtml(disc)}</span></span>\`;
            }
            const picked = disc || orig || (typeof pc.label === 'string' ? pc.label : (typeof pc.text === 'string' ? pc.text : ''));
            if (picked) {
              const isFreeVal = /^(x?0+(\.0+)?x?)$/i.test(picked);
              return \`<span class="m-credit\${isFreeVal ? ' m-credit-promo' : ''}">\${escapeHtml(picked)}</span>\`;
            }
          } else if (typeof pc === 'string' && pc.trim()) {
            return \`<span class="m-credit">\${escapeHtml(pc.trim())}</span>\`;
          }
          const cr = opt.credits;
          if (typeof cr === 'string' && cr.trim()) {
            return \`<span class="m-credit">\${escapeHtml(cr.trim())}</span>\`;
          }
          if (typeof cr === 'number' && Number.isFinite(cr)) {
            return \`<span class="m-credit">x\${cr}</span>\`;
          }
          return '';
        };
        const creditHtml = renderCreditHtml(o);
        const editHtml = (o.configurable || o.configIssue) && typeof provider.onAction === 'function'
          ? \`<span class="m-edit-btn" data-edit-id="\${escapeHtml(o.id)}" title="配置此模型">⚙</span>\`
          : '';
        const checkHtml = isSel
          ? '<svg class="m-check" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8.5L6.5 11.5L12.5 4.5"/></svg>'
          : '';
        return groupHeader + \`
          <button type="button" class="m-item\${isSel ? ' selected' : ''}\${o.disabled ? ' disabled' : ''}" data-model-id="\${escapeHtml(o.id)}" title="\${escapeHtml(o.disabledReason || o.description || o.name)}">
            <span class="m-dot" style="background:\${o.busyLevel === 'unavailable' ? '#f45b69' : pal.dot}"></span>
            <span class="m-name">\${escapeHtml(o.name)}</span>
            \${effStr ? \`<span class="m-eff" style="color:\${effColor}">\${effStr}</span>\` : ''}
            \${badgeHtml}
            <span class="m-right-meta">\${creditHtml}\${editHtml}\${checkHtml}</span>
          </button>
        \`;
      }).join('');

      // Optional Max mode toggle if supported by current WorkBuddy account
      const maxHtml = typeof provider.onMaxModeChange === 'function'
        ? \`<div class="m-top-bar"><span>Max 模式</span><div class="m-switch\${provider.isMaxMode ? ' on' : ''}" id="m-max-switch" role="switch" aria-checked="\${!!provider.isMaxMode}"></div></div>\`
        : '';

      // Live description line
      const descText = state.hoveredModelDesc || activeOpt?.description || '';
      const descHtml = descText ? \`<div class="m-desc-line" id="m-desc-line">\${escapeHtml(descText)}</div>\` : '<div class="m-desc-line" id="m-desc-line" style="display:none"></div>';

      // Context window switcher capsule bar
      let winHtml = '';
      if (activeOpt && Array.isArray(activeOpt.supportedContextWindows) && activeOpt.supportedContextWindows.length > 1) {
        const optimisticWin = state.pendingWin && state.pendingWin.id === activeOpt.id && Date.now() < state.pendingWin.until
          ? state.pendingWin.win
          : null;
        const curWin = optimisticWin || activeOpt.selectedContextWindow || sel?.maxInputTokens || activeOpt.defaultContextWindow;
        const winPal = activeSliderPalette(activeOpt);
        winHtml = \`
          <div class="m-win-bar" style="border-color: color-mix(in srgb, \${winPal.dot} 32%, var(--wb-border)); --wb-win-accent: \${winPal.dot};">
            <span class="m-win-label">上下文窗口</span>
            <div class="m-win-btns" id="m-win-btns">
              <span class="m-win-thumb" id="m-win-thumb"></span>
              \${activeOpt.supportedContextWindows.map(w => \`
                <button type="button" class="m-win-btn\${w === curWin ? ' active' : ''}" data-win="\${w}">\${fmtWindow(w)}</button>
              \`).join('')}
            </div>
          </div>
        \`;
      }

      // Effort slider + thinking quick toggle
      const steps = getEffortSteps(activeOpt);
      const curEff = getCurrentEffort(activeOpt, sel);
      const curIdx = Math.max(0, steps.indexOf(curEff));
      const isOff = curEff === 'off';
      const sPal = activeSliderPalette(activeOpt);
      const isDither = state.effectStyle === 'dither-ocean' || state.effectStyle === 'dither-lines';
      state.ditherPalette = sPal.dither;
      state.ditherEnergy = isOff ? 0.25 : (steps.length <= 1 ? 0.85 : (0.35 + (curIdx / (steps.length - 1)) * 0.65));
      const calcSliderGeom = (idx, offNow) => {
        const ratio = steps.length <= 1 ? 1 : (idx / (steps.length - 1));
        const thumbLeft = \`calc(15px + (100% - 30px) * \${ratio})\`;
        const fillWidth = (steps.length <= 1 || (!offNow && idx >= steps.length - 1))
          ? '100%'
          : (offNow ? '30px' : \`calc(30px + (100% - 30px) * \${ratio})\`);
        return { thumbLeft, fillWidth };
      };
      let effortHtml = '';
      if (steps.length > 0) {
        const { thumbLeft, fillWidth } = calcSliderGeom(curIdx, isOff);
        const ticksHtml = steps.length > 1
          ? steps.map((_, idx) => {
              const rTick = idx / (steps.length - 1);
              return idx === curIdx ? '' : \`<span class="m-tick" style="left:calc(15px + (100% - 30px) * \${rTick})"></span>\`;
            }).join('')
          : '';
        const thinkPillHtml = activeOpt?.canDisableThinking
          ? \`<button type="button" class="m-think-pill\${!isOff ? ' on' : ''}" id="m-think-toggle">\${!isOff ? '思考 开' : '思考 关'}</button>\`
          : '';
        const fillInnerHtml = isDither
          ? '<canvas class="m-dither-canvas" id="m-dither-canvas" width="112" height="14"></canvas>'
          : '<div class="m-slider-streaks"><i></i><i></i><i></i></div>';
        const fillBgStyle = isDither ? 'background:rgba(10,10,14,0.86);' : \`background:\${sPal.grad};\`;
        effortHtml = \`
          <div class="m-effort-sec">
            <div class="m-effort-head">
              <div class="m-effort-left">
                <span class="m-effort-title">思考强度</span>
                \${thinkPillHtml}
              </div>
              <span class="m-effort-val" id="m-eff-val" style="color:\${isOff ? 'var(--wb-ink-3)' : sPal.text}">\${EFFORT_LABELS[steps[curIdx]] || curEff || ''}</span>
            </div>
            <div class="m-slider\${isOff ? ' is-off' : ''}" id="m-slider" title="点击或拖动切换思考强度 · 右键切换配色" style="box-shadow: 0 0 18px \${sPal.glow};">
              <div class="m-slider-fill" id="m-slider-fill" style="width:\${fillWidth};\${fillBgStyle}">
                \${fillInnerHtml}
              </div>
              <div class="m-slider-ticks">\${ticksHtml}</div>
              <div class="m-slider-thumb" id="m-slider-thumb" style="left:\${thumbLeft};"></div>
            </div>
          </div>
        \`;
      }

      const curSkinObj = CARD_SKINS.find(s => s.id === state.cardSkin) || CARD_SKINS[0];
      const curFxObj = EFFECT_STYLES.find(f => f.id === state.effectStyle) || EFFECT_STYLES[0];
      const curThemeObj = SLIDER_THEMES.find(t => t.id === state.sliderTheme) || SLIDER_THEMES[0];
      const filterLabel = state.compactList ? \`全部 (\${allOpts.length})\` : '只看常用';
      const customBtnHtml = provider.footerAction?.label
        ? \`<button type="button" class="m-foot-link" id="m-footer-action">\${escapeHtml(provider.footerAction.label)}</button>\`
        : '';
      const um = state.updateMeta || {};
      const curVerStr = um.currentVersion || VERSION.replace(/^wb-capsule-/, '');
      let updBtnLabel = '更新';
      let updBtnClass = 'm-foot-link';
      let updBtnDisabled = false;
      let updBtnTitle = \`当前 v\${curVerStr} · 点击检查更新\`;
      if (um.status === 'checking') {
        updBtnLabel = '检查中...';
        updBtnDisabled = true;
        updBtnTitle = '正在检查 GitHub 最新版本';
      } else if (um.status === 'updating') {
        updBtnLabel = '更新中...';
        updBtnDisabled = true;
        updBtnTitle = um.message || '正在下载并校验更新';
      } else if (um.status === 'restarting') {
        updBtnLabel = '热加载中...';
        updBtnDisabled = true;
        updBtnTitle = um.message || '更新完成，正在热加载';
      } else if (um.hasUpdate && um.latestVersion) {
        updBtnLabel = \`<span class="m-upd-dot"></span>更新 v\${escapeHtml(um.latestVersion)}\`;
        updBtnClass = 'm-foot-link has-update';
        updBtnTitle = \`发现新版本 v\${um.latestVersion}（当前 v\${curVerStr}），点击一键热更新\`;
      } else if (um.status === 'latest') {
        updBtnLabel = '已最新';
        updBtnTitle = \`当前 v\${curVerStr} 已是最新版本 · 再次点击重新检查\`;
      } else if (um.status === 'error') {
        updBtnLabel = '重试更新';
        updBtnClass = 'm-foot-link is-err';
        updBtnTitle = um.message || '检查更新失败，点击重试';
      }
      const updateBtnHtml = \`<button type="button" class="\${updBtnClass}" id="m-update-btn" title="\${escapeHtml(updBtnTitle)}"\${updBtnDisabled ? ' disabled' : ''}>\${updBtnLabel}</button>\`;

      syncThemeAttr();

      const modelTopDitherHtml = isDither
        ? \`<div class="m-dither-banner"><canvas class="m-dither-canvas" id="m-top-dither-canvas" width="140" height="19"></canvas><div class="dither-badge-row"><span class="dither-tag">\${curFxObj.icon} \${curFxObj.label}</span><span class="dither-tag">\${escapeHtml(activeOpt?.name || 'Model')}</span></div></div>\`
        : '';

      modelBody.innerHTML = \`
        \${modelTopDitherHtml}
        \${maxHtml}
        <div class="m-list" id="m-list">\${listHtml}</div>
        \${descHtml}
        \${winHtml}
        \${effortHtml}
        <div class="m-fx-row">
          <button type="button" class="m-fx-chip" id="m-cycle-skin" title="切换卡片皮肤（曜石暗夜 / 毛玻璃 / 赛博霓虹 / 复古终端）">
            <span>\${curSkinObj.icon}</span><span>\${curSkinObj.label}</span>
          </button>
          <button type="button" class="m-fx-chip\${isDither ? ' is-live' : ''}" id="m-cycle-effect" title="切换动效风格（点阵海浪 / 声波点阵 / 星云流光）">
            <span>\${curFxObj.icon}</span><span>\${curFxObj.label}</span>
          </button>
          <button type="button" class="m-fx-chip" id="m-cycle-theme" title="切换配色主题">
            <span class="m-fx-swatch" style="background:\${sPal.dot}"></span><span>\${curThemeObj.label}</span>
          </button>
        </div>
        <div class="m-foot-tools">
          <div class="m-foot-group">
            <button type="button" class="m-foot-link" id="m-toggle-filter">\${filterLabel}</button>
            \${customBtnHtml}
            \${updateBtnHtml}
          </div>
          <button type="button" class="m-foot-link" id="m-open-native">原生菜单</button>
        </div>
      \`;

      // Auto-scroll selected item into center when first opened
      if (scrollToSelected) {
        requestAnimationFrame(() => {
          const listEl = modelPop.querySelector('#m-list');
          const selEl = listEl?.querySelector('.m-item.selected');
          if (listEl && selEl) {
            listEl.scrollTop = Math.max(0, selEl.offsetTop - listEl.clientHeight / 2 + selEl.clientHeight / 2);
          }
        });
      }

      // Bind Max switch
      modelPop.querySelector('#m-max-switch')?.addEventListener('click', (e) => {
        e.stopPropagation();
        provider.onMaxModeChange?.(!provider.isMaxMode);
        setTimeout(() => { if (state.modelOpen) renderModelPopover(false); }, 60);
      });

      // Bind model items
      const descEl = modelPop.querySelector('#m-desc-line');
      for (const item of modelPop.querySelectorAll('.m-item')) {
        const id = item.getAttribute('data-model-id');
        const target = allOpts.find(o => o.id === id);
        item.addEventListener('pointerenter', () => {
          if (descEl && target?.description) {
            descEl.textContent = target.description;
            descEl.style.display = 'block';
          }
        });
        item.addEventListener('click', (e) => {
          e.stopPropagation();
          const editTarget = e.target.closest?.('[data-edit-id]');
          if (editTarget) {
            closeModelPopover();
            provider.onAction?.(editTarget.getAttribute('data-edit-id'), 'edit');
            return;
          }
          if (!target || target.disabled) return;
          commitSelectModel(getModelContext(), target);
          refreshModelUiNow();
          triggerDitherSweep(modelPop, activeSliderPalette(target).dither, 'lr');
        });
      }

      // Position / smoothly slide context window capsule thumb
      const positionWinThumb = (animate = false) => {
        const btnsWrap = modelPop.querySelector('#m-win-btns');
        const thumbEl = modelPop.querySelector('#m-win-thumb');
        const activeBtn = btnsWrap?.querySelector('.m-win-btn.active');
        if (!btnsWrap || !thumbEl || !activeBtn) return;
        const targetLeft = activeBtn.offsetLeft;
        const targetWidth = activeBtn.offsetWidth;
        if (!targetWidth) return;
        const prev = state.winThumbPos;
        const sameModel = prev && prev.modelId === activeOpt?.id && prev.left != null && prev.width != null;
        const allowAnim = animate && !isStaticMode();
        if (allowAnim && sameModel && (Math.abs(prev.left - targetLeft) > 0.5 || Math.abs(prev.width - targetWidth) > 0.5)) {
          thumbEl.style.transition = 'none';
          thumbEl.style.opacity = '1';
          thumbEl.style.width = prev.width + 'px';
          thumbEl.style.transform = \`translate3d(\${prev.left}px, 0, 0)\`;
          void thumbEl.offsetWidth;
          thumbEl.style.transition = '';
          requestAnimationFrame(() => {
            thumbEl.style.width = targetWidth + 'px';
            thumbEl.style.transform = \`translate3d(\${targetLeft}px, 0, 0)\`;
          });
        } else {
          if (!allowAnim) thumbEl.style.transition = 'none';
          thumbEl.style.opacity = '1';
          thumbEl.style.width = targetWidth + 'px';
          thumbEl.style.transform = \`translate3d(\${targetLeft}px, 0, 0)\`;
          if (!allowAnim) {
            void thumbEl.offsetWidth;
            thumbEl.style.transition = '';
          }
        }
        state.winThumbPos = { modelId: activeOpt?.id || null, left: targetLeft, width: targetWidth };
      };
      requestAnimationFrame(() => positionWinThumb(true));

      // Bind context window quick buttons
      for (const wb of modelPop.querySelectorAll('.m-win-btn')) {
        wb.addEventListener('click', (e) => {
          e.stopPropagation();
          const win = Number(wb.getAttribute('data-win'));
          if (activeOpt && Number.isFinite(win)) {
            const btnsWrap = modelPop.querySelector('#m-win-btns');
            const thumbEl = modelPop.querySelector('#m-win-thumb');
            btnsWrap?.querySelectorAll('.m-win-btn').forEach(b => b.classList.toggle('active', b === wb));
            if (thumbEl && wb.offsetWidth) {
              thumbEl.style.opacity = '1';
              thumbEl.style.width = wb.offsetWidth + 'px';
              thumbEl.style.transform = \`translate3d(\${wb.offsetLeft}px, 0, 0)\`;
              state.winThumbPos = { modelId: activeOpt.id, left: wb.offsetLeft, width: wb.offsetWidth };
            }
            commitContextWindow(getModelContext(), activeOpt, win);
            triggerDitherSweep(modelPop, activeSliderPalette(activeOpt).dither, 'lr');
            clearTimeout(state.winSyncTimer);
            state.winSyncTimer = setTimeout(() => {
              renderModelCapsuleButton();
              if (state.modelOpen) renderModelPopover(false);
            }, 460);
          }
        });
      }

      // Bind quick thinking toggle pill
      modelPop.querySelector('#m-think-toggle')?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!activeOpt) return;
        commitThinkingToggle(getModelContext(), activeOpt, isOff);
        refreshModelUiNow();
        triggerDitherSweep(modelPop, activeSliderPalette(activeOpt).dither, 'lr');
      });

      // Bind effort slider drag & right-click theme cycle
      const slider = modelPop.querySelector('#m-slider');
      if (slider && steps.length > 0) {
        const fill = modelPop.querySelector('#m-slider-fill');
        const thumb = modelPop.querySelector('#m-slider-thumb');
        const valEl = modelPop.querySelector('#m-eff-val');

        const idxFromClientX = (clientX) => {
          if (steps.length <= 1) return 0;
          const rect = slider.getBoundingClientRect();
          const usable = Math.max(1, rect.width - 30);
          const ratio = Math.max(0, Math.min(1, (clientX - rect.left - 15) / usable));
          return Math.round(ratio * (steps.length - 1));
        };

        const previewIdx = (idx) => {
          const step = steps[idx];
          const offNow = step === 'off';
          const { thumbLeft, fillWidth } = calcSliderGeom(idx, offNow);
          thumb.style.left = thumbLeft;
          fill.style.width = fillWidth;
          slider.classList.toggle('is-off', offNow);
          valEl.textContent = EFFORT_LABELS[step] || step;
          valEl.style.color = offNow ? 'var(--wb-ink-3)' : sPal.text;
          state.ditherEnergy = offNow ? 0.25 : (steps.length <= 1 ? 0.85 : (0.35 + (idx / (steps.length - 1)) * 0.65));
        };

        slider.addEventListener('pointerdown', (e) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          slider.setPointerCapture(e.pointerId);
          state.dragging = true;
          slider.classList.add('dragging');
          const idx = idxFromClientX(e.clientX);
          state.dragValueIndex = idx;
          previewIdx(idx);
        });

        slider.addEventListener('pointermove', (e) => {
          if (!state.dragging) return;
          state.ditherSurge = Math.min(1.4, state.ditherSurge + 0.16);
          const idx = idxFromClientX(e.clientX);
          if (idx !== state.dragValueIndex) {
            state.ditherTiltX = idx > (state.dragValueIndex ?? idx) ? 0.9 : -0.9;
            state.dragValueIndex = idx;
            previewIdx(idx);
          }
        });

        const finishDrag = (e) => {
          if (!state.dragging) return;
          state.dragging = false;
          slider.classList.remove('dragging');
          const idx = state.dragValueIndex != null ? state.dragValueIndex : idxFromClientX(e.clientX);
          state.dragValueIndex = null;
          commitEffortStep(getModelContext(), activeOpt, steps[idx]);
          refreshModelUiNow();
        };
        slider.addEventListener('pointerup', finishDrag);
        slider.addEventListener('pointercancel', finishDrag);

        slider.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const curT = SLIDER_THEMES.findIndex(t => t.id === state.sliderTheme);
          const next = SLIDER_THEMES[(curT + 1) % SLIDER_THEMES.length];
          state.sliderTheme = next.id;
          localStorage.setItem(THEME_STORAGE_KEY, next.id);
          renderModelPopover(false);
        });
      }

      modelPop.querySelector('#m-cycle-skin')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const curS = CARD_SKINS.findIndex(s => s.id === state.cardSkin);
        const nextS = CARD_SKINS[(curS + 1) % CARD_SKINS.length];
        state.cardSkin = nextS.id;
        localStorage.setItem(SKIN_STORAGE_KEY, nextS.id);
        syncThemeAttr();
        renderModelPopover(false);
        triggerDitherSweep(modelPop, state.ditherPalette, 'lr');
        if (ctxPop.classList.contains('open')) {
          renderCtxPopover();
          triggerDitherSweep(ctxPop, state.ditherPalette, 'lr');
        }
      });

      modelPop.querySelector('#m-cycle-effect')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const curE = EFFECT_STYLES.findIndex(f => f.id === state.effectStyle);
        const nextE = EFFECT_STYLES[(curE + 1) % EFFECT_STYLES.length];
        state.effectStyle = nextE.id;
        localStorage.setItem(EFFECT_STORAGE_KEY, nextE.id);
        syncThemeAttr();
        renderModelPopover(false);
        triggerDitherSweep(modelPop, state.ditherPalette, 'lr');
        if (ctxPop.classList.contains('open')) {
          renderCtxPopover();
          triggerDitherSweep(ctxPop, state.ditherPalette, 'lr');
        }
      });

      modelPop.querySelector('#m-cycle-theme')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const curT = SLIDER_THEMES.findIndex(t => t.id === state.sliderTheme);
        const nextT = SLIDER_THEMES[(curT + 1) % SLIDER_THEMES.length];
        state.sliderTheme = nextT.id;
        localStorage.setItem(THEME_STORAGE_KEY, nextT.id);
        renderModelPopover(false);
        triggerDitherSweep(modelPop, state.ditherPalette, 'lr');
        if (ctxPop.classList.contains('open')) {
          renderCtxPopover();
          triggerDitherSweep(ctxPop, state.ditherPalette, 'lr');
        }
      });

      modelPop.querySelector('#m-toggle-filter')?.addEventListener('click', (e) => {
        e.stopPropagation();
        state.compactList = !state.compactList;
        localStorage.setItem(FILTER_MODE_KEY, state.compactList ? '1' : '0');
        renderModelPopover(true);
      });

      modelPop.querySelector('#m-footer-action')?.addEventListener('click', (e) => {
        e.stopPropagation();
        closeModelPopover();
        provider.footerAction?.onClick?.();
      });

      modelPop.querySelector('#m-update-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const m = state.updateMeta || {};
        if (m.status === 'checking' || m.status === 'updating' || m.status === 'restarting') return;
        if (m.hasUpdate) {
          state.updateMeta = { ...m, status: 'updating', message: '正在下载并校验更新...' };
          window.__wbCapsuleAction = { type: 'apply-update', ts: Date.now() };
        } else {
          state.updateMeta = { ...m, status: 'checking', message: '检查更新中...' };
          window.__wbCapsuleAction = { type: 'check-update', ts: Date.now() };
        }
        renderModelPopover(false);
      });

      modelPop.querySelector('#m-open-native')?.addEventListener('click', (e) => {
        e.stopPropagation();
        openNativeModelMenu();
      });

      if (restoreFocus && modelPop.classList.contains('open')) {
        let nextFocusEl = null;
        if (restoreFocus.type === 'id') {
          nextFocusEl = modelPop.querySelector('#' + restoreFocus.val);
        } else if (restoreFocus.type === 'win') {
          nextFocusEl = modelPop.querySelector(\`.m-win-btn[data-win="\${restoreFocus.val}"]\`);
        } else if (restoreFocus.type === 'model') {
          for (const el of modelPop.querySelectorAll('.m-item')) {
            if (el.getAttribute('data-model-id') === restoreFocus.val) { nextFocusEl = el; break; }
          }
        }
        nextFocusEl?.focus?.({ preventScroll: true });
      }

      ensureDitherLoop();
    }

    function ensureMounted() {
      syncThemeAttr();
      const toolbarRight = document.querySelector('.cr-input-toolbar__right');
      const modelSelector = toolbarRight?.querySelector('.cr-model-selector') || document.querySelector('.cr-model-selector');

      if (toolbarRight && modelSelector) {
        if (!ctxHost || !ctxHost.isConnected) {
          const built = createCtxCapsuleHost();
          ctxHost = built.host;
          ctxShadow = built.sr;
          toolbarRight.insertBefore(ctxHost, modelSelector);
        }
        if (!state.nativeOpen) {
          modelSelector.classList.add('wb-capsule-enhanced');
          if (!modelBtnHost || !modelBtnHost.isConnected) {
            const built = createModelCapsuleHost();
            modelBtnHost = built.host;
            modelBtnShadow = built.sr;
            modelSelector.appendChild(modelBtnHost);
          } else {
            modelBtnHost.style.display = 'inline-flex';
          }
        }
        renderCtxCapsule();
        renderModelCapsuleButton();
      }
    }

    const onDocClick = (e) => {
      const path = e.composedPath ? e.composedPath() : [];
      if (state.modelOpen && !path.includes(modelPop) && !path.includes(modelBtnHost)) {
        closeModelPopover();
      }
      if (state.ctxPinned && !path.includes(ctxPop) && !path.includes(ctxHost)) {
        state.ctxPinned = false;
        ctxPop.classList.remove('open');
        ctxShadow?.getElementById('ctx-pill')?.classList.remove('pinned');
      }
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (state.modelOpen) closeModelPopover();
        if (state.ctxPinned) {
          state.ctxPinned = false;
          ctxPop.classList.remove('open');
          ctxShadow?.getElementById('ctx-pill')?.classList.remove('pinned');
        }
        return;
      }
      if (!state.modelOpen) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const ctx = getModelContext();
        const { opt, sel } = resolveActiveSelection(ctx.provider, ctx.draftModel);
        const steps = getEffortSteps(opt);
        if (steps.length > 1) {
          e.preventDefault();
          const curIdx = Math.max(0, steps.indexOf(getCurrentEffort(opt, sel)));
          const nextIdx = Math.max(0, Math.min(steps.length - 1, curIdx + (e.key === 'ArrowRight' ? 1 : -1)));
          if (nextIdx !== curIdx) {
            commitEffortStep(ctx, opt, steps[nextIdx]);
            refreshModelUiNow();
          }
        }
      }
    };

    document.addEventListener('click', onDocClick, true);
    document.addEventListener('keydown', onKeyDown, true);

    const observer = new MutationObserver(() => { ensureMounted(); });
    observer.observe(document.body, { childList: true, subtree: true });
    const themeObserver = new MutationObserver(() => {
      syncThemeAttr();
      if (ctxPop.classList.contains('open') || modelPop.classList.contains('open')) paintDitherOnce();
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-cr-theme', 'style'] });
    const crThemeRoot = document.querySelector('.cr-theme');
    if (crThemeRoot && crThemeRoot !== document.documentElement) {
      themeObserver.observe(crThemeRoot, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-cr-theme', 'style'] });
    }

    window.__wbCapsuleUpdate = (telemetry) => {
      state.telemetry = telemetry;
      ensureMounted();
      renderCtxCapsule();
      if (ctxPop.classList.contains('open')) renderCtxPopover();
      renderModelCapsuleButton();
    };

    window.__wbCapsuleUpdateMeta = (meta) => {
      if (!meta || typeof meta !== 'object') return;
      state.updateMeta = { ...state.updateMeta, ...meta };
      renderModelCapsuleButton();
      if (modelPop.classList.contains('open')) renderModelPopover(false);
    };

    window.__wbCapsuleCleanup = () => {
      stopDitherLoop();
      observer.disconnect();
      themeObserver.disconnect();
      document.removeEventListener('click', onDocClick, true);
      document.removeEventListener('keydown', onKeyDown, true);
      portalHost?.remove();
      ctxHost?.remove();
      modelBtnHost?.remove();
      document.querySelectorAll('.cr-model-selector.wb-capsule-enhanced').forEach(el => el.classList.remove('wb-capsule-enhanced'));
      globalStyle?.remove();
      delete window.__wbCapsuleUpdate;
      delete window.__wbCapsuleUpdateMeta;
      delete window.__wbCapsuleAction;
      delete window.__wbCapsuleVersion;
    };

    window.__wbCapsuleVersion = VERSION;
    ensureMounted();
    return 'installed:' + VERSION;
  })()`;
  return { version: UI_VERSION, script };
}
