import type { Artist, Collection, Project } from './types'
import { getGarment } from '../three/garments'
import { textile, PATTERNS, STITCHES } from './textiles'
import { getBody } from '../three/body'
import { loadImage } from './util'
import { ensureFont } from './fonts'

export interface ViewShot { label: string; url: string }

/** Planche mockup professionnelle (4K) : grande vue + vignettes + cartouche */
export async function buildMockupSheet(project: Project, shots: ViewShot[], artist?: Artist, light = false): Promise<string> {
  await Promise.all([ensureFont('Anton'), ensureFont('Inter', 400), ensureFont('Inter', 600)])
  const W = 3840, H = 2160
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')!
  const bg = light ? '#ecebe8' : '#0b0b0b'
  const fg = light ? '#0b0b0b' : '#f2f2f0'
  const mute = light ? '#6b6b6b' : '#7a7a7a'
  const g = ctx.createRadialGradient(W * 0.36, H * 0.5, 100, W * 0.36, H * 0.5, W * 0.6)
  g.addColorStop(0, light ? '#fafafa' : '#1d1d1d')
  g.addColorStop(1, bg)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  const imgs = await Promise.all(shots.map((s) => loadImage(s.url)))
  // vue principale
  const main = imgs[0]
  const mh = H - 260
  const mw = mh * (main.width / main.height)
  ctx.drawImage(main, 140, 130, mw, mh)
  // vignettes
  const thumbs = imgs.slice(1)
  const tx = 140 + mw + 80
  const tw = (W - tx - 140 - 40 * (thumbs.length - 1)) / Math.max(thumbs.length, 1)
  const th = tw * (main.height / main.width)
  thumbs.forEach((im, i) => {
    const x = tx + i * (tw + 40)
    ctx.fillStyle = light ? '#ffffff' : '#141414'
    ctx.fillRect(x, 520, tw, th)
    ctx.drawImage(im, x, 520, tw, th)
    ctx.fillStyle = mute
    ctx.font = '600 30px Inter'
    ctx.fillText(shots[i + 1].label.toUpperCase(), x, 520 + th + 56)
  })
  // cartouche
  const def = getGarment(project.design.garment)
  ctx.fillStyle = mute
  ctx.font = '600 34px Inter'
  ctx.fillText(`100 VISAGE STUDIO${artist ? '  ×  ' + artist.name : ''}`, tx, 210)
  ctx.fillStyle = fg
  ctx.font = '150px Anton'
  ctx.fillText(project.name.toUpperCase().slice(0, 28), tx, 380)
  ctx.font = '400 38px Inter'
  ctx.fillStyle = mute
  ctx.fillText(`${def.techName}  ·  ${new Date().toLocaleDateString('fr-FR')}`, tx, 450)
  // palette
  const zones = def.zones.map((z) => ({ z, s: project.design.zones[z.id] })).filter((x) => x.s)
  let px = tx
  const py = H - 260
  zones.slice(0, 7).forEach(({ z, s }) => {
    ctx.fillStyle = s.color
    ctx.fillRect(px, py, 90, 90)
    ctx.strokeStyle = light ? '#cfcfcf' : '#333'
    ctx.lineWidth = 2
    ctx.strokeRect(px, py, 90, 90)
    ctx.fillStyle = fg
    ctx.font = '600 24px Inter'
    ctx.fillText(z.label, px, py + 130)
    ctx.fillStyle = mute
    ctx.font = '400 22px Inter'
    ctx.fillText(`${s.color.toUpperCase()} · ${textile(s.material).label}`, px, py + 162)
    px += 330
  })
  return c.toDataURL('image/png')
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/** Fiche technique textile imprimable (HTML → impression / PDF) */
export function techPackHTML(project: Project, shots: ViewShot[], artist?: Artist, collection?: Collection): string {
  const d = project.design
  const def = getGarment(d.garment)
  const body = getBody(d.mannequin)
  const zones = def.zones.filter((z) => d.zones[z.id])
  const ref = 'VS-' + project.id.slice(0, 6).toUpperCase()
  const fabrics = Array.from(new Set(zones.map((z) => d.zones[z.id].material))).map(textile)
  const layerRows = d.layers.map((l, i) => {
    const part = def.build(body, d).parts.find((p) => p.key === l.part)
    const deg = Math.round(((l.theta * 180) / Math.PI + 360) % 360)
    const side = deg < 30 || deg > 330 ? 'Devant' : deg > 150 && deg < 210 ? 'Dos' : deg < 180 ? 'Côté gauche' : 'Côté droit'
    return `<tr><td>${i + 1}</td><td>${esc(l.name)}</td><td>${l.kind === 'text' ? 'Texte « ' + esc(l.text ?? '') + ' » — ' + esc(l.font ?? '') : 'Image / logo'}</td><td>${esc(part?.label ?? l.part)}</td><td>${side} (${deg}°)</td><td>${Math.round(l.y * 100)} cm</td><td>${(l.size * 100).toFixed(1)} × ${(l.size * l.aspect * 100).toFixed(1)} cm</td><td>${Math.round((l.rotation * 180) / Math.PI)}°</td><td>${l.kind === 'text' ? 'Sérigraphie / broderie' : 'Impression DTF'}</td></tr>`
  }).join('')
  const sizeHead = def.sizes.map((s) => `<th>${s}</th>`).join('')
  const sizeRows = def.measurements.map((m) => `<tr><td>${m.label}</td>${m.values.map((v) => `<td>${v}</td>`).join('')}</tr>`).join('')
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Fiche technique — ${esc(project.name)}</title>
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: Inter, Helvetica, Arial, sans-serif; color: #0b0b0b; margin: 0; font-size: 11px; }
  .page { padding: 24px 28px; max-width: 1000px; margin: 0 auto; }
  header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #0b0b0b; padding-bottom: 12px; }
  h1 { font-size: 26px; margin: 0; letter-spacing: -.02em; text-transform: uppercase; }
  h2 { font-size: 11px; text-transform: uppercase; letter-spacing: .2em; margin: 22px 0 8px; color: #444; }
  .brand { font-weight: 800; letter-spacing: .2em; font-size: 12px; }
  .meta { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0; border: 1px solid #ccc; margin-top: 14px; }
  .meta div { padding: 8px 10px; border-right: 1px solid #ccc; } .meta div:last-child { border-right: 0; }
  .meta b { display: block; font-size: 9px; text-transform: uppercase; letter-spacing: .14em; color: #777; margin-bottom: 3px; }
  .views { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .views figure { margin: 0; border: 1px solid #ddd; background: #f4f4f2; }
  .views img { width: 100%; display: block; }
  .views figcaption { padding: 4px 6px; font-size: 9px; text-transform: uppercase; letter-spacing: .14em; border-top: 1px solid #ddd; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #ccc; padding: 5px 7px; text-align: left; vertical-align: top; }
  th { background: #0b0b0b; color: #fff; font-size: 9px; text-transform: uppercase; letter-spacing: .12em; }
  .sw { display: inline-block; width: 14px; height: 14px; border: 1px solid #999; vertical-align: middle; margin-right: 6px; }
  .bar { position: sticky; top: 0; background: #0b0b0b; color: #fff; padding: 10px; text-align: center; }
  .bar button { background: #fff; border: 0; padding: 8px 16px; font-weight: 700; cursor: pointer; border-radius: 6px; }
  @media print { .bar { display: none; } }
</style></head><body>
<div class="bar"><button onclick="print()">Imprimer / Enregistrer en PDF</button></div>
<div class="page">
<header><div><div class="brand">100 VISAGE STUDIO — FICHE TECHNIQUE</div><h1>${esc(project.name)}</h1></div><div style="text-align:right"><div class="brand">${ref}</div><div>${new Date().toLocaleDateString('fr-FR')}</div></div></header>
<div class="meta">
  <div><b>Article</b>${esc(def.techName)}</div>
  <div><b>Artiste</b>${esc(artist?.name ?? '—')}</div>
  <div><b>Collection</b>${esc(collection?.name ?? '—')}</div>
  <div><b>Coupe / mannequin</b>${d.fit < 0.34 ? 'Ajustée' : d.fit < 0.67 ? 'Regular' : 'Oversize'} · ${d.mannequin === 'male' ? 'Homme' : 'Femme'}${d.variant ? ' · ' + esc(def.variants?.find((v) => v.id === d.variant)?.label ?? d.variant) : ''}</div>
</div>
<h2>Vues</h2>
<div class="views">${shots.map((s) => `<figure><img src="${s.url}"><figcaption>${esc(s.label)}</figcaption></figure>`).join('')}</div>
<h2>Nomenclature — zones & coloris</h2>
<table><tr><th>Zone</th><th>Coloris</th><th>Matière</th><th>Composition</th><th>Grammage</th><th>Imprimé</th></tr>
${zones.map((z) => { const s = d.zones[z.id]; const t = textile(s.material); return `<tr><td>${esc(z.label)}</td><td><span class="sw" style="background:${s.color}"></span>${s.color.toUpperCase()}</td><td>${t.label}</td><td>${t.composition}</td><td>${t.gsm} g/m²</td><td>${PATTERNS.find((p) => p.id === s.pattern)?.label ?? '—'}${s.pattern !== 'none' ? ` <span class="sw" style="background:${s.patternColor}"></span>${s.patternColor.toUpperCase()} · échelle ${s.patternScale.toFixed(1)}` : ''}</td></tr>` }).join('')}
</table>
<h2>Marquages & logos</h2>
${d.layers.length ? `<table><tr><th>#</th><th>Nom</th><th>Contenu</th><th>Pièce</th><th>Position</th><th>Hauteur</th><th>Dimensions</th><th>Rotation</th><th>Technique conseillée</th></tr>${layerRows}</table>` : '<p>Aucun marquage.</p>'}
<h2>Coutures & finitions</h2>
<table><tr><th>Type de piqûre</th><th>Couleur du fil</th><th>Ourlets</th></tr><tr><td>${STITCHES.find((s) => s.id === d.seams.style)?.label}</td><td><span class="sw" style="background:${d.seams.color}"></span>${d.seams.color.toUpperCase()}</td><td>${d.seams.hems ? 'Ourlets surpiqués visibles' : 'Ourlets invisibles'}</td></tr></table>
<h2>Matières & entretien</h2>
<table><tr><th>Matière</th><th>Description</th><th>Entretien</th></tr>${fabrics.map((t) => `<tr><td>${t.label}</td><td>${t.description}</td><td>${t.care}</td></tr>`).join('')}</table>
<h2>Guide des tailles (cm)</h2>
<table><tr><th>Mesure</th>${sizeHead}</tr>${sizeRows}</table>
${project.notes ? `<h2>Notes</h2><p>${esc(project.notes)}</p>` : ''}
<p style="margin-top:24px;color:#888;font-size:9px">Document généré par 100 VISAGE STUDIO — les mesures du guide sont des valeurs de référence à valider avec l’atelier de production.</p>
</div></body></html>`
}

export function openHTML(html: string) {
  const w = window.open('', '_blank')
  if (!w) return false
  w.document.open()
  w.document.write(html)
  w.document.close()
  return true
}
