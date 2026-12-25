// 主题挂载点客户端的接线契约：请求哪个 URL、失败与协议不符时是什么表现。
// 片段本身是可选内容，取不到就是没有——页面照常显示，不该报错或白屏。
//
// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { useThemeBadges, useThemeFacts } from "./theme-client"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/** api() 只用到 ok / status / text() / json()，所以桩件不必是真 Response。 */
function reply(payload: unknown, status = 200): Response {
  const body = typeof payload === "string" ? payload : JSON.stringify(payload)
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: "",
    text: async () => body,
    json: async () => payload,
  } as unknown as Response
}

let calls: string[] = []

function stubFetch(handler: (url: string) => Promise<Response>) {
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    calls.push(url)
    return handler(url)
  }) as unknown as typeof fetch
}

function mount<T>(initial: () => T) {
  const container = document.createElement("div")
  document.body.appendChild(container)
  const root = createRoot(container)
  let hook = initial
  let current: T | undefined
  function Probe() {
    current = hook()
    return null
  }
  act(() => {
    root.render(<Probe />)
  })
  return {
    get value() {
      return current as T
    },
    setHook(next: () => T) {
      hook = next
      act(() => {
        root.render(<Probe />)
      })
    },
    unmount() {
      act(() => {
        root.unmount()
      })
      container.remove()
    },
  }
}

/** 让挂起的 promise 结算，并把 React 的更新刷出去。 */
async function settle() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

afterEach(() => {
  calls = []
  vi.restoreAllMocks()
})

describe("主题挂载点客户端", () => {
  it("详情页事实走 node.detail 挂载点，URL 与宿主约定一致", async () => {
    stubFetch(async () =>
      reply({
        protocol: 1,
        blocks: [{ type: "facts", items: [{ label: "配额", value: "80%" }] }],
      }),
    )
    const m = mount(() => useThemeFacts(1))
    await settle()
    expect(calls[0]).toBe("/api/theme/blocks?slot=node.detail&node=1")
    expect(m.value).toEqual([{ label: "配额", value: "80%" }])
    m.unmount()
  })

  it("接口失败时没有事实，页面照常", async () => {
    stubFetch(async () => {
      throw new Error("boom")
    })
    const m = mount(() => useThemeFacts(1))
    await settle()
    expect(m.value).toEqual([])
    m.unmount()
  })

  it("协议版本对不上当作没有片段", async () => {
    stubFetch(async () =>
      reply({
        protocol: 2,
        blocks: [{ type: "facts", items: [{ label: "配额", value: "80%" }] }],
      }),
    )
    const m = mount(() => useThemeFacts(1))
    await settle()
    expect(m.value).toEqual([])
    m.unmount()
  })

  it("卡片角标走 node.card 挂载点，一次取回所有节点", async () => {
    stubFetch(async () =>
      reply({
        protocol: 1,
        nodes: { "1": [{ type: "badge", text: "配额告警", tone: "warn" }] },
      }),
    )
    const m = mount(() => useThemeBadges([1, 2]))
    await settle()
    expect(calls[0]).toBe("/api/theme/blocks?slot=node.card")
    expect(m.value).toEqual({ 1: [{ type: "badge", text: "配额告警", tone: "warn" }] })
    m.unmount()
  })

  it("一次失败不清空已经显示的角标", async () => {
    stubFetch(async () =>
      reply({ protocol: 1, nodes: { "1": [{ type: "badge", text: "配额告警", tone: "warn" }] } }),
    )
    const m = mount(() => useThemeBadges([1]))
    await settle()
    expect(m.value).toEqual({ 1: [{ type: "badge", text: "配额告警", tone: "warn" }] })
    // 下一轮取数失败：已经显示的角标要留着，而不是全清空。
    stubFetch(async () => {
      throw new Error("boom")
    })
    m.setHook(() => useThemeBadges([1, 2]))
    await settle()
    expect(m.value).toEqual({ 1: [{ type: "badge", text: "配额告警", tone: "warn" }] })
    m.unmount()
  })
})
