  (function mountVaultDock() {
    const C = globalThis.PageTint;
    const A = globalThis.PageTintActivation;
    const E = globalThis.PageTintExport;
    const isZh = (navigator.language || '').toLowerCase().startsWith('zh');
    const L = isZh ? {
      title: 'PageTint 离线标注',
      modeObsidian: 'Obsidian 持久化',
      modeOffline: 'v__PLUGIN_VERSION__',
      pageStat: '本页标记 / 批注',
      vaultStat: '全库已标页 / 总数',
      pause: '暂停标注',
      resume: '恢复标注',
      running: '运行中',
      paused: '已暂停',
      exportMd: '导出本页 Markdown',
      exportMdSub: '含高亮与批注',
      exportJson: '备份批注数据 (JSON)',
      exportJsonSub: '跨端迁移',
      importJson: '导入批注备份 (JSON)',
      importJsonSub: '自动合并',
      clearPage: '清空本页标注',
      clearPageSub: '仅影响当前页',
      pillActive: '标注',
      pillPaused: '已暂停',
      hintTop: '划选文字即可高亮、改色或写 TeX 批注。',
      hintKeys: ['高亮', '加粗', '变色', '撤销'],
      msgResumed: '已恢复标注',
      msgPaused: '已暂停标注，已有数据安全保留',
      msgSavedVault: p => `已保存到库内：${p}`,
      msgExported: f => `已导出 ${f}`,
      msgExportFail: m => `导出失败：${m}`,
      msgBackedUp: (m, p) => `已备份 ${m} 条标记（${p} 页）`,
      msgImported: (a, s) => `导入完成：写入 ${a} 条标记${s ? `，跳过 ${s} 条` : ''}`,
      msgImportFail: m => `导入失败：${m}`,
      msgNoClear: '本页当前没有可清空的标注',
      confirmClear: n => `确定清空本页的全部 ${n} 条标注吗？`,
      msgCleared: n => `已清空本页 ${n} 条标注`,
      invalidJson: '无效的 PageTint 备份 JSON'
    } : {
      title: 'PageTint',
      modeObsidian: 'Obsidian vault',
      modeOffline: 'v__PLUGIN_VERSION__',
      pageStat: 'Page marks / notes',
      vaultStat: 'Vault pages / marks',
      pause: 'Pause annotations',
      resume: 'Resume annotations',
      running: 'Active',
      paused: 'Paused',
      exportMd: 'Export page to Markdown',
      exportMdSub: 'With highlights & notes',
      exportJson: 'Export JSON backup',
      exportJsonSub: 'Portable across apps',
      importJson: 'Import JSON backup',
      importJsonSub: 'Merge safely',
      clearPage: 'Clear page annotations',
      clearPageSub: 'Current page only',
      pillActive: 'Annotate',
      pillPaused: 'Paused',
      hintTop: 'Select text to highlight, style, or add TeX comments.',
      hintKeys: ['Highlight', 'Bold', 'Color', 'Undo'],
      msgResumed: 'Annotations resumed',
      msgPaused: 'Annotations paused (data preserved)',
      msgSavedVault: p => `Saved to vault: ${p}`,
      msgExported: f => `Exported ${f}`,
      msgExportFail: m => `Export failed: ${m}`,
      msgBackedUp: (m, p) => `Backed up ${m} marks (${p} pages)`,
      msgImported: (a, s) => `Imported ${a} marks${s ? ` (${s} skipped)` : ''}`,
      msgImportFail: m => `Import failed: ${m}`,
      msgNoClear: 'No annotations to clear on this page',
      confirmClear: n => `Clear all ${n} annotations on this page?`,
      msgCleared: n => `Cleared ${n} annotations`,
      invalidJson: 'Invalid PageTint backup JSON'
    };

    const dockHost = document.createElement('div');
    dockHost.id = 'vault-pagetint-dock';
    dockHost.style.cssText = 'all:initial!important;position:fixed!important;right:16px!important;bottom:14px!important;z-index:2147483646!important;pointer-events:none!important;';
    const shadow = dockHost.attachShadow({ mode: 'closed' });

    const templateMarkup = `<style>
      :host{
        --d-bg:rgba(255,255,255,.92);--d-panel:#ffffff;--d-text:#1f2937;--d-muted:#64748b;
        --d-border:#d7e1e7;--d-accent:#087e8b;--d-accent-soft:#e6f4f5;--d-danger:#b42318;
        --d-shadow:0 8px 28px rgba(15,23,42,.14),0 1px 4px rgba(15,23,42,.08);
        font:13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;
        color:var(--d-text);
      }
      :host([data-dark="true"]){
        --d-bg:rgba(22,28,36,.92);--d-panel:#161d26;--d-text:#e2e8f0;--d-muted:#94a3b8;
        --d-border:#2d3a4b;--d-accent:#38bdf8;--d-accent-soft:rgba(56,189,248,.14);--d-danger:#f87171;
        --d-shadow:0 12px 32px rgba(0,0,0,.45),0 1px 4px rgba(0,0,0,.28);
      }
      *{box-sizing:border-box}
      .wrap{position:relative;display:flex;flex-direction:column;align-items:flex-end;gap:8px;pointer-events:none}
      .pill{
        pointer-events:auto;display:inline-flex;align-items:center;gap:6px;
        height:32px;padding:0 11px;border-radius:999px;cursor:pointer;
        border:1px solid var(--d-border);background:var(--d-bg);color:var(--d-text);
        box-shadow:var(--d-shadow);backdrop-filter:blur(8px);font:inherit;font-size:12.5px;font-weight:500;
        transition:border-color .15s,background-color .15s,opacity .15s;
      }
      .pill:hover{border-color:var(--d-accent)}
      .pill[data-paused="true"]{opacity:.68}
      .dot{width:7px;height:7px;border-radius:50%;background:var(--d-accent);flex-shrink:0}
      .pill[data-paused="true"] .dot{background:var(--d-muted)}
      .badge{
        padding:0 6px;border-radius:999px;background:var(--d-accent-soft);
        color:var(--d-accent);font-size:11px;font-weight:600;line-height:18px;
      }
      .panel{
        pointer-events:auto;width:262px;max-width:calc(100vw - 24px);
        background:var(--d-panel);border:1px solid var(--d-border);border-radius:12px;
        box-shadow:var(--d-shadow);padding:12px;display:flex;flex-direction:column;gap:9px;
      }
      .panel[hidden]{display:none!important}
      .head{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .head strong{font-size:13.5px;letter-spacing:.01em}
      .ver{font-size:11px;color:var(--d-muted)}
      .stats{
        display:grid;grid-template-columns:1fr 1fr;gap:6px;
        padding:7px 9px;border-radius:8px;border:1px solid var(--d-border);
        background:var(--d-bg);font-size:11.5px;color:var(--d-muted);
      }
      .stats b{display:block;color:var(--d-text);font-size:14px;font-weight:650}
      .btn-list{display:flex;flex-direction:column;gap:5px}
      .btn{
        width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;
        padding:7px 10px;border-radius:8px;border:1px solid var(--d-border);
        background:transparent;color:var(--d-text);cursor:pointer;font:inherit;font-size:12.5px;text-align:left;
        transition:background-color .14s,border-color .14s;
      }
      .btn:hover{background:var(--d-accent-soft);border-color:var(--d-accent)}
      .btn.danger{color:var(--d-danger)}
      .btn.danger:hover{background:rgba(180,35,24,.09);border-color:var(--d-danger)}
      .btn small{font-size:11px;color:var(--d-muted)}
      .msg{font-size:11.5px;color:var(--d-accent);min-height:0;word-break:break-word}
      .msg[hidden]{display:none!important}
      .hint{
        padding-top:7px;border-top:1px solid var(--d-border);
        font-size:11px;line-height:1.55;color:var(--d-muted);
      }
      .hint code{
        font-family:Consolas,ui-monospace,monospace;font-size:10.5px;
        padding:1px 4px;border-radius:4px;border:1px solid var(--d-border);color:var(--d-text);
      }
      input[type="file"]{display:none}
    </style>
    <div class="wrap">
      <section class="panel" hidden role="dialog" aria-label="PageTint">
        <div class="head"><strong data-title></strong><span class="ver" data-ver></span></div>
        <div class="stats">
          <div><span data-page-label></span><b data-page-stat>0 / 0</b></div>
          <div><span data-vault-label></span><b data-vault-stat>0 / 0</b></div>
        </div>
        <div class="btn-list">
          <button class="btn" data-toggle-enabled><span data-toggle-label></span><small data-toggle-state></small></button>
          <button class="btn" data-export-md><span data-export-md-label></span><small data-export-md-sub></small></button>
          <button class="btn" data-export-json><span data-export-json-label></span><small data-export-json-sub></small></button>
          <button class="btn" data-import-json><span data-import-json-label></span><small data-import-json-sub></small></button>
          <button class="btn danger" data-clear-page><span data-clear-label></span><small data-clear-sub></small></button>
        </div>
        <div class="msg" data-msg hidden role="status"></div>
        <div class="hint" data-hint></div>
        <input type="file" accept="application/json,.json" data-file-input>
      </section>
      <button class="pill" type="button" aria-expanded="false">
        <span class="dot"></span>
        <span class="pill-text"></span>
        <span class="badge" hidden>0</span>
      </button>
    </div>`;

    globalThis.__PAGETINT_MOUNT_TEMPLATE__(shadow, templateMarkup);

    const $ = sel => shadow.querySelector(sel);
    $('[data-title]').textContent = L.title;
    $('[data-ver]').textContent = obsidianBridge ? L.modeObsidian : L.modeOffline;
    $('[data-page-label]').textContent = L.pageStat;
    $('[data-vault-label]').textContent = L.vaultStat;
    $('[data-export-md-label]').textContent = L.exportMd;
    $('[data-export-md-sub]').textContent = L.exportMdSub;
    $('[data-export-json-label]').textContent = L.exportJson;
    $('[data-export-json-sub]').textContent = L.exportJsonSub;
    $('[data-import-json-label]').textContent = L.importJson;
    $('[data-import-json-sub]').textContent = L.importJsonSub;
    $('[data-clear-label]').textContent = L.clearPage;
    $('[data-clear-sub]').textContent = L.clearPageSub;

    const hintEl = $('[data-hint]');
    hintEl.append(L.hintTop, document.createElement('br'));
    const keys = [['Ctrl+Q', L.hintKeys[0]], ['Ctrl+B', L.hintKeys[1]], ['Alt+C', L.hintKeys[2]], ['Ctrl+Z', L.hintKeys[3]]];
    keys.forEach(([k, label], idx) => {
      if (idx > 0) hintEl.append(' · ');
      const code = document.createElement('code');
      code.textContent = k;
      hintEl.append(code, ' ' + label);
    });

    const panel = $('.panel');
    const pill = $('.pill');
    const pillText = $('.pill-text');
    const badge = $('.badge');
    const msgEl = $('[data-msg]');
    const fileInput = $('[data-file-input]');
    let msgTimer;

    function showMsg(text) {
      msgEl.textContent = text;
      msgEl.hidden = false;
      clearTimeout(msgTimer);
      msgTimer = setTimeout(() => { msgEl.hidden = true; }, 4000);
    }

    function syncTheme() {
      const attr = document.documentElement.getAttribute('data-theme');
      const isDark = attr ? attr === 'dark' : Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
      dockHost.setAttribute('data-dark', String(isDark));
    }
    syncTheme();
    new MutationObserver(syncTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    async function refreshStats() {
      const records = await chrome.storage.local.get(null);
      const state = A.resolve(document, location.href, records);
      const currentKey = C.pageKey(location.href);
      const allMarks = Object.entries(records)
        .filter(([k, n]) => k.startsWith(C.PREFIX) && C.validNote(n))
        .map(([, n]) => n);
      const pageMarks = allMarks.filter(n => C.pageKey(n.url) === currentKey);
      const pageComments = pageMarks.filter(n => (n.note || '').trim()).length;
      const pages = C.groupPages(records).length;

      pill.setAttribute('data-paused', String(!state.enabled));
      pillText.textContent = state.enabled ? L.pillActive : L.pillPaused;
      badge.textContent = String(pageMarks.length);
      badge.hidden = pageMarks.length === 0;
      $('[data-page-stat]').textContent = `${pageMarks.length} / ${pageComments}`;
      $('[data-vault-stat]').textContent = `${pages} / ${allMarks.length}`;
      $('[data-toggle-label]').textContent = state.enabled ? L.pause : L.resume;
      $('[data-toggle-state]').textContent = state.enabled ? L.running : L.paused;
    }

    function downloadText(filename, content, mime) {
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    }

    function setOpen(open) {
      panel.hidden = !open;
      pill.setAttribute('aria-expanded', String(open));
      if (open) refreshStats();
    }

    for (const ev of ['mouseup', 'click']) {
      dockHost.addEventListener(ev, e => e.stopPropagation());
    }

    pill.onclick = () => setOpen(panel.hidden);

    document.addEventListener('click', e => {
      if (!panel.hidden && !e.composedPath().includes(dockHost)) setOpen(false);
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !panel.hidden) setOpen(false);
    });

    $('[data-toggle-enabled]').onclick = async () => {
      const records = await chrome.storage.local.get(A.ENABLED);
      const next = records[A.ENABLED] === false;
      await chrome.storage.local.set({ [A.ENABLED]: next });
      showMsg(next ? L.msgResumed : L.msgPaused);
      await refreshStats();
    };

    $('[data-export-md]').onclick = async () => {
      try {
        const records = await chrome.storage.local.get(null);
        const currentKey = C.pageKey(location.href);
        const pageMarks = Object.entries(records)
          .filter(([k, n]) => k.startsWith(C.PREFIX) && C.validNote(n) && C.pageKey(n.url) === currentKey)
          .map(([, n]) => n);
        const result = E.exportPage(document, pageMarks);
        if (obsidianBridge && typeof obsidianBridge.saveMarkdown === 'function') {
          const savedPath = await obsidianBridge.saveMarkdown(result.filename, result.markdown, window);
          showMsg(savedPath ? L.msgSavedVault(savedPath) : L.msgExported(result.filename));
        } else {
          downloadText(result.filename, result.markdown, 'text/markdown;charset=utf-8');
          showMsg(L.msgExported(result.filename));
        }
      } catch (err) {
        showMsg(L.msgExportFail(err.message));
      }
    };

    $('[data-export-json]').onclick = async () => {
      const records = await chrome.storage.local.get(null);
      const today = new Date().toISOString().slice(0, 10);
      const payload = {
        format: 'pagetint-vault-backup',
        version: 1,
        sourceId: chrome.runtime.id,
        exportedAt: new Date().toISOString(),
        summary: {
          pages: C.groupPages(records).length,
          marks: Object.keys(records).filter(k => k.startsWith(C.PREFIX)).length,
          keys: Object.keys(records).length
        },
        records
      };
      const name = `pagetint-backup-${today}.json`;
      downloadText(name, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
      showMsg(L.msgBackedUp(payload.summary.marks, payload.summary.pages));
    };

    $('[data-import-json]').onclick = () => { fileInput.value = ''; fileInput.click(); };
    fileInput.onchange = async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (!parsed || typeof parsed !== 'object' || !parsed.records || typeof parsed.records !== 'object' || Array.isArray(parsed.records)) {
          throw new Error(L.invalidJson);
        }
        const toWrite = {};
        let added = 0, skipped = 0;
        const existing = await chrome.storage.local.get(null);
        for (const [key, val] of Object.entries(parsed.records)) {
          if (['__proto__', 'prototype', 'constructor'].includes(key)) continue;
          if (key.startsWith(C.PREFIX)) {
            if (!C.validNote(val) || key !== C.PREFIX + val.id) { skipped++; continue; }
            if (!Object.hasOwn(existing, key) || (val.updatedAt || '') > (existing[key]?.updatedAt || '')) {
              toWrite[key] = val;
              added++;
            } else {
              skipped++;
            }
          } else if (!Object.hasOwn(existing, key)) {
            toWrite[key] = val;
          }
        }
        if (Object.keys(toWrite).length) await chrome.storage.local.set(toWrite);
        showMsg(L.msgImported(added, skipped));
        await refreshStats();
      } catch (err) {
        showMsg(L.msgImportFail(err.message));
      }
    };

    $('[data-clear-page]').onclick = async () => {
      const records = await chrome.storage.local.get(null);
      const currentKey = C.pageKey(location.href);
      const keys = Object.entries(records)
        .filter(([k, n]) => k.startsWith(C.PREFIX) && C.validNote(n) && C.pageKey(n.url) === currentKey)
        .map(([k]) => k);
      if (!keys.length) { showMsg(L.msgNoClear); return; }
      if (!window.confirm(L.confirmClear(keys.length))) return;
      await chrome.storage.local.remove(keys);
      showMsg(L.msgCleared(keys.length));
      await refreshStats();
    };

    chrome.storage.onChanged.addListener(() => { refreshStats(); });
    document.documentElement.append(dockHost);
    refreshStats();
  })();

  globalThis.__VAULT_PAGETINT__ = Object.freeze({
    version: '__PLUGIN_VERSION__',
    pageUrl: VAULT_PAGE_URL,
    storage: chrome.storage.local,
    storageMode: obsidianBridge ? 'obsidian-plugin' : (useMemoryOnly ? 'memory' : 'localStorage'),
    useMemoryOnly
  });
