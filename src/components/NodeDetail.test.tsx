import { act } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { createRoot } from "react-dom/client"
import { describe, expect, it, vi } from "vitest"

import type { Node } from "@/lib/api"
import { NodeDetail } from "./NodeDetail"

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

// 基本信息不依赖历史数据请求，用静态渲染验证实际组件输出。
describe("VPS 详情基本信息", () => {
  it("不展示主题内置的续费信息——续费由插件经通用挂载点提供", () => {
    const host = document.createElement("div")
    host.innerHTML = renderToStaticMarkup(<NodeDetail node={node} />)

    expect([...host.querySelectorAll("dt")].map((item) => item.textContent)).toEqual([
      "系统", "CPU", "内存 / 硬盘", "架构", "今日流量",
    ])
    expect(host.textContent).not.toMatch(/续费|免费|月付|到期|∞/)
    expect(host.textContent).toContain("测试 VPS")
    expect(host.textContent).toContain("资源")
    expect(host.textContent).toContain("网络延迟")
  })

  // 两个插件可能给出完全相同的一行事实。key 只拿 label+value 时会撞车：
  // React 警告并可能丢掉一项，看起来就是少显示一条事实。
  it("插件给出的两条一模一样的事实都显示，且不撞 key", async () => {
    const errors: string[] = []
    const spy = vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
      errors.push(String(args[0]))
    })
    const original = globalThis.fetch
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const payload = String(input).includes("/theme/blocks")
        ? {
            protocol: 1,
            blocks: [
              {
                type: "facts",
                items: [
                  { label: "配额", value: "80%" },
                  { label: "配额", value: "80%" },
                ],
              },
            ],
          }
        : // 历史数据：空窗口的合法形状（数组是数组、probes 是对象）。
          { metrics: [], ping: [], probes: {}, loss: [] }
      return {
        ok: true,
        status: 200,
        statusText: "",
        text: async () => JSON.stringify(payload),
        json: async () => payload,
      } as unknown as Response
    }) as unknown as typeof fetch

    const container = document.createElement("div")
    document.body.appendChild(container)
    const root = createRoot(container)
    await act(async () => {
      root.render(<NodeDetail node={node} />)
    })
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    const labels = [...container.querySelectorAll("dt")].map((item) => item.textContent)
    root.unmount()
    container.remove()
    globalThis.fetch = original
    spy.mockRestore()
    expect(errors.filter((e) => e.includes("same key"))).toEqual([])
    expect(labels.filter((label) => label === "配额").length).toBe(2)
  })
})
