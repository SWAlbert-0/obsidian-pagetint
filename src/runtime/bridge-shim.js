  if (globalThis.__VAULT_PAGETINT_LOADED__) return;
  if (document.getElementById('pagetint-ui')) return;
  globalThis.__VAULT_PAGETINT_LOADED__ = true;

  // Prevent Electron / Obsidian / AMD loaders from hijacking UMD vendor bundles.
  var module = undefined, exports = undefined, define = undefined;

  // Helper to mount static shadow DOM templates without innerHTML.
  function mountStaticShadowTemplate(shadowRoot, htmlMarkup) {
    const parsed = new DOMParser().parseFromString(htmlMarkup, 'text/html');
    for (const node of [...parsed.head.childNodes, ...parsed.body.childNodes]) {
      shadowRoot.appendChild(document.importNode(node, true));
    }
  }
  globalThis.__PAGETINT_MOUNT_TEMPLATE__ = mountStaticShadowTemplate;

  // Detect optional Obsidian PageTint parent plugin bridge (same-origin iframe).
  let obsidianBridge = null;
  try {
    if (window.parent && window.parent !== window && window.parent.__OBSIDIAN_PAGETINT_BRIDGE__) {
      obsidianBridge = window.parent.__OBSIDIAN_PAGETINT_BRIDGE__;
    }
  } catch { /* cross-origin parent */ }

  // Hide PageTint floating UI during PDF printing while keeping text highlights intact.
  if (!document.getElementById('vault-pagetint-print-style')) {
    const printStyle = document.createElement('style');
    printStyle.id = 'vault-pagetint-print-style';
    printStyle.textContent = '@media print{#pagetint-ui,#vault-pagetint-dock{display:none!important}}';
    (document.head || document.documentElement).appendChild(printStyle);
  }

  function resolveVaultPageUrl(rawUrl) {
    const input = String(rawUrl || location.href);
    const encodeSegment = seg => {
      try { return encodeURIComponent(decodeURIComponent(seg)); }
      catch { return encodeURIComponent(seg); }
    };
    const isCurrent = input === location.href || input.split('#')[0] === location.href.split('#')[0];
    let parsed;
    try { parsed = new URL(input); } catch { parsed = null; }
    if (parsed && /^https?:$/.test(parsed.protocol) && parsed.hostname === 'vault.local') {
      const segs = parsed.pathname.split('/').filter(Boolean).map(encodeSegment);
      return 'https://vault.local/' + segs.join('/');
    }
    if (parsed && /^https?:$/.test(parsed.protocol) && !isCurrent) {
      return null;
    }

    if (isCurrent && obsidianBridge && typeof obsidianBridge.resolvePageUrl === 'function') {
      try {
        const bridgedUrl = obsidianBridge.resolvePageUrl(window);
        if (bridgedUrl) return bridgedUrl;
      } catch { /* fall back to path derivation */ }
    }

    const pathname = (parsed ? parsed.pathname : location.pathname || '').replace(/\\/g, '/');
    const rawSegments = pathname.split('/').filter(Boolean);
    const relSegs = rawSegments.slice(-3).map(encodeSegment);
    return 'https://vault.local/' + (relSegs.join('/') || 'page.html');
  }

  const VAULT_PAGE_URL = resolveVaultPageUrl(location.href);

  const STORAGE_PREFIX = 'vault-pagetint:';
  const memoryFallback = new Map();
  let useMemoryOnly = false;
  if (!obsidianBridge) {
    try {
      const probeKey = STORAGE_PREFIX + '__probe__';
      localStorage.setItem(probeKey, '1');
      localStorage.removeItem(probeKey);
    } catch {
      useMemoryOnly = true;
    }
  }

  const storageListeners = new Set();
  const messageListeners = new Set();
  const cloneVal = val => val === undefined ? undefined : JSON.parse(JSON.stringify(val));

  function readAllRaw() {
    const out = {};
    if (useMemoryOnly) {
      for (const [k, v] of memoryFallback.entries()) out[k] = cloneVal(v);
      return out;
    }
    for (let i = 0; i < localStorage.length; i++) {
      const fullKey = localStorage.key(i);
      if (!fullKey || !fullKey.startsWith(STORAGE_PREFIX)) continue;
      const key = fullKey.slice(STORAGE_PREFIX.length);
      try { out[key] = JSON.parse(localStorage.getItem(fullKey)); } catch { /* skip corrupt */ }
    }
    return out;
  }

  function readOneRaw(key) {
    if (useMemoryOnly) return memoryFallback.has(key) ? cloneVal(memoryFallback.get(key)) : undefined;
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    if (raw === null) return undefined;
    try { return JSON.parse(raw); } catch { return undefined; }
  }

  function writeOneRaw(key, value) {
    if (useMemoryOnly) { memoryFallback.set(key, cloneVal(value)); return; }
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
  }

  function removeOneRaw(key) {
    if (useMemoryOnly) { memoryFallback.delete(key); return; }
    localStorage.removeItem(STORAGE_PREFIX + key);
  }

  function emitStorageChanges(changes) {
    if (!changes || !Object.keys(changes).length) return;
    queueMicrotask(() => {
      for (const fn of storageListeners) {
        try { fn(cloneVal(changes), 'local'); } catch (err) { console.error('[pagetint]', err); }
      }
    });
  }

  if (obsidianBridge && typeof obsidianBridge.subscribe === 'function') {
    const unsubscribe = obsidianBridge.subscribe(changes => emitStorageChanges(changes));
    window.addEventListener('pagehide', () => { try { unsubscribe(); } catch { /* ignore */ } });
  } else if (!useMemoryOnly) {
    window.addEventListener('storage', event => {
      if (!event.key || !event.key.startsWith(STORAGE_PREFIX)) return;
      const key = event.key.slice(STORAGE_PREFIX.length);
      const change = {};
      if (event.oldValue !== null) {
        try { change.oldValue = JSON.parse(event.oldValue); } catch { /* ignore */ }
      }
      if (event.newValue !== null) {
        try { change.newValue = JSON.parse(event.newValue); } catch { /* ignore */ }
      }
      emitStorageChanges({ [key]: change });
    });
  }

  const chrome = {
    runtime: {
      id: obsidianBridge ? 'obsidian-pagetint-plugin' : 'vault-pagetint-offline',
      onMessage: {
        addListener(fn) { if (typeof fn === 'function') messageListeners.add(fn); },
        removeListener(fn) { messageListeners.delete(fn); }
      }
    },
    storage: {
      local: {
        async get(keys) {
          if (obsidianBridge) return cloneVal(await obsidianBridge.get(keys));
          if (keys === null || keys === undefined) return readAllRaw();
          if (typeof keys === 'string') {
            const val = readOneRaw(keys);
            return val === undefined ? {} : { [keys]: val };
          }
          if (Array.isArray(keys)) {
            const res = {};
            for (const k of keys) {
              const val = readOneRaw(k);
              if (val !== undefined) res[k] = val;
            }
            return res;
          }
          if (typeof keys === 'object') {
            const res = {};
            for (const [k, fallback] of Object.entries(keys)) {
              const val = readOneRaw(k);
              res[k] = val === undefined ? cloneVal(fallback) : val;
            }
            return res;
          }
          return {};
        },
        async set(items) {
          if (!items || typeof items !== 'object') return;
          if (obsidianBridge) {
            await obsidianBridge.set(cloneVal(items));
            return;
          }
          const changes = {};
          for (const [k, v] of Object.entries(items)) {
            const oldValue = readOneRaw(k);
            writeOneRaw(k, v);
            changes[k] = oldValue === undefined ? { newValue: cloneVal(v) } : { oldValue, newValue: cloneVal(v) };
          }
          emitStorageChanges(changes);
        },
        async remove(keys) {
          const list = Array.isArray(keys) ? keys : [keys];
          if (obsidianBridge) {
            await obsidianBridge.remove(list);
            return;
          }
          const changes = {};
          for (const k of list) {
            const oldValue = readOneRaw(k);
            if (oldValue !== undefined) {
              removeOneRaw(k);
              changes[k] = { oldValue };
            }
          }
          emitStorageChanges(changes);
        }
      },
      onChanged: {
        addListener(fn) { if (typeof fn === 'function') storageListeners.add(fn); },
        removeListener(fn) { storageListeners.delete(fn); }
      }
    }
  };
