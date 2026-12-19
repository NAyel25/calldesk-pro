import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, Disc3, Megaphone, Download } from 'lucide-react'
import { useStudio } from '../store/studio'
import type { Release, ReleaseType } from '../lib/types'
import { Button, IconButton, PageHeader, Panel, Segmented, Select, cx } from '../components/ui'
import { NewVisualModal, RELEASE_STATUS, RELEASE_TYPES, ReleaseModal, ReleaseRow, TYPE_COLOR, useScoped } from '../components/shared'
import { daysUntil, downloadBlob, todayISO } from '../lib/util'

const DAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Export iCalendar (.ics) pour Google Agenda, Apple Calendrier, Outlook */
function toICS(list: Release[], artistName: (id?: string) => string) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//100 VISAGE STUDIO//Release Manager//FR']
  for (const r of list) {
    const d = r.date.replace(/-/g, '')
    lines.push('BEGIN:VEVENT', `UID:${r.id}@100visage`, `DTSTAMP:${d}T000000Z`, `DTSTART;VALUE=DATE:${d}`, `SUMMARY:${artistName(r.artistId)} — ${r.title} (${RELEASE_TYPES.find((t) => t.value === r.type)?.label})`, `DESCRIPTION:${(r.notes || '').replace(/\n/g, '\\n')}`, 'END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.join('\r\n')
}

export default function Releases() {
  const { artists } = useStudio()
  const releases = useScoped(useStudio((s) => s.releases))
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const [view, setView] = useState<'month' | 'list'>('month')
  const [type, setType] = useState<ReleaseType | ''>('')
  const [edit, setEdit] = useState<Release | 'new' | null>(null)
  const [defDate, setDefDate] = useState<string | undefined>()
  const [vis, setVis] = useState<{ kind: 'cover' | 'promo'; artistId?: string; releaseId: string } | null>(null)
  const list = releases.filter((r) => !type || r.type === type)

  const cells = useMemo(() => {
    const start = new Date(cursor)
    start.setDate(1 - ((cursor.getDay() + 6) % 7))
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d })
  }, [cursor])
  const byDay = useMemo(() => {
    const m = new Map<string, Release[]>()
    for (const r of list) m.set(r.date, [...(m.get(r.date) ?? []), r])
    return m
  }, [list])
  const today = todayISO()
  const upcoming = [...list].filter((r) => daysUntil(r.date) >= 0).sort((a, b) => a.date.localeCompare(b.date))
  const past = [...list].filter((r) => daysUntil(r.date) < 0).sort((a, b) => b.date.localeCompare(a.date))
  const sel = edit && edit !== 'new' ? edit : null

  return (
    <div>
      <PageHeader eyebrow="Musique" title="Release Manager" subtitle="Calendrier des singles, EP, albums, clips, teasers et campagnes promotionnelles de tous les artistes." actions={<>
        <Button onClick={() => downloadBlob(new Blob([toICS(list, (id) => artists.find((a) => a.id === id)?.name ?? '')], { type: 'text/calendar' }), 'sorties-100-visage.ics')}><Download size={15} /> Export agenda (.ics)</Button>
        <Button variant="primary" onClick={() => { setDefDate(undefined); setEdit('new') }}><Plus size={15} /> Nouvelle sortie</Button>
      </>} />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented value={view} onChange={setView} options={[{ value: 'month', label: 'Mois' }, { value: 'list', label: 'Liste' }]} />
        <Select className="w-48" value={type} onChange={setType} options={[{ value: '', label: 'Tous les types' }, ...RELEASE_TYPES]} />
        <div className="flex flex-wrap gap-3 text-[11px] text-ink-300">{RELEASE_TYPES.map((t) => <span key={t.value} className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: TYPE_COLOR[t.value] }} />{t.label}</span>)}</div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        {view === 'month' ? (
          <Panel padded={false}>
            <div className="flex items-center justify-between border-b border-ink-700 px-4 py-3">
              <div className="font-display text-xl font-bold capitalize">{cursor.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</div>
              <div className="flex items-center gap-1">
                <IconButton title="Mois précédent" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}><ChevronLeft size={16} /></IconButton>
                <Button size="sm" variant="ghost" onClick={() => { const d = new Date(); setCursor(new Date(d.getFullYear(), d.getMonth(), 1)) }}>Aujourd’hui</Button>
                <IconButton title="Mois suivant" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}><ChevronRight size={16} /></IconButton>
              </div>
            </div>
            <div className="grid grid-cols-7 border-b border-ink-700 text-center text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-500">{DAYS.map((d) => <div key={d} className="py-2">{d}</div>)}</div>
            <div className="grid grid-cols-7">
              {cells.map((d, i) => {
                const k = iso(d)
                const items = byDay.get(k) ?? []
                const inMonth = d.getMonth() === cursor.getMonth()
                return (
                  <div key={i} onDoubleClick={() => { setDefDate(k); setEdit('new') }} className={cx('group min-h-[104px] border-b border-r border-ink-800 p-1.5', !inMonth && 'bg-ink-900/60 text-ink-500')}>
                    <div className="flex items-center justify-between">
                      <span className={cx('flex h-6 w-6 items-center justify-center rounded-full text-xs', k === today && 'bg-ink-50 font-bold text-ink-900')}>{d.getDate()}</span>
                      <button onClick={() => { setDefDate(k); setEdit('new') }} className="text-ink-500 opacity-0 hover:text-white group-hover:opacity-100" title="Ajouter"><Plus size={13} /></button>
                    </div>
                    <div className="mt-1 space-y-1">
                      {items.map((r) => (
                        <button key={r.id} onClick={() => setEdit(r)} className="block w-full truncate rounded px-1.5 py-0.5 text-left text-[10px] font-semibold" style={{ background: TYPE_COLOR[r.type] + '22', borderLeft: `2px solid ${TYPE_COLOR[r.type]}` }}>
                          {artists.find((a) => a.id === r.artistId)?.name} · {r.title}
                        </button>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </Panel>
        ) : (
          <Panel title="Toutes les sorties">
            <div className="mb-2 text-[10px] uppercase tracking-[0.2em] text-ink-500">À venir</div>
            <div className="-mx-2">{upcoming.map((r) => <ReleaseRow key={r.id} r={r} onEdit={setEdit} />)}</div>
            {past.length > 0 && <><div className="mb-2 mt-6 text-[10px] uppercase tracking-[0.2em] text-ink-500">Passées</div><div className="-mx-2 opacity-70">{past.map((r) => <ReleaseRow key={r.id} r={r} onEdit={setEdit} />)}</div></>}
          </Panel>
        )}
        <div className="space-y-6">
          <Panel title="Pipeline">
            <div className="space-y-2">
              {RELEASE_STATUS.map((s) => {
                const n = list.filter((r) => r.status === s.value).length
                return (
                  <div key={s.value}>
                    <div className="mb-1 flex justify-between text-xs"><span className="text-ink-300">{s.label}</span><span className="font-mono">{n}</span></div>
                    <div className="h-1.5 rounded-full bg-ink-700"><div className="h-full rounded-full bg-ink-50" style={{ width: `${list.length ? (n / list.length) * 100 : 0}%` }} /></div>
                  </div>
                )
              })}
            </div>
          </Panel>
          <Panel title="Prochainement">
            <div className="-mx-2">{upcoming.slice(0, 6).map((r) => (
              <div key={r.id}>
                <ReleaseRow r={r} onEdit={setEdit} />
                <div className="mb-2 flex gap-1 pl-16">
                  <button className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-ink-300 hover:bg-ink-800 hover:text-white" onClick={() => setVis({ kind: 'cover', artistId: r.artistId, releaseId: r.id })}><Disc3 size={11} /> Pochette</button>
                  <button className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-ink-300 hover:bg-ink-800 hover:text-white" onClick={() => setVis({ kind: 'promo', artistId: r.artistId, releaseId: r.id })}><Megaphone size={11} /> Visuel promo</button>
                </div>
              </div>
            ))}</div>
          </Panel>
        </div>
      </div>
      {edit && <ReleaseModal key={sel?.id ?? 'new' + defDate} release={edit} defaults={defDate ? { date: defDate } : undefined} onClose={() => setEdit(null)} />}
      {vis && <NewVisualModal open kind={vis.kind} defaults={vis} onClose={() => setVis(null)} />}
    </div>
  )
}
