import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { PALETTE } from '../lib/textiles'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

type BtnVariant = 'primary' | 'ghost' | 'outline' | 'danger' | 'subtle'
export function Button({ variant = 'outline', size = 'md', className, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <button
      {...p}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium tracking-tight transition-all duration-150 select-none disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap',
        size === 'sm' && 'h-8 px-3 text-xs',
        size === 'md' && 'h-9 px-3.5 text-sm',
        size === 'lg' && 'h-11 px-5 text-sm',
        variant === 'primary' && 'bg-ink-50 text-ink-900 hover:bg-white shadow-[0_0_0_1px_rgba(255,255,255,.1),0_8px_24px_-8px_rgba(255,255,255,.25)]',
        variant === 'outline' && 'border border-ink-600 bg-ink-850 text-ink-100 hover:border-ink-400 hover:text-white',
        variant === 'ghost' && 'text-ink-200 hover:bg-ink-750 hover:text-white',
        variant === 'subtle' && 'bg-ink-750 text-ink-100 hover:bg-ink-700',
        variant === 'danger' && 'border border-red-900/60 bg-red-950/30 text-red-300 hover:bg-red-900/40',
        className,
      )}
    >
      {children}
    </button>
  )
}

export function IconButton({ active, className, children, title, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      {...p}
      title={title}
      aria-label={title}
      className={cx('inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors disabled:opacity-30', active ? 'bg-ink-50 text-ink-900' : 'text-ink-200 hover:bg-ink-700 hover:text-white', className)}
    >
      {children}
    </button>
  )
}

export function Panel({ title, actions, children, className, padded = true }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; padded?: boolean }) {
  return (
    <section className={cx('rounded-xl border border-ink-700 bg-ink-850/80', className)}>
      {title && (
        <header className="flex items-center justify-between gap-2 border-b border-ink-700 px-4 py-3">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-200">{title}</h3>
          <div className="flex items-center gap-1">{actions}</div>
        </header>
      )}
      <div className={padded ? 'p-4' : ''}>{children}</div>
    </section>
  )
}

export function Section({ title, children, right, defaultOpen = true }: { title: string; children: ReactNode; right?: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="border-b border-ink-700/80">
      <div className="flex w-full items-center justify-between px-4 py-3">
        <button onClick={() => setOpen(!open)} className="flex-1 text-left text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-200">{title}</button>
        <span className="flex items-center gap-2 text-ink-400">{right}<button onClick={() => setOpen(!open)} aria-label="Replier" className={cx('text-xs transition-transform', open && 'rotate-90')}>›</button></span>
      </div>
      {open && <div className="space-y-3 px-4 pb-4">{children}</div>}
    </div>
  )
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="block" role="group" aria-label={label}>
      <span className="mb-1.5 flex items-center justify-between text-xs text-ink-300">
        {label}
        {hint && <span className="font-mono text-[10px] text-ink-400">{hint}</span>}
      </span>
      {children}
    </div>
  )
}

const inputCls = 'w-full rounded-lg border border-ink-600 bg-ink-900 px-3 py-2 text-sm text-ink-50 placeholder:text-ink-400 outline-none focus:border-ink-300 transition-colors'

export function TextInput(p: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx(inputCls, p.className)} />
}
export function TextArea(p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={cx(inputCls, 'min-h-[80px] resize-y', p.className)} />
}
export function Select<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; className?: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as T)} className={cx(className && /(^|\s)w-/.test(className) ? inputCls.replace('w-full ', '') : inputCls, 'appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2710%27 height=%276%27%3E%3Cpath d=%27M0 0l5 6 5-6z%27 fill=%27%238a8a8a%27/%3E%3C/svg%3E")] bg-[position:right_12px_center] bg-no-repeat pr-8', className)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  )
}

export function Slider({ label, value, min, max, step = 0.01, onChange, format }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; format?: (v: number) => string }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="text-ink-300">{label}</span>
        <span className="font-mono text-[10px] text-ink-200">{format ? format(value) : value.toFixed(2)}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} />
    </div>
  )
}

