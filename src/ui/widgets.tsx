import { useEffect, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, type LucideIcon } from 'lucide-react'
import { set, tell } from '../state'
export type Items = [string, () => unknown, string?][]
export function run(fn: () => unknown) {
  try {
    Promise.resolve(fn()).catch(tell)
  } catch (e) {
    tell(e)
  }
}
export function menu(el: HTMLElement, items: Items) {
  const r = el.getBoundingClientRect()
  popup(r.left, r.bottom + 4, items)
}
export function popup(x: number, y: number, items: Items) {
  window.dispatchEvent(new CustomEvent('menu', { detail: { x, y, items } }))
}
export function Menu() {
  const [m, show] = useState<{ x: number; y: number; items: Items }>()
  useEffect(() => {
    const open = (e: Event) => show((e as CustomEvent).detail),
      close = () => show(undefined)
    window.addEventListener('menu', open)
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('menu', open)
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', close)
    }
  }, [])
  return (
    m && (
      <div
        className="menu"
        style={{
          left: Math.min(innerWidth - 223, m.x),
          top: Math.max(
            6,
            Math.min(innerHeight - 12 - m.items.length * 30 - 10, m.y),
          ),
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {m.items.map(([label, fn, hint]) => (
          <button
            key={label}
            onClick={() => {
              show(undefined)
              run(fn)
            }}
          >
            {label}
            <small>{hint}</small>
          </button>
        ))}
      </div>
    )
  )
}
export const dialog = (dialog: string) => set({ dialog })
export function Btn({
  icon: Icon,
  title,
  on,
  click,
  children,
  cls = '',
  items,
}: {
  icon?: LucideIcon
  title: string
  on?: boolean
  click?: () => unknown
  children?: ReactNode
  cls?: string
  items?: Items
}) {
  return (
    <button
      aria-label={title}
      title={title}
      className={cls + (on ? ' on' : '')}
      onClick={(e) => {
        if (items) menu(e.currentTarget, items)
        else if (click) run(click)
      }}
    >
      {Icon && <Icon />}
      {children}
    </button>
  )
}
export function Section({
  icon: Icon,
  title,
  children,
  open = true,
  action,
}: {
  icon: LucideIcon
  title: string
  children: ReactNode
  open?: boolean
  action?: ReactNode
}) {
  const [expanded, toggle] = useState(open)
  return (
    <section>
      <div className="section">
        <button onClick={() => toggle(!expanded)}>
          {expanded ? <ChevronDown /> : <ChevronRight />}
          <Icon />
          {title}
        </button>
        {action}
      </div>
      {expanded && <div className="inside">{children}</div>}
    </section>
  )
}
export function Num({
  value,
  onChange,
  step = 0.1,
  min = -1e5,
  max = 1e5,
  label,
}: {
  value: number
  onChange: (v: number) => void
  step?: number
  min?: number
  max?: number
  label?: string
}) {
  const [draft, write] = useState<string>()
  return (
    <input
      aria-label={label}
      type="number"
      step={step}
      min={min}
      max={max}
      value={draft ?? +value.toFixed(3)}
      onFocus={(e) => e.target.select()}
      onChange={(e) => write(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          e.currentTarget.value = String(value)
          write(undefined)
        }
      }}
      onBlur={(e) => {
        if (e.target.value !== '')
          onChange(Math.min(max, Math.max(min, +e.target.value)))
        write(undefined)
      }}
    />
  )
}
export function Resize({
  vertical = false,
  change,
}: {
  vertical?: boolean
  change: (n: number) => void
}) {
  return (
    <div
      className={vertical ? 'resize v' : 'resize'}
      onPointerDown={(e) => {
        const start = vertical ? e.clientY : e.clientX
        const move = (ev: PointerEvent) =>
          change(start - (vertical ? ev.clientY : ev.clientX))
        window.addEventListener('pointermove', move)
        window.addEventListener(
          'pointerup',
          () => window.removeEventListener('pointermove', move),
          { once: true },
        )
      }}
    />
  )
}
