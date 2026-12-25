/**
 * 通用主题片段(slot)客户端。
 *
 * 主题不认识任何插件：它只按挂载点向 hub 要「通用 UI 片段」，由 hub 聚合所有
 * 声明了该挂载点的已启用插件。片段只有两种形态：
 *
 * - `facts`：一组「标签 + 文本」的事实项（详情页用）；
 * - `badge`：一段带语气档位的短文本（卡片角标用）。
 *
 * 主题不解释内容，也不为任何插件保留字段——价格、周期、剩余时间这类业务口径
 * 属于插件，主题只负责摆在哪、怎么摆。
 */

/** 事实项：标签与文本，都是纯文本。 */
export type ThemeFact = {
  label: string
  value: string
}

export type ThemeFactsBlock = {
  type: "facts"
  items: ThemeFact[]
}

/**
 * 角标的语气档位：中性、需要注意、需要处理。档位各自意味着什么由插件决定，
 * 主题只认这三档并负责着色。
 */
export type ThemeTone = "neutral" | "warn" | "danger"

export type ThemeBadgeBlock = {
  type: "badge"
  text: string
  tone: ThemeTone
}

export type ThemeBlock = ThemeFactsBlock | ThemeBadgeBlock

/** 节点 id → 该节点的角标片段。 */
export type ThemeCardBlocks = Record<number, ThemeBadgeBlock[]>

const TONES: ThemeTone[] = ["neutral", "warn", "danger"]

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return trimmed === "" ? null : trimmed
}

/**
 * 把 hub 的响应解析成片段数组。形状不对就跳过那一条，而不是整份丢弃——
 * 一个插件给错形状不该让其他插件的片段一起消失。
 */
export function parseThemeBlocks(value: unknown): ThemeBlock[] {
  if (!Array.isArray(value)) return []
  const blocks: ThemeBlock[] = []
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue
    const type = (raw as { type?: unknown }).type
    if (type === "facts") {
      const items = (raw as { items?: unknown }).items
      if (!Array.isArray(items)) continue
      const facts: ThemeFact[] = []
      for (const item of items) {
        if (!item || typeof item !== "object") continue
        const label = cleanText((item as { label?: unknown }).label)
        const value = cleanText((item as { value?: unknown }).value)
        if (label === null || value === null) continue
        facts.push({ label, value })
      }
      if (facts.length === 0) continue
      blocks.push({ type: "facts", items: facts })
    } else if (type === "badge") {
      const label = cleanText((raw as { text?: unknown }).text)
      if (label === null) continue
      const tone = (raw as { tone?: unknown }).tone
      blocks.push({
        type: "badge",
        text: label,
        tone: TONES.includes(tone as ThemeTone) ? (tone as ThemeTone) : "neutral",
      })
    }
  }
  return blocks
}

/**
 * 把 hub 的卡片挂载点响应解析成「节点 id → 角标」。节点的键是字符串，解析时
 * 变回数字——卡片按节点 id 查自己那一份。
 */
export function parseThemeCardBlocks(value: unknown): ThemeCardBlocks {
  const out: ThemeCardBlocks = {}
  const nodes = (value as { nodes?: unknown } | null)?.nodes
  if (!nodes || typeof nodes !== "object") return out
  for (const [key, raw] of Object.entries(nodes as Record<string, unknown>)) {
    const id = Number(key)
    if (!Number.isInteger(id)) continue
    const badges = parseThemeBlocks(raw).filter(
      (block): block is ThemeBadgeBlock => block.type === "badge",
    )
    if (badges.length === 0) continue
    out[id] = badges
  }
  return out
}
