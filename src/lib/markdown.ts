import MarkdownIt from 'markdown-it'
import hljs from 'highlight.js/lib/common'
import 'highlight.js/styles/atom-one-dark.css'

export interface TocItem {
  id: string
  text: string
  level: number
}

export function slugify(text: string): string {
  const base = text
    .trim()
    .toLowerCase()
    .replace(/[\s]+/g, '-')
    .replace(/[^\p{L}\p{N}-]+/gu, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return base || 'section'
}

function plainText(inline: string): string {
  return inline
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`~]/g, '')
    .trim()
}

export const md: MarkdownIt = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: true,
  breaks: false,
  highlight(code: string, lang: string): string {
    if (lang && hljs.getLanguage(lang)) {
      try {
        return `<pre class="hljs"><code class="language-${lang}">${hljs.highlight(code, { language: lang, ignoreIllegals: true }).value}</code></pre>`
      } catch {
        /* fall through */
      }
    }
    return `<pre class="hljs"><code>${md.utils.escapeHtml(code)}</code></pre>`
  },
})

md.core.ruler.push('heading_anchors', (state) => {
  const env = state.env as { toc?: TocItem[] }
  const toc: TocItem[] = []
  const used = new Map<string, number>()

  for (let i = 0; i < state.tokens.length; i += 1) {
    const token = state.tokens[i]
    if (token.type !== 'heading_open') continue
    const level = Number(token.tag.slice(1))
    const inline = state.tokens[i + 1]
    const raw = inline && inline.type === 'inline' ? inline.content : ''
    const text = plainText(raw)
    if (!text) continue

    let id = slugify(text)
    const count = used.get(id) ?? 0
    used.set(id, count + 1)
    if (count > 0) id = `${id}-${count + 1}`

    token.attrSet('id', id)
    if (level === 2 || level === 3) toc.push({ id, text, level })
  }
  env.toc = toc
})

// ---------- LaTeX 公式 ----------
// 只输出占位节点，真正的排版交给 lib/math.ts 在挂载后按需加载 katex 完成。
function isEscaped(src: string, pos: number): boolean {
  let count = 0
  for (let i = pos - 1; i >= 0 && src[i] === '\\'; i -= 1) count += 1
  return count % 2 === 1
}

function mathPlaceholder(tex: string, mode: 'inline' | 'block'): string {
  const encoded = encodeURIComponent(tex)
  if (mode === 'block') {
    return `<div class="mt-math mt-math-block" data-mode="block" data-tex="${encoded}"></div>`
  }
  return `<span class="mt-math" data-mode="inline" data-tex="${encoded}"></span>`
}

// 必须排在 backticks 之后：否则行内代码里的 `$` 会先被当成公式起始而被吞掉
md.inline.ruler.after('backticks', 'math_inline', (state, silent) => {
  const src = state.src
  const start = state.pos
  if (src[start] !== '$') return false
  // $$ 交给块级规则
  if (src[start + 1] === '$') return false
  if (isEscaped(src, start)) return false
  // 起始符后紧跟空白时不当公式，避免 "$5 和 $10" 被误判
  if (start + 1 >= state.posMax || /\s/.test(src[start + 1])) return false

  let cursor = start + 1
  let end = -1
  while (cursor < state.posMax) {
    const next = src.indexOf('$', cursor)
    if (next < 0) break
    if (isEscaped(src, next)) {
      cursor = next + 1
      continue
    }
    const candidate = src.slice(start + 1, next)
    // 逐个排除「看起来不像公式」的候选，继续往后找结束符。
    // 这样 "$5 和 $10 的说明" 这类金额文本不会被整段吞掉。
    const invalid =
      candidate.length === 0 ||
      candidate.length > 400 ||
      candidate.includes('`') ||
      candidate.includes('\n') ||
      /^\s/.test(candidate) ||
      /\s$/.test(candidate) ||
      /\d/.test(src[next + 1] ?? '')
    if (invalid) {
      cursor = next + 1
      continue
    }
    end = next
    break
  }
  if (end < 0) return false
  const inner = src.slice(start + 1, end)

  if (!silent) {
    const token = state.push('math_inline', 'math', 0)
    token.content = inner
    token.markup = '$'
  }
  state.pos = end + 1
  return true
})