export function ColorField({ value, onChange, label, swatches = PALETTE }: { value: string; onChange: (v: string) => void; label?: string; swatches?: string[] }) {
  return (
    <div>
      {label && <div className="mb-1.5 text-xs text-ink-300">{label}</div>}
      <div className="flex items-center gap-2">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-8 w-10 shrink-0" />
        <input value={value} onChange={(e) => /^#[0-9a-fA-F]{0,6}$/.test(e.target.value) && onChange(e.target.value)} className="h-8 w-24 rounded-md border border-ink-600 bg-ink-900 px-2 font-mono text-xs uppercase outline-none focus:border-ink-300" />
      </div>
      {swatches.length > 0 && (
        <div className="mt-2 grid grid-cols-12 gap-1">
          {swatches.map((c) => (
            <button key={c} title={c} onClick={() => onChange(c)} className={cx('aspect-square rounded-[4px] border transition-transform hover:scale-110', value.toLowerCase() === c ? 'border-white ring-1 ring-white' : 'border-ink-600')} style={{ background: c }} />
          ))}
        </div>
      )}
    </div>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button onClick={() => onChange(!checked)} className="flex w-full items-center justify-between text-xs text-ink-200">
      {label}
      <span className={cx('relative h-5 w-9 rounded-full transition-colors', checked ? 'bg-ink-50' : 'bg-ink-600')}>
        <span className={cx('absolute top-0.5 h-4 w-4 rounded-full transition-all', checked ? 'left-[18px] bg-ink-900' : 'left-0.5 bg-ink-200')} />
      </span>
    </button>
  )
}

export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; title?: string }[]; className?: string }) {
  return (
    <div className={cx('flex rounded-lg border border-ink-600 bg-ink-900 p-0.5', className)}>
      {options.map((o) => (
        <button key={o.value} title={o.title} onClick={() => onChange(o.value)} className={cx('flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors', value === o.value ? 'bg-ink-50 text-ink-900' : 'text-ink-300 hover:text-white')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Modal({ open, onClose, title, children, footer, width = 'max-w-lg' }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; width?: string }) {
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <div className={cx('w-full rounded-2xl border border-ink-600 bg-ink-850 shadow-2xl', width)} onMouseDown={(e) => e.stopPropagation()}>
        <header className="flex items-center justify-between border-b border-ink-700 px-5 py-4">
          <h2 className="font-display text-lg font-bold tracking-tight">{title}</h2>
          <IconButton title="Fermer" onClick={onClose}><X size={16} /></IconButton>
        </header>
        <div className="max-h-[70vh] overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-ink-700 px-5 py-3">{footer}</footer>}
      </div>
    </div>
  )
}

export function PageHeader({ eyebrow, title, subtitle, actions }: { eyebrow?: string; title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.28em] text-ink-400">{eyebrow}</div>}
        <h1 className="font-display text-3xl font-extrabold tracking-tight md:text-4xl">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-sm text-ink-300">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-ink-600 px-6 py-14 text-center">
      {icon && <div className="mb-4 text-ink-400">{icon}</div>}
      <div className="font-display text-lg font-bold">{title}</div>
      {text && <p className="mt-1 max-w-sm text-sm text-ink-300">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Badge({ children, tone = 'default' }: { children: ReactNode; tone?: 'default' | 'light' | 'red' | 'amber' | 'green' | 'blue' }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
      tone === 'default' && 'bg-ink-700 text-ink-200',
      tone === 'light' && 'bg-ink-50 text-ink-900',
      tone === 'red' && 'bg-red-950 text-red-300',
      tone === 'amber' && 'bg-amber-950 text-amber-300',
      tone === 'green' && 'bg-emerald-950 text-emerald-300',
      tone === 'blue' && 'bg-sky-950 text-sky-300')}>
      {children}
    </span>
  )
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-xl border border-ink-700 bg-ink-850/80 p-4">
      <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-400">{label}</div>
      <div className="mt-2 font-display text-3xl font-extrabold tracking-tight">{value}</div>
      {sub && <div className="mt-1 text-xs text-ink-300">{sub}</div>}
    </div>
  )
}

/** Bouton d'import de fichier */
export function FileButton({ accept, onFile, children, variant = 'outline', size = 'md', multiple, className }: { accept: string; onFile: (f: File) => void; children: ReactNode; variant?: BtnVariant; size?: 'sm' | 'md' | 'lg'; multiple?: boolean; className?: string }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <Button variant={variant} size={size} className={className} onClick={() => ref.current?.click()}>{children}</Button>
      <input ref={ref} type="file" accept={accept} multiple={multiple} hidden onChange={(e) => { Array.from(e.target.files ?? []).forEach(onFile); e.target.value = '' }} />
    </>
  )
}

/** Petite notification éphémère */
let toastFn: ((m: string) => void) | null = null
export const toast = (m: string) => toastFn?.(m)
export function Toaster() {
  const [msgs, setMsgs] = useState<{ id: number; m: string }[]>([])
  useEffect(() => {
    toastFn = (m) => {
      const id = Date.now() + Math.random()
      setMsgs((x) => [...x, { id, m }])
      setTimeout(() => setMsgs((x) => x.filter((y) => y.id !== id)), 2600)
    }
    return () => { toastFn = null }
  }, [])
  return (
    <div className="pointer-events-none fixed bottom-5 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2">
      {msgs.map((t) => (
        <div key={t.id} className="rounded-full border border-ink-600 bg-ink-800/95 px-4 py-2 text-sm text-ink-50 shadow-xl backdrop-blur">{t.m}</div>
      ))}
    </div>
  )
}
