const UNITS = ["B", "KB", "MB", "GB", "TB", "PB"]

const unitOf = (n: number) => Math.min(Math.floor(Math.log(n) / Math.log(1024)), UNITS.length - 1)

/**
 * 1024-based, as VPS dashboards and `df` report bytes, but labelled MB/GB the way
 * `df -h` and hosting plans write them: no plan is sold as "1000 GiB", and the two
 * extra letters push the memory and traffic lines past their column.
 *
 * Three significant digits by default. Two decimals throughout would end the
 * card's lines in an ellipsis on a four-column grid; a pair sharing a unit
 * recovers them through pair() below.
 */
export function bytes(n: number, digits?: number): string {
  // `< 1` rather than `< 0`: a fraction of a byte puts `unitOf` at -1 and prints
  // "512 undefined".
  if (!n || n < 1) return "0 B"
  const i = unitOf(n)
  const v = n / 1024 ** i
  return `${v.toFixed(i === 0 ? 0 : (digits ?? (v >= 100 ? 0 : v >= 10 ? 1 : 2)))} ${UNITS[i]}`
}

/**
 * A "used / total" pair. Sharing a unit means writing it once, and those four
 * characters are what allow the two decimals: 111px against the 122px a card in
 * the four-column grid provides, where separate units require 132px. A pair
 * spanning two units has nothing to save and falls back to bytes().
 */
export function pair(used: number, total: number): string {
  if (used > 0 && total > 0 && unitOf(used) === unitOf(total)) {
    const i = unitOf(total)
    const f = (n: number) => (n / 1024 ** i).toFixed(i === 0 ? 0 : 2)
    return `${f(used)} / ${f(total)} ${UNITS[i]}`
  }
  return `${bytes(used)} / ${bytes(total)}`
}

/**
 * Axis ticks. Whole units are too coarse for a narrow band -- a disk at 3.2 GB
 * would draw 3 GB, 2 GB, 2 GB, 811 MB, 0 B, repeating a label -- so ticks under
 * three digits keep one decimal. Above that the next tick is a whole unit away
 * and the label must stay within the axis.
 */
export function axisBytes(v: number): string {
  if (!v || v < 0) return "0 B"
  const unit = Math.min(Math.floor(Math.log(v) / Math.log(1024)), 5)
  return bytes(v, v / 1024 ** unit >= 100 ? 0 : 1).replace(".0 ", " ")
}

export function rate(n: number): string {
  return `${bytes(n, 1)}/s`
}

export function percent(used: number, total: number): number {
  return total > 0 ? Math.min(100, (used / total) * 100) : 0
}

export function uptime(seconds: number): string {
  if (!seconds) return "—"
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  return d > 0 ? `${d} 天 ${h} 小时` : h > 0 ? `${h} 小时 ${m} 分` : `${m} 分`
}

/**
 * No expiry and no traffic cap are both rendered as the absence of a ceiling.
 * U+221E rather than the emoji, which arrives as a coloured tile from whatever
 * font the visitor has; this inherits the text colour and size.
 */
export const FOREVER = "∞"

// Hoisted out of `clock`: recharts calls a tickFormatter for every sample when
// laying out an axis rather than once per tick drawn, and constructing an Intl
// formatter per call was the largest single cost on the detail page -- 348 ms of
// a 1531 ms click-to-chart. The zone now resolves once, which only an OS timezone
// change under an open tab would notice.
//
// Both take epoch milliseconds, which is what the charts feed their time axis:
// recharts passes `scale="time"` to a d3 time scale, and a scale given seconds
// reads 1.79e9 as three weeks past the epoch. The hub answers in seconds.
const HHMM = new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit" })

const MDHHMM = new Intl.DateTimeFormat("zh-CN", {
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
})

export function clock(ms: number): string {
  return HHMM.format(ms)
}

/**
 * Axis ticks for a window `hours` wide. Beyond a day a bare "14:00" recurs each
 * midnight and the axis no longer indicates which day it refers to.
 */
export function clockFor(hours: number): (ms: number) => string {
  return hours <= 24 ? clock : (ms: number) => MDHHMM.format(ms)
}

/**
 * Distro and CPU names as vendors write them carry mostly redundant text: a
 * codename in brackets, "GNU/Linux", "(R)", a core count already printed
 * separately. Stripping it is what makes the line fit.
 */
export function osName(name: string): string {
  return name.replace("GNU/Linux ", "").replace(/\s*\([^)]*\)\s*$/, "")
}

export function cpuName(name: string): string {
  return name
    .replace(/\((R|TM|r|tm)\)/g, "")
    .replace(/\s+(CPU|Processor)\b/g, "")
    .replace(/\s+\d+-Core\b/g, "")
    .replace(/\s+/g, " ")
    .trim()
}

// Ticks on round clock values across `[from, to]`, in epoch milliseconds.
//
// recharts selects ticks by "nice number" on the raw value, which on a timestamp
// yields 05:14 and 10:22 where a chart requires 06:00 and 12:00; it never uses a
// time scale's own ticks, whatever `scale` specifies. The axis is therefore given
// the list explicitly: the smallest step from the ladder keeping the count under
// `count`, phased on local midnight so a daily tick lands on the day even in a
// zone offset by 30 or 45 minutes.
const TICK_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 180, 360, 720, 1440, 2880, 10080].map((m) => m * 60_000)

