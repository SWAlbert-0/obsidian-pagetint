# PageTint - HTML Viewer and Highlighter

Read, highlight, and annotate local `.html` / `.htm` files with colors, styles, and Markdown/TeX comments directly inside Obsidian — 100% offline, with annotations saved directly into your vault.

> 中文简介：在 Obsidian 内直接阅读并划词高亮、改色、加粗、下划线本地 HTML 笔记，支持撰写带 Markdown 代码块与 KaTeX 公式的批注，数据直接落盘持久化在库内，支持导出带批注的 Markdown 与跨端 JSON 备份。

[Release notes for 0.1.2](docs/releases/0.1.2.md)

## Features

- **Native local HTML viewer & annotator**: Open any `.html` or `.htm` file in your vault and select text to highlight, bold, underline, recolor, undo, or restore styles.
- **Markdown + TeX comments**: Write rich annotations with code blocks (syntax-highlighted) and inline (`$...$`) / block (`$$...$$`) KaTeX math rendered offline as MathML.
- **Vault-persistent storage**: Annotations are stored cleanly inside Obsidian's plugin data (`data.json`), keeping them portable across devices via Obsidian Sync or Git.
- **Export to Markdown**: Export an individual annotated HTML page (preserving highlights and comments) or generate a vault-wide Markdown summary linking back to each HTML file.
- **Portable JSON backup & import**: Compatible with the [PageTint Chrome Extension](https://github.com/SWAlbert-0/PageTint) backup format so annotations can move between browsers and Obsidian.
- **Obsidian link integration**: Relative `.html` links open natively inside Obsidian tabs, `obsidian://` links open target vault notes, and external `http(s)://` links open in your system browser.
- **100% offline & privacy-first**: Zero network calls, zero telemetry, zero external CDN dependencies.

## Keyboard Shortcuts (inside HTML view)

| Action | Default Shortcut |
|---|---|
| Highlight selection | `Ctrl+Q` |
| Bold selection | `Ctrl+B` |
| Apply text color | `Alt+C` |
| Undo last change | `Ctrl+Z` |
| Save comment | `Ctrl+Enter` |
| Dismiss toolbar / dialog | `Esc` |

## Installation

### From Obsidian Community Plugins (once approved)
1. Open **Settings → Community plugins → Browse**.
2. Search for **PageTint**.
3. Click **Install**, then **Enable**.

### Manual Installation
1. Download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub Release.
2. Place them in `<YourVault>/.obsidian/plugins/pagetint/`.
3. Reload Obsidian and enable **PageTint** under **Settings → Community plugins**.

> **Note for Surfing or other HTML preview plugin users**: If another plugin already registers the `.html` extension, you can either right-click any `.html` file and choose **Open in PageTint**, or disable HTML preview in the other plugin's settings so double-clicking `.html` files opens directly in PageTint.

## Development

```bash
npm install
npm run build   # Bundle runtime + typecheck + build main.js
npm test        # Run automated DOM & bridge integration tests
```

## License

MIT — see [LICENSE](LICENSE) and [THIRD-PARTY-LICENSES.md](THIRD-PARTY-LICENSES.md).
