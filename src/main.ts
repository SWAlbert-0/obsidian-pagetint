import { Notice, Plugin, TFile, normalizePath } from 'obsidian';
import { getMessages } from './i18n';
import { PageTintSettingTab } from './settings';
import type {
  ObsidianPageTintBridge,
  PageSummary,
  PageTintNote,
  PageTintPluginData,
  PageTintSettings,
  StorageChangeListener,
  StorageChanges,
  VaultAnnotationStats,
} from './types';
import {
  ENABLED_KEY,
  NOTE_PREFIX,
  VIEW_TYPE_PAGETINT_HTML,
  cloneJson,
  decodeVaultPathFromUrl,
  encodeVaultUrl,
  isValidNoteRecord,
} from './utils';
import { PageTintHtmlView } from './view';

const DEFAULT_SETTINGS: PageTintSettings = {
  registerHtmlExtension: true,
  showToolbarBar: true,
  exportFolder: '',
};

export default class PageTintPlugin extends Plugin {
  settings: PageTintSettings = cloneJson(DEFAULT_SETTINGS);
  records: Record<string, unknown> = {};
  extensionConflict = false;

  private readonly storageListeners = new Set<StorageChangeListener>();
  private saveQueue: Promise<void> = Promise.resolve();
  private bridgeObject: ObsidianPageTintBridge | null = null;

  async onload(): Promise<void> {
    const saved = (await this.loadData()) as Partial<PageTintPluginData> | null;
    if (saved && typeof saved === 'object') {
      this.settings = Object.assign({}, DEFAULT_SETTINGS, saved.settings || {});
      this.records = saved.records && typeof saved.records === 'object' ? cloneJson(saved.records) : {};
    }

    this.installParentBridge();
    this.registerView(VIEW_TYPE_PAGETINT_HTML, leaf => new PageTintHtmlView(leaf, this));

    if (this.settings.registerHtmlExtension) {
      try {
        this.registerExtensions(['html', 'htm'], VIEW_TYPE_PAGETINT_HTML);
      } catch {
        this.extensionConflict = true;
      }
    }

    const msg = getMessages();

    this.registerEvent(
      this.app.workspace.on('file-menu', (menu, file) => {
        if (file instanceof TFile && /^(html|htm)$/i.test(file.extension)) {
          menu.addItem(item => {
            item
              .setTitle(msg.openInPageTint)
              .setIcon('highlighter')
              .onClick(() => {
                void this.openHtmlInPageTint(file);
              });
          });
        }
      })
    );

    this.addCommand({
      id: 'open-active-html',
      name: msg.cmdOpenActiveHtml,
      checkCallback: checking => {
        const file = this.app.workspace.getActiveFile();
        if (!file || !/^(html|htm)$/i.test(file.extension)) return false;
        if (!checking) void this.openHtmlInPageTint(file);
        return true;
      },
    });

    this.addCommand({
      id: 'toggle-annotations',
      name: msg.cmdToggleAnnotations,
      callback: () => {
        void this.toggleGlobalEnabled();
      },
    });

    this.addCommand({
      id: 'export-annotations-summary',
      name: msg.cmdExportSummary,
      callback: () => {
        void this.exportAllAnnotationsSummary();
      },
    });

    this.addSettingTab(new PageTintSettingTab(this.app, this));
  }

  onunload(): void {
    if (this.bridgeObject && window.__OBSIDIAN_PAGETINT_BRIDGE__ === this.bridgeObject) {
      delete window.__OBSIDIAN_PAGETINT_BRIDGE__;
    }
    this.bridgeObject = null;
    this.storageListeners.clear();
  }

  private installParentBridge(): void {
    this.bridgeObject = {
      resolvePageUrl: iframeWin => {
        const filePath = iframeWin?.frameElement?.getAttribute?.('data-pagetint-file-path');
        return filePath ? encodeVaultUrl(filePath) : null;
      },
      get: keys => this.storageGet(keys),
      set: items => this.storageSet(items),
      remove: keys => this.storageRemove(keys),
      subscribe: fn => this.subscribeStorage(fn),
      saveMarkdown: (filename, markdown, iframeWin) => this.saveExportedMarkdown(filename, markdown, iframeWin),
    };
    window.__OBSIDIAN_PAGETINT_BRIDGE__ = this.bridgeObject;
  }

  subscribeStorage(listener: StorageChangeListener): () => void {
    this.storageListeners.add(listener);
    return () => {
      this.storageListeners.delete(listener);
    };
  }

  private emitStorageChanges(changes: StorageChanges): void {
    if (!Object.keys(changes).length) return;
    for (const fn of this.storageListeners) {
      try {
        fn(cloneJson(changes));
      } catch (err) {
        console.error('[pagetint]', err);
      }
    }
  }

