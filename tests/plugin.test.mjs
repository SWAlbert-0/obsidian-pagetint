import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mainBundlePath = path.join(rootDir, 'main.js');
const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'manifest.json'), 'utf8'));

const sleep = ms => new Promise(r => setTimeout(r, ms));

test('source files contain zero innerHTML/outerHTML/eval usage', () => {
  const ownFiles = [
    'src/main.ts',
    'src/view.ts',
    'src/settings.ts',
    'src/i18n.ts',
    'src/utils.ts',
    'src/types.ts',
    'src/runtime/bridge-shim.js',
    'src/runtime/protocol-patch.js',
    'src/runtime/dock-ui.js',
    'src/runtime/content.js',
    'src/runtime/comments.js',
    'src/runtime/exporter.js',
    'src/runtime/core.js',
    'src/runtime/activation.js',
  ];
  for (const rel of ownFiles) {
    const code = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    assert.equal(/\.\s*(innerHTML|outerHTML)\s*=/.test(code), false, `Found innerHTML/outerHTML in ${rel}`);
    assert.equal(/\beval\s*\(/.test(code), false, `Found eval() in ${rel}`);
  }
});

test('manifest.json and versions.json satisfy Obsidian submission rules', () => {
  const versions = JSON.parse(fs.readFileSync(path.join(rootDir, 'versions.json'), 'utf8'));
  assert.match(manifest.id, /^[a-z0-9-]+$/);
  assert.ok(manifest.description.length <= 250);
  assert.ok(manifest.description.endsWith('.'));
  assert.equal(versions[manifest.version], manifest.minAppVersion);
});

test('Obsidian plugin bridge persists highlights, renders TeX comments, and exports Markdown', async () => {
  const createdFiles = new Map();
  const notices = [];
  class MockTFile {
    constructor(p) {
      this.path = p;
      this.basename = path.basename(p, path.extname(p));
      this.extension = path.extname(p).slice(1);
    }
  }
  class MockFileView {
    constructor(leaf) { this.leaf = leaf; this.app = leaf.app; }
    async onLoadFile(f) { this.file = f; }
  }
  class MockSettingTab {
    constructor(app, plugin) { this.app = app; this.plugin = plugin; }
  }
  class MockPlugin {
    constructor(app, m) {
      this.app = app;
      this.manifest = m;
      this._savedData = null;
      this._exts = new Map();
      this._commands = [];
    }
    async loadData() { return this._savedData; }
    async saveData(d) { this._savedData = JSON.parse(JSON.stringify(d)); }
    registerView(type, factory) { this.makeView = factory; }
    registerExtensions(exts, type) { for (const e of exts) this._exts.set(e, type); }
    registerEvent() {}
    addCommand(cmd) { this._commands.push(cmd); }
    addSettingTab() {}
  }

  const mockObsidian = {
    Plugin: MockPlugin,
    FileView: MockFileView,
    PluginSettingTab: MockSettingTab,
    TFile: MockTFile,
    Notice: class { constructor(m) { notices.push(m); } },
    Setting: class {
      setName() { return this; }
      setDesc() { return this; }
      setHeading() { return this; }
      addToggle() { return this; }
      addText() { return this; }
      addButton() { return this; }
    },
    moment: { locale: () => 'en' },
    normalizePath: p => p.replace(/\\/g, '/').replace(/\/+/g, '/'),
  };

  const origLoad = Module._load;
  Module._load = function (req, parent, isMain) {
    if (req === 'obsidian') return mockObsidian;
    return origLoad.apply(this, arguments);
  };

  const parentDom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'app://obsidian.md/' });
  globalThis.window = parentDom.window;
  globalThis.document = parentDom.window.document;

  try {
    const requireCjs = Module.createRequire(import.meta.url);
    const loaded = requireCjs(mainBundlePath);
    const PageTintPlugin = loaded.default || loaded;
    const mockApp = {
      vault: {
        getAbstractFileByPath: p => createdFiles.get(p) || null,
        create: async (p, content) => {
          const f = new MockTFile(p);
          f._content = content;
          createdFiles.set(p, f);
          return f;
        },
        adapter: { getResourcePath: p => 'app://obsidian.md/' + p },
      },
      workspace: {
        on: () => ({}),
        getActiveFile: () => null,
        getLeaf: () => ({ openFile: async () => {}, setViewState: async () => {} }),
        openLinkText: () => {},
      },
    };

    const plugin = new PageTintPlugin(mockApp, manifest);
    await plugin.onload();

    assert.ok(parentDom.window.__OBSIDIAN_PAGETINT_BRIDGE__);
    assert.equal(plugin._exts.get('html'), 'pagetint-html-view');
    assert.equal(plugin._commands.length, 3);
    assert.equal(plugin._commands.some(c => c.id.startsWith('pagetint')), false, 'Command IDs must not prefix plugin ID');

    // Realms differ even when the iframe is same-origin.
    const frame = document.createElement('iframe');
    document.body.appendChild(frame);
    const opened = [];
    const view = plugin.makeView({ app: mockApp, openFile: f => opened.push(f.path) });
    view.iframeEl = frame;
    view.file = new MockTFile('notes/index.html');
    const target = new MockTFile('notes/章节.html');
    createdFiles.set(target.path, target);
    const mount = html => {
      frame.contentWindow.__VAULT_PAGETINT_LOADED__ = true;
      frame.contentDocument.body.innerHTML = html;
      frame.contentWindow.Element.prototype.scrollIntoView = function () { this.scrolled = true; };
      view.handleIframeLoad();
      return frame.contentDocument;
    };
    const index = mount('<a href="#here"><b>jump</b></a><p id="here"></p><a href="./%E7%AB%A0%E8%8A%82.html#note03">next</a>');
    index.querySelector('b').click();
    assert.ok(index.querySelector('p').scrolled);
    index.links[1].click();
    assert.deepEqual(opened, [target.path]);
    frame.remove();
    document.body.appendChild(frame);
    view.file = target;
    const chapter = mount('<details id="note03"><summary>note</summary></details>');
    assert.ok(chapter.querySelector('details').open);
    assert.ok(chapter.querySelector('details').scrolled);
    assert.equal(frame.contentWindow.location.hash, '#note03');
    frame.remove();
    createdFiles.delete(target.path);

    // Load generated runtime into a simulated same-origin iframe
    const generatedRuntimeTs = fs.readFileSync(path.join(rootDir, 'src/generated-runtime.ts'), 'utf8');
    const runtimeCode = JSON.parse(generatedRuntimeTs.slice(generatedRuntimeTs.indexOf('=') + 1).trim().replace(/;$/, ''));

    const relHtml = 'notes/demo-guide.html';
    const iframeDom = new JSDOM('<!doctype html><html><head><title>Demo Guide</title></head><body><main><p>Gradient descent updates parameters iteratively to minimize loss.</p></main></body></html>', {
      url: 'app://obsidian.md/notes/demo-guide.html',
      runScripts: 'outside-only',
      pretendToBeVisual: true,
      beforeParse(win) {
        Object.defineProperty(win, 'parent', { value: parentDom.window, configurable: true });
        Object.defineProperty(win, 'frameElement', {
          value: { getAttribute: k => (k === 'data-pagetint-file-path' ? relHtml : null) },
          configurable: true,
        });
        win.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
        win.Element.prototype.getBoundingClientRect = () => ({ left: 20, top: 20, right: 120, bottom: 44, width: 100, height: 24 });
      },
    });
    iframeDom.window.eval(runtimeCode);
    await sleep(60);

    const api = iframeDom.window.__VAULT_PAGETINT__;
    assert.equal(api.storageMode, 'obsidian-plugin');
    assert.equal(api.pageUrl, 'https://vault.local/notes/demo-guide.html');

    const markId = iframeDom.window.PageTint.createId();
    const now = new Date().toISOString();
    const mark = {
      id: markId,
      url: api.pageUrl,
      title: 'Demo Guide',
      anchor: { exact: 'Gradient descent', prefix: '', suffix: '', start: 0 },
      color: 'yellow',
      bold: true,
      underline: false,
      note: 'Update rule: $\\theta := \\theta - \\alpha \\nabla J(\\theta)$',
      createdAt: now,
      updatedAt: now,
    };
    await api.storage.set({ ['course-note:' + markId]: mark });
    await sleep(750);

    assert.ok(plugin._savedData.records['course-note:' + markId]);
    const painted = iframeDom.window.document.querySelector(`[data-pagetint-id="${markId}"]`);
    assert.ok(painted);

    const mathContainer = iframeDom.window.document.createElement('div');
    const errs = iframeDom.window.PageTintComments.render(mathContainer, mark.note);
    assert.equal(errs.length, 0);
    assert.ok(mathContainer.querySelector('math'));

    await plugin.exportAllAnnotationsSummary();
    assert.equal(createdFiles.size, 1);
    const summary = [...createdFiles.values()][0]._content;
    assert.ok(summary.includes('[[notes/demo-guide.html]]'));
    assert.ok(summary.includes('$\\theta := \\theta - \\alpha \\nabla J(\\theta)$'));

    plugin.onunload();
    assert.equal(parentDom.window.__OBSIDIAN_PAGETINT_BRIDGE__, undefined);
    iframeDom.window.close();
  } finally {
    Module._load = origLoad;
    parentDom.window.close();
  }
});
