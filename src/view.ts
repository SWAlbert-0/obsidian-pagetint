import { App, FileView, TFile, WorkspaceLeaf } from 'obsidian';
import { PAGETINT_RUNTIME_SOURCE } from './generated-runtime';
import { getMessages } from './i18n';
import type PageTintPlugin from './main';
import {
  ENABLED_KEY,
  NOTE_PREFIX,
  VIEW_TYPE_PAGETINT_HTML,
  encodeVaultUrl,
  isValidNoteRecord,
  resolveRelativeVaultPath,
} from './utils';

function isRelativeAssetUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('#') || trimmed.startsWith('//')) return false;
  return !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
}

function escapeHtmlAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function prepareHtmlForSrcdoc(rawHtml: string, filePath: string, app: App): string {
  // Remove any external vault-pagetint.js tag so the plugin injects its own authoritative runtime cleanly.
  let html = rawHtml.replace(
    /<script\b[^>]*\bsrc\s*=\s*["'][^"']*vault-pagetint\.js(?:\?[^"']*)?["'][^>]*>\s*<\/script>/gi,
    ''
  );

  // Rewrite relative asset attributes (img/source/video/audio/link/script) to official Obsidian resource URLs.
  html = html.replace(
    /(<(?:img|source|video|audio|link|script|iframe|object|embed)\b[^>]*?\b(?:src|href|poster)\s*=\s*)(["'])([^"']+)\2/gi,
    (fullMatch, prefix: string, quote: string, rawVal: string) => {
      if (!isRelativeAssetUrl(rawVal)) return fullMatch;
      const targetPath = resolveRelativeVaultPath(filePath, rawVal);
      const targetFile = app.vault.getAbstractFileByPath(targetPath);
      if (!(targetFile instanceof TFile)) return fullMatch;
      const resolvedUrl = app.vault.adapter.getResourcePath(targetFile.path);
      return `${prefix}${quote}${escapeHtmlAttr(resolvedUrl)}${quote}`;
    }
  );

  return html;
}

export class PageTintHtmlView extends FileView {
  private readonly plugin: PageTintPlugin;
  private iframeEl: HTMLIFrameElement | null = null;
  private pathEl: HTMLSpanElement | null = null;
  private statPillEl: HTMLSpanElement | null = null;
  private toggleBtnEl: HTMLButtonElement | null = null;
  private unsubscribeStorage: (() => void) | null = null;
  private readonly blobUrls = new Set<string>();
  private loadSeq = 0;
  private pendingAnchor?: { file: TFile; hash: string };

  constructor(leaf: WorkspaceLeaf, plugin: PageTintPlugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType(): string {
    return VIEW_TYPE_PAGETINT_HTML;
  }

  getDisplayText(): string {
    return this.file ? this.file.basename : getMessages().viewTitleFallback;
  }

  getIcon(): string {
    return 'highlighter';
  }

  canAcceptExtension(extension: string): boolean {
    return extension === 'html' || extension === 'htm';
  }

  async onOpen(): Promise<void> {
    const msg = getMessages();
    this.contentEl.empty();
    this.contentEl.addClass('pagetint-view-container');

    if (this.plugin.settings.showToolbarBar) {
      const bar = this.contentEl.createDiv({ cls: 'pagetint-view-bar' });
      const meta = bar.createDiv({ cls: 'pagetint-view-meta' });
      this.pathEl = meta.createSpan({ cls: 'pagetint-view-path', text: '' });
      this.statPillEl = meta.createSpan({ cls: 'pagetint-view-pill', text: msg.pillMarks(0, 0, false) });

      const actions = bar.createDiv({ cls: 'pagetint-view-actions' });
      this.toggleBtnEl = actions.createEl('button', { text: msg.btnPause });
      this.toggleBtnEl.addEventListener('click', () => {
        void this.plugin.toggleGlobalEnabled();
      });

      const reloadBtn = actions.createEl('button', { text: msg.btnReload });
      reloadBtn.addEventListener('click', () => {
        if (this.file) void this.loadHtmlFile(this.file);
      });

      const extBtn = actions.createEl('button', { text: msg.btnOpenExternal });
      extBtn.addEventListener('click', () => {
        const appWithExt = this.app as unknown as { openWithDefaultApp?: (path: string) => void };
        if (this.file && typeof appWithExt.openWithDefaultApp === 'function') {
          appWithExt.openWithDefaultApp(this.file.path);
        }
      });
    }

    this.iframeEl = this.contentEl.createEl('iframe', { cls: 'pagetint-view-iframe' });
    this.iframeEl.addEventListener('load', () => this.handleIframeLoad());

    this.unsubscribeStorage = this.plugin.subscribeStorage(() => this.refreshHeaderStats());
    this.refreshHeaderStats();
  }

  async onLoadFile(file: TFile): Promise<void> {
    await super.onLoadFile(file);
    await this.loadHtmlFile(file);
  }

  private async loadHtmlFile(file: TFile): Promise<void> {
    if (!this.iframeEl) return;
    if (this.pendingAnchor?.file !== file) this.pendingAnchor = undefined;
    const seq = ++this.loadSeq;
    this.revokeBlobUrls();
    if (this.pathEl) this.pathEl.setText(file.path);
    this.iframeEl.setAttribute('data-pagetint-file-path', file.path);

    const rawHtml = await this.app.vault.read(file);
    if (seq !== this.loadSeq || !this.iframeEl) return;

    this.iframeEl.srcdoc = prepareHtmlForSrcdoc(rawHtml, file.path, this.app);
    this.refreshHeaderStats();
  }

  private handleIframeLoad(): void {
    if (!this.iframeEl || !this.file) return;
    let doc: Document | null = null;
    let win: Window | null = null;
    try {
      doc = this.iframeEl.contentDocument;
      win = this.iframeEl.contentWindow;
    } catch {
      return;
    }
    if (!doc || !win) return;

    if (!win.__VAULT_PAGETINT_LOADED__) {
      const blob = new Blob([PAGETINT_RUNTIME_SOURCE], { type: 'text/javascript;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      this.blobUrls.add(blobUrl);
      const script = doc.createElement('script');
      script.src = blobUrl;
      script.addEventListener('load', () => {
        URL.revokeObjectURL(blobUrl);
        this.blobUrls.delete(blobUrl);
      });
      (doc.head || doc.documentElement).appendChild(script);
    }

    const currentFile = this.file;
    const currentFilePath = currentFile.path;
    const jump = (hash: string) => {
      // Keep srcdoc loaded and notify the page's own hashchange listeners.
      let id = hash.slice(1);
      try { id = decodeURIComponent(id); } catch { /* Literal percent sign. */ }
      const anchor = id ? doc.getElementById(id) || doc.getElementsByName(id)[0] : doc.documentElement;
      for (let node: HTMLElement | null = anchor; node; node = node.parentElement) {
        if (node.localName === 'details') node.setAttribute('open', '');
      }
      win.location.hash = hash;
      anchor?.scrollIntoView({ block: 'start', behavior: doc.hidden ? 'instant' : 'auto' });
    };
    if (this.pendingAnchor?.file === currentFile) {
      const { hash } = this.pendingAnchor;
      this.pendingAnchor = undefined;
      jump(hash);
    }

    doc.addEventListener('click', event => {
      // Elements in srcdoc belong to the frame's realm, not the host window.
      if (event.defaultPrevented || !(event.target instanceof doc.defaultView!.Element)) return;
      const target = event.target.closest('a[href]');
      if (!target || target.hasAttribute('download')) return;
      const href = (target.getAttribute('href') || '').trim();
      if (!href || href.startsWith('javascript:')) return;

      if (href.startsWith('#')) {
        event.preventDefault();
        jump(href);
        return;
      }

      if (/^obsidian:\/\//i.test(href)) {
        event.preventDefault();
        try {
          const parsed = new URL(href);
          const fileParam = parsed.searchParams.get('file');
          if (fileParam) {
            void this.app.workspace.openLinkText(fileParam, currentFilePath, false);
            return;
          }
        } catch {
          // Fall back to default protocol handler.
        }
        window.open(href);
        return;
      }

      if (/^https?:\/\//i.test(href)) {
        event.preventDefault();
        window.open(href, '_blank', 'noopener,noreferrer');
        return;
      }

      if (/\.html?(?:[?#].*)?$/i.test(href)) {
        const targetPath = resolveRelativeVaultPath(currentFilePath, href);
        const abstractFile = this.app.vault.getAbstractFileByPath(targetPath);
        if (abstractFile instanceof TFile) {
          event.preventDefault();
          const hash = href.includes('#') ? href.slice(href.indexOf('#')) : '';
          if (abstractFile === currentFile) {
            jump(hash);
            return;
          }
          this.pendingAnchor = hash ? { file: abstractFile, hash } : undefined;
          void this.leaf.openFile(abstractFile);
        }
      }
    });

    this.refreshHeaderStats();
  }

  private refreshHeaderStats(): void {
    if (!this.file) return;
    const msg = getMessages();
    const pageUrl = encodeVaultUrl(this.file.path);
    const records = this.plugin.records;
    const enabled = records[ENABLED_KEY] !== false;
    let marks = 0;
    let comments = 0;
    for (const [key, val] of Object.entries(records)) {
      if (!key.startsWith(NOTE_PREFIX) || !isValidNoteRecord(val)) continue;
      if (val.url === pageUrl) {
        marks++;
        if (val.note.trim()) comments++;
      }
    }
    if (this.statPillEl) {
      this.statPillEl.setText(msg.pillMarks(marks, comments, !enabled));
    }
    if (this.toggleBtnEl) {
      this.toggleBtnEl.setText(enabled ? msg.btnPause : msg.btnResume);
    }
  }

  private revokeBlobUrls(): void {
    for (const url of this.blobUrls) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore already-revoked URLs.
      }
    }
    this.blobUrls.clear();
  }

  async onClose(): Promise<void> {
    this.loadSeq++;
    if (this.unsubscribeStorage) {
      this.unsubscribeStorage();
      this.unsubscribeStorage = null;
    }
    this.revokeBlobUrls();
    this.iframeEl = null;
  }
}
