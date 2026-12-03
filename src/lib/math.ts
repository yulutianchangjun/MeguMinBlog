/**
 * LaTeX 公式按需渲染。
 *
 * markdown-it 只输出占位节点（`<span class="mt-math" data-tex="...">`），
 * 页面里真的有公式时才动态加载 katex（约 270KB），无公式的页面零成本。
 * 与 mermaid 同样走「渲染后扫描容器」的模式，能兼容路由切换与 v-html 替换。
 */

import 'katex/dist/katex.min.css'

type KatexApi = typeof import('katex')['default']

let loading: Promise<KatexApi> | null = null

async function loadKatex(): Promise<KatexApi> {
  loading ??= import('katex')
    .then((mod) => mod.default)
    .catch((error) => {
      loading = null
      throw error
    })
  return loading
}

function decode(value: string | undefined): string {
  if (!value) return ''
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/**
 * 把容器里的公式占位替换成 katex 渲染结果。
 * 失败时保留原始 LaTeX 文本，不影响整段阅读。
 */
export async function renderMathBlocks(root: HTMLElement | null | undefined): Promise<void> {
  if (!root) return
  const nodes = Array.from(root.querySelectorAll<HTMLElement>('.mt-math:not([data-done])'))
  if (nodes.length === 0) return

  let katex: KatexApi
  try {
    katex = await loadKatex()
  } catch {
    // 加载失败不标记，下次（路由切换 / DOM 变化）还能重试
    return
  }

  for (const node of nodes) {
    const tex = decode(node.dataset.tex)
    const display = node.dataset.mode === 'block'
    node.dataset.done = '1'
    if (!tex.trim()) {
      node.textContent = ''
      continue
    }
    try {
      node.innerHTML = katex.renderToString(tex, {
        displayMode: display,
        throwOnError: true,
        strict: false,
        trust: false,
        output: 'html',
      })
      node.classList.add('math-done')
    } catch {
      node.classList.add('math-error')
      node.textContent = display ? `$$${tex}$$` : `$${tex}$`
      if (import.meta.env.DEV) {
        console.warn('[katex] render failed:', tex.slice(0, 40))
      }
    }
  }
}
