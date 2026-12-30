export interface PageTintSettings {
  registerHtmlExtension: boolean;
  showToolbarBar: boolean;
  exportFolder: string;
}

export interface PageTintAnchor {
  exact: string;
  start: number;
  prefix: string;
  suffix: string;
}

export interface PageTintNote {
  id: string;
  url: string;
  title: string;
  anchor: PageTintAnchor;
  color: string;
  bold: boolean;
  underline?: boolean;
  fontColor?: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface PageTintPluginData {
  settings: PageTintSettings;
  records: Record<string, unknown>;
}

export interface StorageChange {
  oldValue?: unknown;
  newValue?: unknown;
}

export type StorageChanges = Record<string, StorageChange>;
export type StorageChangeListener = (changes: StorageChanges) => void;

export interface PageSummary {
  url: string;
  vaultPath: string | null;
  title: string;
  marks: number;
  comments: number;
  updatedAt: string;
  keys: string[];
}

export interface VaultAnnotationStats {
  marks: number;
  comments: number;
  pages: PageSummary[];
}

export interface ObsidianPageTintBridge {
  resolvePageUrl: (iframeWin: Window) => string | null;
  get: (keys: string | string[] | Record<string, unknown> | null | undefined) => Promise<Record<string, unknown>>;
  set: (items: Record<string, unknown>) => Promise<void>;
  remove: (keys: string | string[]) => Promise<void>;
  subscribe: (listener: StorageChangeListener) => () => void;
  saveMarkdown: (filename: string, markdown: string, iframeWin: Window) => Promise<string>;
}

declare global {
  interface Window {
    __OBSIDIAN_PAGETINT_BRIDGE__?: ObsidianPageTintBridge;
    __VAULT_PAGETINT_LOADED__?: boolean;
  }
}
