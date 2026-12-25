// 通用主题片段(slot)的解析：形状不对的片段只丢那一条，不影响其他片段。
// 与 src/lib 下其他用例一样，由 node 直接跑（见 package.json 的 test 脚本）。
//
// 样例刻意用中性文案：主题不认识任何插件，也不该在用例里长出某个插件的
// 业务词汇（价格、周期、到期之类）。
import assert from "node:assert/strict"

import { parseThemeBlocks, parseThemeCardBlocks } from "./theme.ts"

const facts = parseThemeBlocks([
  { type: "facts", items: [{ label: "配额", value: "80%" }] },
])
assert.deepEqual(facts, [{ type: "facts", items: [{ label: "配额", value: "80%" }] }])
assert.deepEqual(
  parseThemeBlocks([{ type: "badge", text: " 配额告警 ", tone: "warn" }]),
  [{ type: "badge", text: "配额告警", tone: "warn" }],
  "角标去首尾空白，语气按词表",
)
assert.deepEqual(
  parseThemeBlocks([{ type: "badge", text: "x", tone: "loud" }]),
  [{ type: "badge", text: "x", tone: "neutral" }],
  "未知语气回落 neutral",
)

// 形状不对的片段只丢自己
assert.deepEqual(parseThemeBlocks([{ type: "facts", items: [] }]), [], "空事实块丢掉")
assert.deepEqual(
  parseThemeBlocks([{ type: "facts", items: [{ label: "a" }] }]),
  [],
  "缺 value 的事实项丢掉",
)
assert.deepEqual(parseThemeBlocks([{ type: "facts", items: [{ label: "", value: "v" }] }]), [])
assert.deepEqual(parseThemeBlocks([{ type: "unknown" }]), [], "未知类型丢掉")
assert.deepEqual(parseThemeBlocks([null, 5, "x"]), [], "非对象丢掉")
assert.deepEqual(parseThemeBlocks("nope"), [], "非数组返回空")

// 卡片挂载点：节点的键是字符串，解析回数字 id
assert.deepEqual(
  parseThemeCardBlocks({
    nodes: {
      "7": [{ type: "badge", text: "配额告警", tone: "warn" }],
      "8": [],
      bad: [{ type: "badge", text: "x" }],
    },
  }),
  { 7: [{ type: "badge", text: "配额告警", tone: "warn" }] },
  "只有有角标的节点留下",
)
assert.deepEqual(parseThemeCardBlocks({}), {}, "没有 nodes 时是空")
assert.deepEqual(parseThemeCardBlocks(null), {}, "null 是空")

console.log("主题挂载点片段解析正确")