  persistData(): Promise<void> {
    const snapshot: PageTintPluginData = {
      settings: cloneJson(this.settings),
      records: cloneJson(this.records),
    };
    this.saveQueue = this.saveQueue
      .then(() => this.saveData(snapshot))
      .catch(err => {
        console.error('[pagetint] saveData failed', err);
      });
    return this.saveQueue;
  }

  async storageGet(
    keys: string | string[] | Record<string, unknown> | null | undefined
  ): Promise<Record<string, unknown>> {
    if (keys === null || keys === undefined) return cloneJson(this.records);
    if (typeof keys === 'string') {
      return Object.prototype.hasOwnProperty.call(this.records, keys)
        ? { [keys]: cloneJson(this.records[keys]) }
        : {};
    }
    if (Array.isArray(keys)) {
      const out: Record<string, unknown> = {};
      for (const k of keys) {
        if (Object.prototype.hasOwnProperty.call(this.records, k)) {
          out[k] = cloneJson(this.records[k]);
        }
      }
      return out;
    }
    if (typeof keys === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, fallback] of Object.entries(keys)) {
        out[k] = Object.prototype.hasOwnProperty.call(this.records, k)
          ? cloneJson(this.records[k])
          : cloneJson(fallback);
      }
      return out;
    }
    return {};
  }

  async storageSet(items: Record<string, unknown>): Promise<void> {
    if (!items || typeof items !== 'object') return;
    const changes: StorageChanges = {};
    for (const [k, v] of Object.entries(items)) {
      if (k === '__proto__' || k === 'prototype' || k === 'constructor') continue;
      const had = Object.prototype.hasOwnProperty.call(this.records, k);
      const oldValue = had ? cloneJson(this.records[k]) : undefined;
      this.records[k] = cloneJson(v);
      changes[k] = had ? { oldValue, newValue: cloneJson(v) } : { newValue: cloneJson(v) };
    }
    await this.persistData();
    this.emitStorageChanges(changes);
  }

  async storageRemove(keys: string | string[]): Promise<void> {
    const list = Array.isArray(keys) ? keys : [keys];
    const changes: StorageChanges = {};
    for (const k of list) {
      if (!Object.prototype.hasOwnProperty.call(this.records, k)) continue;
      const oldValue = cloneJson(this.records[k]);
      delete this.records[k];
      changes[k] = { oldValue };
    }
    if (Object.keys(changes).length) {
      await this.persistData();
      this.emitStorageChanges(changes);
    }
  }

  async toggleGlobalEnabled(): Promise<void> {
    const msg = getMessages();
    const next = this.records[ENABLED_KEY] === false;
    await this.storageSet({ [ENABLED_KEY]: next });
    new Notice(next ? msg.noticeResumed : msg.noticePaused);
  }

  async openHtmlInPageTint(file: TFile): Promise<void> {
    const leaf = this.app.workspace.getLeaf(false);
    await leaf.setViewState({
      type: VIEW_TYPE_PAGETINT_HTML,
      active: true,
      state: { file: file.path },
    });
  }

  async openVaultHtmlPath(vaultPath: string): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(vaultPath);
    if (file instanceof TFile) {
      await this.openHtmlInPageTint(file);
    } else {
      new Notice(getMessages().noticeFileNotFound(vaultPath));
    }
  }

  async saveExportedMarkdown(filename: string, markdown: string, iframeWin: Window): Promise<string> {
    const msg = getMessages();
    const sourcePath = iframeWin?.frameElement?.getAttribute?.('data-pagetint-file-path') || '';
    const defaultDir = sourcePath.includes('/') ? sourcePath.slice(0, sourcePath.lastIndexOf('/')) : '';
    const targetDir = this.settings.exportFolder || defaultDir;
    const baseName = filename.replace(/\.md$/i, '') + msg.exportSuffix;
    let targetPath = normalizePath((targetDir ? targetDir + '/' : '') + baseName + '.md');
    let idx = 2;
    while (this.app.vault.getAbstractFileByPath(targetPath)) {
      targetPath = normalizePath((targetDir ? targetDir + '/' : '') + `${baseName}-${idx}.md`);
      idx++;
    }
    const created = await this.app.vault.create(targetPath, markdown);
    new Notice(msg.noticeExportedMd(created.path));
    return created.path;
  }

  computeStats(): VaultAnnotationStats {
    const pageMap = new Map<string, PageSummary>();
    let marks = 0;
    let comments = 0;
    for (const [key, rec] of Object.entries(this.records)) {
      if (!key.startsWith(NOTE_PREFIX) || !isValidNoteRecord(rec)) continue;
      marks++;
      const hasComment = Boolean(rec.note.trim());
      if (hasComment) comments++;
      const url = rec.url;
      let page = pageMap.get(url);
      if (!page) {
        page = {
          url,
          vaultPath: decodeVaultPathFromUrl(url),
          title: rec.title || decodeVaultPathFromUrl(url) || url,
          marks: 0,
          comments: 0,
          updatedAt: rec.updatedAt || '',
          keys: [],
        };
        pageMap.set(url, page);
      }
      page.marks++;
      if (hasComment) page.comments++;
      page.keys.push(key);
      if ((rec.updatedAt || '') > page.updatedAt) {
        page.updatedAt = rec.updatedAt || '';
        if (rec.title) page.title = rec.title;
      }
    }
    const pages = [...pageMap.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { marks, comments, pages };
  }

  downloadBackupJson(): void {
    const stats = this.computeStats();
    const today = new Date().toISOString().slice(0, 10);
    const payload = {
      format: 'pagetint-vault-backup',
      version: 1,
      sourceId: 'obsidian-pagetint-plugin',
      exportedAt: new Date().toISOString(),
      summary: { pages: stats.pages.length, marks: stats.marks, keys: Object.keys(this.records).length },
      records: cloneJson(this.records),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `obsidian-pagetint-backup-${today}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    new Notice(getMessages().noticeExportedBackup(stats.marks, stats.pages.length));
  }

  async importBackupJsonText(text: string): Promise<{ added: number; skipped: number }> {
    const parsed = JSON.parse(text) as { records?: unknown } | null;
    if (!parsed || typeof parsed !== 'object' || !parsed.records || typeof parsed.records !== 'object' || Array.isArray(parsed.records)) {
      throw new Error(getMessages().invalidBackupJson);
    }
    const toWrite: Record<string, unknown> = {};
    let added = 0;
    let skipped = 0;
    for (const [key, val] of Object.entries(parsed.records as Record<string, unknown>)) {
      if (key === '__proto__' || key === 'prototype' || key === 'constructor') continue;
      if (key.startsWith(NOTE_PREFIX)) {
        if (!isValidNoteRecord(val) || key !== NOTE_PREFIX + val.id) {
          skipped++;
          continue;
        }
        const cur = this.records[key] as PageTintNote | undefined;
        if (!cur || (val.updatedAt || '') > (cur.updatedAt || '')) {
          toWrite[key] = val;
          added++;
        } else {
          skipped++;
        }
      } else if (!Object.prototype.hasOwnProperty.call(this.records, key)) {
        toWrite[key] = val;
      }
    }
    if (Object.keys(toWrite).length) await this.storageSet(toWrite);
    return { added, skipped };
  }

  async exportAllAnnotationsSummary(): Promise<void> {
    const msg = getMessages();
    const stats = this.computeStats();
    if (!stats.pages.length) {
      new Notice(msg.noticeNoSummaryData);
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    const lines: string[] = [
      '---',
      `title: ${JSON.stringify(msg.summaryTitle(today))}`,
      `exported_at: ${JSON.stringify(new Date().toISOString())}`,
      'tags:',
      '  - PageTint',
      '---',
      '',
      `# ${msg.summaryHeading(stats.pages.length, stats.marks, stats.comments)}`,
      '',
    ];
    for (const page of stats.pages) {
      lines.push(`## ${page.title}`);
      if (page.vaultPath) lines.push(`- ${msg.summarySourceLabel}: [[${page.vaultPath}]]`);
      lines.push('');
      const items = page.keys
        .map(k => this.records[k])
        .filter((r): r is PageTintNote => isValidNoteRecord(r))
        .sort((a, b) => (a.anchor.start ?? 0) - (b.anchor.start ?? 0));
      for (const item of items) {
        const quote = item.anchor.exact.trim().replace(/\n+/g, ' ');
        lines.push(`> ${quote}`);
        if (item.note.trim()) {
          lines.push('', item.note.trim());
        }
        lines.push('');
      }
    }
    const folder = this.settings.exportFolder;
    let outPath = normalizePath((folder ? folder + '/' : '') + `PageTint-Summary-${today}.md`);
    let idx = 2;
    while (this.app.vault.getAbstractFileByPath(outPath)) {
      outPath = normalizePath((folder ? folder + '/' : '') + `PageTint-Summary-${today}-${idx}.md`);
      idx++;
    }
    const file = await this.app.vault.create(outPath, lines.join('\n'));
    new Notice(msg.noticeSummaryCreated(file.path));
    await this.app.workspace.getLeaf(false).openFile(file);
  }
}