export function timeTicks(from: number, to: number, count = 8): number[] {
  const step = TICK_STEPS.find((s) => (to - from) / s <= count) ?? TICK_STEPS[TICK_STEPS.length - 1]
  const zone = new Date(from).getTimezoneOffset() * 60_000
  const ticks: number[] = []
  for (let t = Math.ceil((from - zone) / step) * step + zone; t <= to; t += step) ticks.push(t)
  return ticks
}

/**
 * A zero-anchored axis top for a quantity with no capacity to measure against: a
 * utilisation percentage, a load average, a transfer rate.
 *
 * Derived from the gridline rather than the reverse -- the smallest round step
 * whose fourth multiple clears the data. Chosen the other way, the top is round
 * while the four gridlines beneath it are not: a ceiling of 75% draws lines at
 * 18.75 and 56.25. `base` is 1024 for a quantity written in binary units, so the
 * steps are round in the unit it is printed in.
 *
 * `floor` keeps an idle machine looking idle: tracked exactly, a host that never
 * exceeds 0.4% CPU would get an axis of 0-0.4 and render every scheduler blip as
 * a peak.
 */
export function axisTop(max: number, floor: number, base = 10, cap = Infinity): number {
  const target = Math.min(cap, Math.max(max, floor)) / 4
  const scale = base ** Math.floor(Math.log(target) / Math.log(base))
  const step = LADDER[base].map((m) => m * scale).find((n) => n >= target)
  return Math.min(cap, (step ?? target) * 4)
}

/**
 * Round multipliers, per base. A decade of base 1024 spans 1024, so a decimal
 * ladder cannot reach across one: with `scale` at 1024^k the largest step it
 * offers is 10 · 1024^k, leaving any target above that unmatched and falling
 * through to `top = max` -- no round step and no round gridlines, which is what
 * this function exists to provide. That held only for a peak within
 * [4, 40) · 1024^k, so a byte axis was more often wrong than right: 40 KB/s to
 * 4 MB/s, the ordinary range for a VPS, drew 2.9 MB with quarters at 732.4 KB.
 *
 * Powers of two for base 1024, with no half-step between them. The four ticks are
 * `step · [1, 2, 3, 4]`, so the third constrains the ladder: `3m` must land on a
 * label `axisBytes` can print, and it prints one decimal. Every power of two does
 * (3 · 512 Ki = 1.5 Mi); the half-steps 384 and 768 do not, their third gridline
 * being 1.125 Ki and 2.25 Ki, printed as "1.1" and "2.3" -- one incorrect label
 * beneath a top and two gridlines that are correct. Those two rungs would be
 * selected for peaks in (1, 1.5] and (2, 3] · 1024^k, that is 1-1.5 MB/s and
 * 2-3 MB/s, within the range named above. The cost of dropping them is a top that
 * may overshoot the data by 2x rather than 1.5x.
 */
const LADDER: Record<number, number[]> = {
  10: [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10],
  1024: [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024],
}

/**
 * The gridlines for a zero-anchored axis: the top and the three quarters beneath
 * it.
 *
 * Specified explicitly rather than left to recharts, which selects "nice" decimal
 * values whatever domain it is given -- a top of 30 MiB returns 7.6, 15.3, 22.9,
 * 30, neither quarters nor round in the unit they are printed in.
 */
export function quarters(top: number): number[] {
  return [0, 0.25, 0.5, 0.75, 1].map((f) => top * f)
}

/** 延迟图纵轴每格代表的毫秒数。常见探针（Smokeping 一类）用的也是这个步长。 */
const LATENCY_STEP = 40

/** 一屏至多几段。再密，一格窄得和刻度文字差不多。 */
const LATENCY_SPANS = 6

/**
 * 延迟图的纵轴：40ms 一格。
 *
 * recharts 在 `domain={["auto","auto"]}` 下按数据自己的跨度铺线，于是一个在
 * 180-220ms 之间摆动的节点，10ms 的抖动就跨掉四分之一画布，而同一个抖动落在
 * 40ms 一格上只是四分之一格——「一格代表多少毫秒」随节点而变，抖动也就跟着
 * 被放大或缩小。这里把上下端各自向外取到步长的整数倍，纵轴因此不随数据跨度
 * 伸缩：只在跨度超过 `LATENCY_SPANS` 格（240ms，够装下最常见的「国内探测 +
 * 一个海外探测」）时按整数倍加粗成 80、120……，刻度始终落在 40 的倍数上。
 *
 * 起点不是 0，是数据下方最近的那一格：零基线会把这几十毫秒的波动压成一条直线。
 * 数据本来就在 40ms 以内时起点恰好是 0，那是这条规则的结果而非另一条规则。
 *
 * `lo` 为负（`quality.ts` 的 `isTimeout` 用它标记超时）时按下限 0 处理，不能让它
 * 把下端拖到 0 以下。
 */
export function latencyAxis(lo: number, hi: number): { domain: [number, number]; ticks: number[] } {
  const min = Math.max(0, Number.isFinite(lo) ? lo : 0)
  const max = Math.max(min, Number.isFinite(hi) ? hi : min)
  const step = LATENCY_STEP * Math.max(1, Math.ceil((max - min) / LATENCY_STEP / LATENCY_SPANS))
  const from = Math.floor(min / step) * step
  // 常数序列（或空数据）时 `max === min`，`from` 与 `to` 会重合，轴就成了一条线。
  const to = Math.max(Math.ceil(max / step) * step, from + step)
  const ticks: number[] = []
  for (let t = from; t <= to; t += step) ticks.push(t)
  return { domain: [from, to], ticks }
}
