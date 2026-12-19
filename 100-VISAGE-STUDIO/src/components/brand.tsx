import type { Artist } from '../lib/types'
import { fontFamily } from '../lib/fonts'
import { cx } from './ui'

/** Logo 100 VISAGE : un visage-cagoule à fente, monogramme "100" */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <path d="M32 4C18.5 4 10 14 10 28.5 10 45 20 60 32 60s22-15 22-31.5C54 14 45.5 4 32 4z" fill="currentColor" />
      <path d="M13.5 25.5h37v10h-37z" fill="#0b0b0b" />
      <rect x="17" y="28" width="12" height="5" rx="2.5" fill="currentColor" />
      <rect x="35" y="28" width="12" height="5" rx="2.5" fill="currentColor" />
      <path d="M24 47.5h16" stroke="#0b0b0b" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M32 4v8" stroke="#0b0b0b" strokeWidth="1.6" strokeDasharray="2 2" />
    </svg>
  )
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <LogoMark size={34} className="text-ink-50" />
      {!compact && (
        <div className="leading-none">
          <div className="font-condensed text-[22px] tracking-[0.06em]">100 VISAGE</div>
          <div className="mt-1 text-[9px] font-semibold uppercase tracking-[0.5em] text-ink-400">Studio</div>
        </div>
      )}
    </div>
  )
}

/** Marque d'un artiste : son logo importé ou son nom dans sa police d'identité */
export function ArtistMark({ artist, size = 40, className }: { artist?: Artist; size?: number; className?: string }) {
  if (!artist) return <div className={cx('flex items-center justify-center rounded-lg bg-ink-700 text-ink-300', className)} style={{ width: size, height: size, fontSize: size * 0.32 }}>—</div>
  const [c1, c2] = artist.colors
  return (
    <div className={cx('flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-ink-600', className)} style={{ width: size, height: size, background: c1 ?? '#0b0b0b' }}>
      {artist.logo ? (
        <img src={artist.logo} alt={artist.name} className="h-full w-full object-contain p-[12%]" />
      ) : (
        <span style={{ fontFamily: fontFamily(artist.font), color: c2 ?? '#fff', fontSize: size * (artist.name.length > 5 ? 0.22 : 0.3), lineHeight: 1 }} className="px-1 text-center">
          {artist.name}
        </span>
      )}
    </div>
  )
}

/** Silhouettes du catalogue */
export function GarmentIcon({ id, className }: { id: string; className?: string }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }
  const paths: Record<string, React.ReactNode> = {
    hoodie: <><path {...p} d="M22 14c2-5 18-5 20 0l10 6 6 22-7 2-5-14v26H18V30l-5 14-7-2 6-22z" /><path {...p} d="M24 14c0 8 16 8 16 0M26 44h12v-8H26zM29 20v8M35 20v8" /></>,
    tshirt: <><path {...p} d="M24 12c2 4 14 4 16 0l14 6 4 12-9 3-1-5v30H16V28l-1 5-9-3 4-12z" /><path {...p} d="M24 12c2 6 14 6 16 0" /></>,
    jersey: <><path {...p} d="M24 12l8 12 8-12 13 5 3 13-8 2v28H16V32l-8-2 3-13z" /><path {...p} d="M28 40h8M32 36v10" /></>,
    jacket: <><path {...p} d="M25 10h14l2 4 12 6 5 22-7 2-4-14v28H17V30l-4 14-7-2 5-22 12-6z" /><path {...p} d="M32 14v46M17 32h30" /></>,
    jogging: <><path {...p} d="M20 8h24l3 52h-10l-5-36-5 36H17z" /><path {...p} d="M20 13h24M29 13l-2 6M35 13l2 6" /></>,
    shorts: <><path {...p} d="M18 14h28l4 30H35l-3-14-3 14H14z" /><path {...p} d="M18 19h28" /></>,
    balaclava: <><path {...p} d="M32 6c-11 0-17 9-17 21 0 9 2 14 4 17l-6 10h38l-6-10c2-3 4-8 4-17C49 15 43 6 32 6z" /><path {...p} d="M20 27h24v7H20z" /></>,
    beanie: <><path {...p} d="M12 40c0-18 8-28 20-28s20 10 20 28" /><path {...p} d="M10 40h44v10H10zM32 6v6" /><circle {...p} cx="32" cy="6" r="3" /></>,
    bucket: <><path {...p} d="M20 36l3-18c1-5 17-5 18 0l3 18" /><path {...p} d="M8 44c6-8 42-8 48 0-6 4-42 4-48 0z" /></>,
    gaiter: <><path {...p} d="M18 10h28v44H18z" /><path {...p} d="M18 22c8 4 20 4 28 0M18 42c8 4 20 4 28 0" /></>,
    set: <><path {...p} d="M22 6c2-3 18-3 20 0l8 4 4 14-5 1-4-8v14H19V17l-4 8-5-1 4-14z" /><path {...p} d="M21 34h22l2 26h-8l-5-18-5 18h-8z" /></>,
  }
  return (
    <svg viewBox="0 0 64 64" className={className}>
      {paths[id] ?? paths.tshirt}
    </svg>
  )
}