md.renderer.rules.math_inline = (tokens, idx) => mathPlaceholder(tokens[idx].content, 'inline')

md.block.ruler.after('blockquote', 'math_block', (state, startLine, endLine, silent) => {
  let pos = state.bMarks[startLine] + state.tShift[startLine]
  let max = state.eMarks[startLine]
  if (pos + 2 > max) return false
  if (state.src.slice(pos, pos + 2) !== '$$') return false

  pos += 2
  let firstLine = state.src.slice(pos, max)
  if (silent) return true

  let found = firstLine.trim().endsWith('$$')
  let content = firstLine
  if (found) {
    content = firstLine.trim().slice(0, -2)
  }

  let next = startLine
  let lastLine = ''
  while (!found) {
    next += 1
    if (next >= endLine) break
    pos = state.bMarks[next] + state.tShift[next]
    max = state.eMarks[next]
    if (pos < max && state.tShift[next] < state.blkIndent) break
    const line = state.src.slice(pos, max)
    if (line.trim().endsWith('$$')) {
      lastLine = line.trim().slice(0, -2)
      found = true
    } else {
      content += `\n${line}`
    }
  }
  if (!found) return false

  state.line = next + 1
  const token = state.push('math_block', 'math', 0)
  token.block = true
  token.content = `${content}\n${lastLine}`.trim()
  token.markup = '$$'
  token.map = [startLine, state.line]
  return true
}, { alt: ['paragraph', 'reference', 'blockquote', 'list'] })

md.renderer.rules.math_block = (tokens, idx) => mathPlaceholder(tokens[idx].content, 'block')

const defaultLinkOpen =
  md.renderer.rules.link_open ??
  ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options))

md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  const href = tokens[idx].attrGet('href') ?? ''
  if (/^https?:/i.test(href)) {
    tokens[idx].attrSet('target', '_blank')
    tokens[idx].attrSet('rel', 'noopener noreferrer')
  }
  return defaultLinkOpen(tokens, idx, options, env, self)
}

// ---------- Mermaid 图表 ----------
// 语言标记为 mermaid 的代码块不交给 highlight.js，而是输出占位节点，
// 由 lib/mermaid.ts 在挂载后按需加载 mermaid 并替换成 SVG。
const defaultFence =
  md.renderer.rules.fence ??
  ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options))

md.renderer.rules.fence = (tokens, idx, options, env, self) => {
  const token = tokens[idx]
  const lang = token.info.trim().split(/\s+/)[0]?.toLowerCase() ?? ''
  if (lang === 'mermaid') {
    const code = md.utils.escapeHtml(token.content.trim())
    return `<div class="mermaid-wrap"><pre class="mermaid">${code}</pre></div>`
  }
  return defaultFence(tokens, idx, options, env, self)
}

// ---------- 图片 ----------
// 统一加懒加载与类名，alt 文本渲染成图注；点击放大由页面组件接管。
const defaultImage =
  md.renderer.rules.image ??
  ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options))

md.renderer.rules.image = (tokens, idx, options, env, self) => {
  const token = tokens[idx]
  token.attrSet('loading', 'lazy')
  token.attrSet('decoding', 'async')
  token.attrSet('class', 'md-image')
  const alt = token.content?.trim() ?? ''
  const img = defaultImage(tokens, idx, options, env, self)
  if (!alt) {
    return `<figure class="md-figure">${img}</figure>`
  }
  return `<figure class="md-figure">${img}<figcaption>${md.utils.escapeHtml(alt)}</figcaption></figure>`
}

export function renderMarkdown(source: string): { html: string; toc: TocItem[] } {
  const env: { toc?: TocItem[] } = {}
  const html = md.render(source || '', env)
  return { html, toc: env.toc ?? [] }
}

export function readingMinutes(source: string): number {
  const cjk = (source.match(/[\u4e00-\u9fa5]/g) ?? []).length
  const words = source
    .replace(/[\u4e00-\u9fa5]/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length
  return Math.max(1, Math.round(cjk / 380 + words / 220))
}
