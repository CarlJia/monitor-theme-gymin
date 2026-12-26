import { useEffect, useRef, useState } from "react"

import { api } from "@/lib/api"
import {
  parseThemeBlocks,
  parseThemeCardBlocks,
  type ThemeBadgeBlock,
  type ThemeCardBlocks,
  type ThemeFact,
} from "@/lib/theme"

/**
 * 宿主声明的协议版本。版本对不上就当作没有片段：形状可能已经变了，按旧形状
 * 解析出来的多半是错的东西，比空着更糟。
 */
const PROTOCOL = 1

/**
 * 片段的低频刷新间隔（毫秒）。插件给的文案会随时间变（剩余时间、剩余额度之类），
 * 一次失败也不该让这一页从此空着——5 分钟一次，够新鲜又不至于变成轮询。
 */
const REFRESH_MS = 5 * 60 * 1000

/**
 * 取某个挂载点的片段。接口失败、协议不认识都当作「没有片段」——挂载点是可选
 * 内容，取不到时页面照常显示，不该让整个页面白掉。
 */
async function fetchSlot(slot: string, node?: number): Promise<unknown> {
  const query = node === undefined ? `slot=${slot}` : `slot=${slot}&node=${node}`
  const res = await api<unknown>(`/theme/blocks?${query}`)
  const protocol = (res as { protocol?: unknown } | null)?.protocol
  if (protocol !== PROTOCOL) {
    throw new Error(`主题协议版本 ${String(protocol)} 不受支持`)
  }
  return res
}

/**
 * 节点详情页的事实片段。插件给的每一条都渲染成一行「标签 + 文本」，主题不
 * 解释内容——具体口径都是插件自己的事。
 */
export function useThemeFacts(nodeId: number | null): ThemeFact[] {
  // 事实与它属于的节点 id 一起存：换节点时上一份事实立刻失效，不必等新请求回来
  // （setState 放进 effect 的开头会让 react 规则报警：那是渲染期该算出来的东西）。
  const [state, setState] = useState<{ nodeId: number | null; facts: ThemeFact[] }>({
    nodeId: null,
    facts: [],
  })
  // 请求序号：迟到的旧响应不得覆盖新响应（刷新与节点切换都会并发）。
  const seq = useRef(0)
  useEffect(() => {
    if (nodeId === null) return
    let active = true
    const mine = ++seq.current
    const load = () => {
      fetchSlot("node.detail", nodeId)
        .then((res) => {
          if (!active || mine !== seq.current) return
          const blocks = parseThemeBlocks((res as { blocks?: unknown } | null)?.blocks)
          setState({ nodeId, facts: blocks.flatMap((b) => (b.type === "facts" ? b.items : [])) })
        })
        .catch(() => {
          if (!active || mine !== seq.current) return
          // 刷新失败时保留这个节点上一次的事实：片段是可选内容，不该把已经
          // 显示的内容抹掉。换节点时 state.nodeId 还是旧节点，本来就不显示。
          setState((s) => (s.nodeId === nodeId ? s : { nodeId, facts: [] }))
        })
    }
    load()
    const timer = setInterval(load, REFRESH_MS)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [nodeId])
  return state.nodeId === nodeId ? state.facts : []
}

/**
 * 卡片角标片段。整批取一次（接口一次返回所有节点的角标），节点集合变了才
 * 重取——角标不是实时数据,hub 侧另有短缓存。
 */
export function useThemeBadges(nodeIds: number[]): ThemeCardBlocks {
  // 键是节点 id 集合，与顺序无关：重排不该触发一次重取。
  const key = [...nodeIds].sort((a, b) => a - b).join(",")
  const [badges, setBadges] = useState<ThemeCardBlocks>({})
  const seq = useRef(0)
  useEffect(() => {
    let active = true
    const mine = ++seq.current
    const load = () => {
      fetchSlot("node.card")
        .then((res) => {
          if (!active || mine !== seq.current) return
          setBadges(parseThemeCardBlocks(res))
        })
        .catch(() => {
          // 取不到就保留上一次：一次失败不该把已经显示的角标全抹掉，也不该
          // 让整页从此没有角标。
        })
    }
    load()
    const timer = setInterval(load, REFRESH_MS)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [key])
  return badges
}

/** 语气档位 → 卡片角标的文字色。与卡片其余文字同一套色板。 */
export function badgeClass(tone: string): string {
  if (tone === "danger") return "text-destructive"
  if (tone === "warn") return "text-warn"
  return "text-muted-foreground"
}

export type { ThemeBadgeBlock, ThemeFact }
