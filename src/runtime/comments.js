(function (root) {
  'use strict';
  function escaped(source, index) {
    let slashes = 0;
    for (let i = index - 1; i >= 0 && source[i] === '\\'; i--) slashes++;
    return slashes % 2 === 1;
  }
  function closing(source, start, delimiter, inline) {
    for (let i = start; i < source.length; i++) {
      if (inline && source[i] === '\n') return -1;
      if (source.startsWith(delimiter, i) && !escaped(source, i) && (!inline || (source[i - 1] && !/\s/.test(source[i - 1])))) return i;
    }
    return -1;
  }
  function parse(value) {
    const source = String(value || ''), tokens = [];
    let text = '';
    const flush = () => { if (text) tokens.push({ type: 'text', value: text }); text = ''; };
    for (let i = 0; i < source.length;) {
      if (source[i] === '\\' && source[i + 1] === '$') { text += '$'; i += 2; continue; }
      const token = readMath(source, i);
      if (!token) { text += source[i++]; continue; }
      flush();
      tokens.push(token);
      i += token.raw.length;
    }
    flush();
    return tokens;
  }
  function readMath(source, i) {
    let delimiter = '', endDelimiter = '', display = false, inline = false;
    if (source.startsWith('$$', i)) { delimiter = endDelimiter = '$$'; display = true; }
    else if (source.startsWith('\\[', i) && !escaped(source, i)) { delimiter = '\\['; endDelimiter = '\\]'; display = true; }
    else if (source.startsWith('\\(', i) && !escaped(source, i)) { delimiter = '\\('; endDelimiter = '\\)'; inline = true; }
    else if (source[i] === '$' && source[i + 1] !== '$' && source[i + 1] && !/\s/.test(source[i + 1])) { delimiter = endDelimiter = '$'; inline = true; }
    if (!delimiter) return null;
    const start = i + delimiter.length;
    const end = closing(source, start, endDelimiter, inline);
    const tex = end < 0 ? '' : source.slice(start, end);
    if (end < 0 || !tex.trim()) return null;
    return { type: 'math', tex, display, raw: source.slice(i, end + endDelimiter.length) };
  }
  const Markdown = root.markdownit || (typeof require === 'function' && require('./vendor/markdown-it.min.js'));
  const md = new Markdown({ html: false, breaks: true, maxNesting: 32 });
  // Let Markdown consume code spans and fences before interpreting TeX.
  md.inline.ruler.before('escape', 'pagetint_math', (state, silent) => {
    const { src, pos } = state;
    if (src[pos] !== '$' && !['\\(', '\\['].includes(src.slice(pos, pos + 2))) return false;
    const token = readMath(src, pos);
    if (!token || pos + token.raw.length > state.posMax) return false;
    if (!silent) state.push('pagetint_math', '', 0).meta = token;
    state.pos += token.raw.length;
    return true;
  });

  function appendMath(container, token, errors) {
    const doc = container.ownerDocument;
    const wrapper = doc.createElement(token.display ? 'div' : 'span');
    wrapper.className = token.display ? 'comment-math comment-math-display' : 'comment-math';
    wrapper.dataset.tex = token.tex;
    try {
      if (!root.katex) throw new Error('公式渲染器未加载');
      const html = root.katex.renderToString(token.tex, {
        displayMode: token.display, output: 'mathml', throwOnError: true,
        strict: 'warn', trust: false, maxExpand: 1000
      });
      const parsed = new doc.defaultView.DOMParser().parseFromString(html, 'text/html');
      const math = parsed.querySelector('math');
      if (!math) throw new Error('公式渲染失败');
      wrapper.append(doc.importNode(math, true));
    } catch (error) {
      wrapper.classList.add('comment-math-error'); wrapper.textContent = token.raw;
      wrapper.title = error.message; errors.push({ tex: token.tex, message: error.message });
    }
    container.append(wrapper);
  }

  function appendCode(container, token) {
    const doc = container.ownerDocument;
    const box = doc.createElement('div'), bar = doc.createElement('div');
    const pre = doc.createElement('pre'), code = doc.createElement('code');
    const lang = token.info.trim().split(/\s/)[0].toLowerCase();
    box.className = 'pt-code';
    bar.textContent = lang || 'text';
    const copy = doc.createElement('button');
    copy.textContent = '复制';
    copy.onclick = async () => {
      try {
        await doc.defaultView.navigator.clipboard.writeText(token.content);
        copy.textContent = '已复制';
      } catch { copy.textContent = '请手动复制'; }
      setTimeout(() => { copy.textContent = '复制'; }, 1800);
    };
    bar.append(copy);
    const hl = root.PageTintHighlight;
    function paint(parent, node) {
      for (const part of node.children) {
        if (typeof part === 'string') parent.append(part);
        else {
          const span = doc.createElement('span');
          span.className = 'hljs-' + part.kind;
          paint(span, part);
          parent.append(span);
        }
      }
    }
    try {
      if (lang && hl?.getLanguage(lang) && token.content.length <= 12000)
        paint(code, hl.highlight(token.content, { language: lang }).emitter.root);
    } catch { /* Unsupported grammars fall back to the original code. */ }
    if (code.textContent !== token.content) code.textContent = token.content;
    pre.append(code);
    box.append(bar, pre);
    container.append(box);
  }

  const tags = new Set('p strong em s h1 h2 h3 h4 h5 h6 ul ol li blockquote table thead tbody tr th td a'.split(' '));
  function render(container, value) {
    const doc = container.ownerDocument, errors = [];
    const fragment = doc.createDocumentFragment();
    const stack = [fragment];
    function walk(tokens) {
      for (const token of tokens) {
        const parent = stack.at(-1);
        if (token.type === 'inline') walk(token.children);
        else if (token.type === 'pagetint_math') appendMath(parent, token.meta, errors);
        else if (token.type === 'fence' || token.type === 'code_block') appendCode(parent, token);
        else if (token.type === 'code_inline') {
          const code = doc.createElement('code');
          code.textContent = token.content;
          parent.append(code);
        } else if (token.type === 'hardbreak' || token.type === 'softbreak') parent.append(doc.createElement('br'));
        else if (token.type === 'hr') parent.append(doc.createElement('hr'));
        else if (tags.has(token.tag) && token.nesting) {
          if (token.nesting < 0) { stack.pop(); continue; }
          const href = token.attrGet('href') || '';
          const safeLink = /^https?:\/\//i.test(href);
          const el = doc.createElement(token.tag === 'a' && !safeLink ? 'span' : token.tag);
          if (el.tagName === 'A') {
            el.href = href;
            el.target = '_blank';
            el.rel = 'noopener noreferrer';
          }
          if (token.tag === 'ol' && token.attrGet('start')) el.start = Number(token.attrGet('start'));
          parent.append(el);
          stack.push(el);
        } else parent.append(token.content);
      }
    }
    walk(md.parse(String(value || ''), {}));
    container.classList.add('pt-markdown');
    container.replaceChildren(fragment);
    return errors;
  }

  function toMarkdown(value, escapeText = text => text.replace(/</g, '&lt;').replace(/>/g, '&gt;')) {
    // Preserve Markdown syntax and literal code while escaping raw HTML outside it.
    const source = String(value || '');
    const lines = source.split('\n');
    const literal = new Set();
    for (const token of md.parse(source, {})) {
      if (token.type !== 'fence' && token.type !== 'code_block') continue;
      for (let i = token.map[0]; i < token.map[1]; i++) literal.add(i);
    }
    let out = '', line = 0;
    for (let i = 0; i < source.length;) {
      if (literal.has(line)) {
        out += lines[line];
        i += lines[line].length;
        if (i < source.length) { out += '\n'; i++; }
        line++;
        continue;
      }
      const code = source[i] === '\x60' && source.slice(i).match(/^(\x60+).*?\1/);
      const math = !code && readMath(source, i);
      const raw = code?.[0] || math?.raw || (source[i] === '\\' ? source.slice(i, i + 2) : '');
      const quote = source[i] === '>' && /^ {0,3}(> *)*$/.test(source.slice(source.lastIndexOf('\n', i) + 1, i));
      const part = raw || source[i];
      out += raw || (quote ? '>' : escapeText(part));
      if (part.includes('\n')) line += part.split('\n').length - 1;
      i += part.length;
    }
    return out.trimEnd();
  }
  function hoverWidth(value) {
    const source = String(value || '').trim();
    if (/^ {0,3}(\x60{3}|~~~|\|.*\|)/m.test(source)) return 580;
    let units = 0;
    for (const char of source) units += char === '\n' ? 4 : /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/.test(char) ? 1 : 0.55;
    const width = units <= 28 ? 240 : units <= 90 ? 320 : units <= 220 ? 380 : 420;
    return parse(source).some(token => token.display) ? Math.max(320, width) : width;
  }
  const api = { parse, render, toMarkdown, hoverWidth };
  root.PageTintComments = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
