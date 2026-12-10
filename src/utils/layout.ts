/**
 * Pure layout helpers used by `dashboard-section.vue`.
 *
 * The section is laid out in a 12-column grid across four breakpoints (sm, md,
 * lg, xl). Each element declares a width class (1 = thin, 2 = medium, 3 =
 * wide) and the algorithm packs elements row by row at each breakpoint,
 * scaling their column span proportionally when the row is narrower than
 * the requested widths would suggest.
 *
 * The function returns a parallel structure mapping each element index to
 * its computed layout, so we don't have to mutate the `DashboardElement`
 * type (which is a discriminated union and can't be extended directly).
 */
import type { DashboardElement, DashboardRow, DashboardElementWidth, DashboardRowHeights } from '@/config'

const widths: Record<'sm' | 'md' | 'lg' | 'xl', number[]> = {
  sm: [6, 12, 12],
  md: [4, 6, 8],
  lg: [3, 4, 6],
  xl: [2, 3, 6]
}

export type Breakpoint = keyof typeof widths

export interface ElementLayout {
  sm: number
  md: number
  lg: number
  xl: number
  class: string[]
}

export interface ProcessedRow {
  height?: number
  heights?: DashboardRowHeights
  elements: DashboardElement[]
  layouts: ElementLayout[]
}

const BREAKPOINT_ORDER: Breakpoint[] = ['sm', 'md', 'lg', 'xl']

/**
 * Resolve a row height for the current breakpoint (mobile-first cascade): a
 * breakpoint without a value inherits the closest smaller breakpoint that
 * defines one, falling back on `heights.default`, then on the legacy
 * `height`, then on auto (`undefined`). `xs` (absent from the grid) uses the
 * same fallback, `xxl` behaves like `xl`.
 */
export const resolveRowHeight = (row: Pick<DashboardRow, 'height' | 'heights'>, breakpoint: string): number | undefined => {
  const heights = row.heights
  if (!heights) return row.height
  const fallback = heights.default !== undefined ? heights.default : row.height
  const bp = breakpoint === 'xxl' ? 'xl' : breakpoint
  for (let i = BREAKPOINT_ORDER.indexOf(bp as Breakpoint); i >= 0; i--) {
    const value = heights[BREAKPOINT_ORDER[i]]
    if (value !== undefined) return value
  }
  return fallback
}

// An out-of-range width (config written through the API) would stall computeRowLayout's loop.
const elementWidth = (el: DashboardElement): DashboardElementWidth => [1, 2, 3].includes(el.width as number) ? el.width as DashboardElementWidth : 2

const computeRowLayout = (row: DashboardRow): ProcessedRow => {
  const elements = row.elements || []
  const layouts: ElementLayout[] = elements.map(() => ({ sm: 12, md: 12, lg: 12, xl: 12, class: [] }))

  for (const breakpoint of Object.keys(widths) as Breakpoint[]) {
    let i = 0
    while (i < elements.length) {
      let j = i
      let cpt = 0
      while (j < elements.length && cpt + widths[breakpoint][elementWidth(elements[j]) - 1] <= 12) {
        cpt += widths[breakpoint][elementWidth(elements[j]) - 1]
        j += 1
      }
      for (let k = i; k < j; k++) {
        const el = elements[k]
        const baseWidth = widths[breakpoint][elementWidth(el) - 1]
        layouts[k][breakpoint] = Math.floor(0.3 + 12 * baseWidth / cpt)
        const isText = el.type === 'text'
        // Accumulate the classes across breakpoints: `layouts[k].class` must
        // keep the order classes of every breakpoint so the element is
        // ordered first on sm/md and shifted back on lg/xl, etc.
        if (isText && !layouts[k].class.includes('order-first')) {
          layouts[k].class.push('order-first')
        }
        if (isText && layouts[k][breakpoint] === 12) {
          layouts[k].class.push(`order-${breakpoint}-first`)
        } else {
          layouts[k].class.push(`order-${breakpoint}-${k + 1}`)
        }
      }
      i = j
    }
  }

  return { height: row.height, heights: row.heights, elements, layouts }
}

export const computeSectionBreakpoints = (rows: DashboardRow[] | undefined): ProcessedRow[] => {
  return (rows || []).map(computeRowLayout)
}

/**
 * Stable identity of an element for `v-for` keys and d-frame instance keys.
 * Based on the element's own content (dataset/application id) so a reorder in
 * draft does not recreate the components (and their iframes); the index is
 * only used as a fallback for elements without a stable identity.
 */
export const elementKey = (el: DashboardElement, index: number): string => {
  switch (el.type) {
    case 'tablePreview':
    case 'download':
    case 'form':
      return `${el.type}-${el.dataset?.id || 'root'}`
    case 'application':
      return `application-${el.application?.id || index}`
    case 'text':
      return `text-${el.content || index}`
    case 'column':
      return `column-${index}`
  }
}

/**
 * Make a list of element keys unique (two identical sibling elements share
 * the same identity): append a counter to duplicates. The first occurrence
 * keeps the bare key so its component is reused across reorders.
 */
export const dedupeKeys = (keys: string[]): string[] => {
  const seen = new Map<string, number>()
  return keys.map(key => {
    const count = seen.get(key) ?? 0
    seen.set(key, count + 1)
    return count === 0 ? key : `${key}#${count}`
  })
}
