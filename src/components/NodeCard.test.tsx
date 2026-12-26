import { act } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { createRoot } from "react-dom/client"
import { describe, expect, it, vi } from "vitest"

import type { Node } from "@/lib/api"
import type { ThemeBadgeBlock } from "@/lib/theme"
import { NodeCard } from "./NodeCard"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const node: Node = {
  id: 1,
  name: "测试 VPS",
  sort: 0,
  public: true,
  online: true,
  country: "",
  last_seen: 0,
  metrics: null,
  os: "Debian 12",
  kernel: "6.1.0",
  arch: "x86_64",
  virt: "kvm",
  cpu_name: "",
  cpu_cores: 2,
  mem_total: 2 * 1024 ** 3,
  swap_total: 0,
  disk_total: 40 * 1024 ** 3,
  traffic_limit: 0,
  traffic_mode: "sum",
  traffic_reset_day: 1,
  total_rx: 0,
  total_tx: 0,
  month_rx: 0,
  month_tx: 0,
  month_start: "2026-10-01",
  day_rx: 1024,
  day_tx: 2048,
}

const html = (badges?: ThemeBadgeBlock[]) =>
  renderToStaticMarkup(<NodeCard node={node} onOpen={() => {}} badges={badges} />)

describe("节点卡片的插件角标", () => {
  it("没有插件角标时右上角不显示任何角标", () => {
    const out = html()
    expect(out).not.toContain("配额告警")
    expect(out).not.toContain("配额耗尽")
  })

  it("插件给出的角标按语气着色", () => {
    const out = html([
      { type: "badge", text: "配额告警", tone: "warn" },
      { type: "badge", text: "配额耗尽", tone: "danger" },
    ])
    expect(out).toContain("配额告警")
    expect(out).toContain("配额耗尽")
    expect(out).toContain("text-warn")
    expect(out).toContain("text-destructive")
  })

  // 两个插件可能给出完全相同的短文本（都是「告警」之类）。key 只拿文本时
  // 会撞车：React 警告并可能丢掉一项，看起来就是少了一个角标。
  it("两个插件给出同样的角标文本时两条都在，且不撞 key", async () => {
    const errors: string[] = []
    const spy = vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
      errors.push(String(args[0]))
    })
    const container = document.createElement("div")
    document.body.appendChild(container)
    const root = createRoot(container)
    await act(async () => {
      root.render(
        <NodeCard
          node={node}
          onOpen={() => {}}
          badges={[
            { type: "badge", text: "配额告警", tone: "warn" },
            { type: "badge", text: "配额告警", tone: "danger" },
          ]}
        />,
      )
    })
    const text = container.textContent ?? ""
    root.unmount()
    container.remove()
    spy.mockRestore()
    expect(errors.filter((e) => e.includes("same key"))).toEqual([])
    expect(text.match(/配额告警/g)?.length).toBe(2)
  })
})
