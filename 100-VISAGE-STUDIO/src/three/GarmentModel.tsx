import { useEffect, useMemo, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { Decal, useGLTF } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import type { DesignLayer, GarmentDesign, SkinTone, ZoneStyle, SeamStyle } from '../lib/types'
import { getBody, type BodyModel } from './body'
import { buildRings, type RingSurface } from './rings'
import { getGarment, type ExtraSpec, type Frame, type PartSpec } from './garments'
import { buildColorTexture, meshAlpha, normalMap } from './fabric'
import { textile } from '../lib/textiles'
import { decalTexture, type DecalTex } from './decalTexture'

// ---------------------------------------------------------------------------
// Repères (bras / jambes articulés)
// ---------------------------------------------------------------------------
export function FrameGroup({ body, frame, children }: { body: BodyModel; frame: Frame; children: ReactNode }) {
  if (frame === 'torso') return <group>{children}</group>
  const isArm = frame.startsWith('arm')
  const left = frame.endsWith('L')
  const pivot = isArm ? body.armPivot : body.legPivot
  const angle = isArm ? body.armAngle : body.legAngle
  const scale = isArm ? body.armScale : body.legScale
  return (
    <group position={[left ? pivot[0] : -pivot[0], pivot[1], pivot[2]]} rotation={[0, 0, left ? angle : -angle]} scale={scale}>
      {children}
    </group>
  )
}

// ---------------------------------------------------------------------------
// Mannequin de vitrine
// ---------------------------------------------------------------------------
const SKIN: Record<SkinTone, { color: string; roughness: number }> = {
  white: { color: '#e9e7e3', roughness: 0.45 },
  grey: { color: '#8d8d8d', roughness: 0.5 },
  black: { color: '#1b1b1b', roughness: 0.38 },
}

export function Mannequin({ kind, skin }: { kind: GarmentDesign['mannequin']; skin: SkinTone }) {
  const body = getBody(kind)
  const geo = useMemo(() => {
    const torso = buildRings(body.torso, { radial: 96, levels: 160 }).geometry
    const arm = buildRings(body.arm, { radial: 48, levels: 80 }).geometry
    const leg = buildRings(body.leg, { radial: 56, levels: 80 }).geometry
    return { torso, arm, leg }
  }, [body])
  const mat = useMemo(() => new THREE.MeshPhysicalMaterial({ color: SKIN[skin].color, roughness: SKIN[skin].roughness, clearcoat: 0.3, clearcoatRoughness: 0.4 }), [skin])
  useEffect(() => () => { geo.torso.dispose(); geo.arm.dispose(); geo.leg.dispose() }, [geo])
  return (
    <group name="mannequin">
      <mesh geometry={geo.torso} material={mat} castShadow receiveShadow />
      {(['armL', 'armR'] as const).map((f) => (
        <FrameGroup key={f} body={body} frame={f}>
          <mesh geometry={geo.arm} material={mat} castShadow receiveShadow />
        </FrameGroup>
      ))}
      {(['legL', 'legR'] as const).map((f) => (
        <FrameGroup key={f} body={body} frame={f}>
          <mesh geometry={geo.leg} material={mat} castShadow receiveShadow />
          <mesh position={[0, -0.885, 0.045]} scale={[0.045, 0.028, 0.12]} material={mat} castShadow>
            <sphereGeometry args={[1, 32, 16]} />
          </mesh>
        </FrameGroup>
      ))}
      {/* socle */}
      <mesh position={[0, -0.012, 0]} receiveShadow>
        <cylinderGeometry args={[0.42, 0.44, 0.024, 96]} />
        <meshPhysicalMaterial color="#141414" roughness={0.35} clearcoat={0.6} />
      </mesh>
    </group>
  )
}

// ---------------------------------------------------------------------------
// Matériau d'une pièce
// ---------------------------------------------------------------------------
function usePartMaterial(style: ZoneStyle | undefined, seams: SeamStyle, part: PartSpec, surf: RingSurface, highlight: boolean) {
  const st = style ?? { color: '#888', material: 'cotton', pattern: 'none', patternColor: '#fff', patternScale: 1 }
  const tex = textile(st.material)
  const key = JSON.stringify([st, seams, part.seamsU, part.hems, part.stripeU, surf.perimeter.toFixed(3), surf.length.toFixed(3)])
  const material = useMemo(() => {
    const map = buildColorTexture(st, seams, { perimeter: surf.perimeter, length: surf.length, seamsU: part.seamsU, hems: part.hems, stripeU: part.stripeU, full: surf.full })
    const nrm = normalMap(tex.weave).clone()
    nrm.repeat.set(Math.max(1, Math.round(surf.perimeter * tex.repeat)), Math.max(1, Math.round(surf.length * tex.repeat)))
    nrm.needsUpdate = true
    const m = new THREE.MeshPhysicalMaterial({
      map,
      normalMap: nrm,
      normalScale: new THREE.Vector2(tex.normalStrength, tex.normalStrength),
      roughness: tex.roughness,
      sheen: tex.sheen * 0.7,
      sheenRoughness: tex.sheenRoughness,
      sheenColor: new THREE.Color(st.color).lerp(new THREE.Color('#ffffff'), 0.12),
      clearcoat: tex.clearcoat,
      clearcoatRoughness: tex.clearcoatRoughness,
      side: THREE.DoubleSide,
    })
    if (tex.weave === 'mesh') {
      const a = meshAlpha().clone()
      a.repeat.copy(nrm.repeat)
      a.needsUpdate = true
      m.alphaMap = a
      m.alphaTest = 0.5
    }
    return m
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  useEffect(() => () => { material.map?.dispose(); material.dispose() }, [material])
  material.emissive.set(highlight ? '#2a2a2a' : '#000000')
  return material
}

// ---------------------------------------------------------------------------
// Calques (logos / textes) projetés
// ---------------------------------------------------------------------------
function LayerDecal({ layer, surface, selected, order }: { layer: DesignLayer; surface: RingSurface; selected: boolean; order: number }) {
  const [tex, setTex] = useState<DecalTex | null>(null)
  const key = layer.kind === 'image' ? layer.src : [layer.text, layer.font, layer.color, layer.outline, layer.outlineWidth, layer.letterSpacing, layer.weight, layer.arc].join('|')
  useEffect(() => {
    let alive = true
    decalTexture(layer).then((t) => alive && setTex(t))
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  if (!tex || !layer.visible) return null
  const p = surface.pointAt(layer.theta, layer.y)
  const depth = THREE.MathUtils.clamp(layer.size * 0.6, 0.035, 0.1)
  // repère du marquage : z = normale sortante, x = droite vue de face, puis rotation utilisateur
  const n = surface.normalAt(layer.theta, layer.y)
  const x = new THREE.Vector3(0, 1, 0).cross(n)
  if (x.lengthSq() < 1e-6) x.set(1, 0, 0)
  x.normalize()
  const yv = n.clone().cross(x).normalize()
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, yv, n))
  q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), layer.rotation))
  const e = new THREE.Euler().setFromQuaternion(q)
  return (
    <Decal ref={(m: THREE.Mesh | null) => { if (m) m.raycast = () => {} }} position={[p.x, p.y, p.z]} rotation={[e.x, e.y, e.z]} scale={[layer.size, layer.size * tex.aspect, depth]} depthTest renderOrder={10 + order}>
      <meshPhysicalMaterial
        map={tex.texture}
        transparent
        opacity={layer.opacity}
        roughness={0.55}
        sheen={0.2}
        polygonOffset
        polygonOffsetFactor={-10 - order}
        depthWrite={false}
        emissive={selected ? '#1a1a1a' : '#000000'}
        side={THREE.FrontSide}
      />
    </Decal>
  )
}

// ---------------------------------------------------------------------------
// Pièce de vêtement
// ---------------------------------------------------------------------------
function Part({ part, design, selectedZone, selectedLayer, onPick }: { part: PartSpec; design: GarmentDesign; selectedZone?: string; selectedLayer?: string; onPick?: PickHandler }) {
  const surf = useMemo(() => buildRings(part.rings, part.opts), [part])
  useEffect(() => () => surf.geometry.dispose(), [surf])
  const material = usePartMaterial(design.zones[part.zone], design.seams, part, surf, selectedZone === part.zone)
  const layers = design.layers.filter((l) => l.part === part.key)
  const handle = (e: ThreeEvent<PointerEvent>, type: 'down' | 'move') => {
    if (!onPick) return
    if (type === 'move' && e.buttons !== 1) return
    if (e.object !== e.eventObject) return // ignore les marquages enfants
    e.stopPropagation()
    const local = (e.object as THREE.Mesh).worldToLocal(e.point.clone())
    const { theta, y } = surf.paramOf(local)
    onPick({ type, part: part.key, zone: part.zone, theta, y, button: e.button, shift: e.shiftKey })
  }
  return (
    <mesh geometry={surf.geometry} material={material} castShadow receiveShadow onPointerDown={onPick ? (e) => handle(e, 'down') : undefined} onPointerMove={onPick ? (e) => handle(e, 'move') : undefined} name={part.key} userData={{ zone: part.zone, label: part.label }}>
      {layers.map((l) => (
        <LayerDecal key={l.id + ':' + surf.geometry.uuid} layer={l} surface={surf} selected={selectedLayer === l.id} order={design.layers.indexOf(l)} />
      ))}
    </mesh>
  )
}

function Extra({ spec, design }: { spec: ExtraSpec; design: GarmentDesign }) {
  const style = design.zones[spec.zone]
  const geo = useMemo(() => {
    const a = new THREE.Vector3(...spec.from), b = new THREE.Vector3(...spec.to)
    const mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, 0, 0.012))
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b)
    return spec.kind === 'cord' ? new THREE.TubeGeometry(curve, 24, spec.radius, 10, false) : new THREE.BoxGeometry(spec.radius * 2.2, a.distanceTo(b), spec.radius * 0.8)
  }, [spec])
  const pos = spec.kind === 'pull' ? new THREE.Vector3(...spec.from).lerp(new THREE.Vector3(...spec.to), 0.5) : new THREE.Vector3()
  const t = textile(style?.material ?? 'polyester')
  return (
    <group position={pos}>
      <mesh geometry={geo} castShadow>
        <meshPhysicalMaterial color={style?.color ?? '#ddd'} roughness={spec.kind === 'pull' ? 0.25 : t.roughness} metalness={spec.kind === 'pull' ? 0.9 : 0} sheen={t.sheen} />
      </mesh>
      {spec.kind === 'cord' && (
        <mesh position={spec.to} castShadow>
          <cylinderGeometry args={[spec.radius * 1.2, spec.radius * 1.2, 0.028, 12]} />
          <meshPhysicalMaterial color="#9a9a9a" metalness={0.9} roughness={0.3} />
        </mesh>
      )}
    </group>
  )
}

export interface PickInfo { type: 'down' | 'move'; part: string; zone: string; theta: number; y: number; button: number; shift: boolean }
export type PickHandler = (p: PickInfo) => void

/** Modèle importé (GLB / glTF) — reçoit la couleur et la matière de la zone principale */
function CustomModel({ url, style }: { url: string; style: ZoneStyle }) {
  const gltf = useGLTF(url)
  const scene = useMemo(() => {
    const s = gltf.scene.clone(true)
    const box = new THREE.Box3().setFromObject(s)
    const size = box.getSize(new THREE.Vector3())
    const k = 1.75 / Math.max(size.y, 0.001)
    s.scale.setScalar(k)
    const box2 = new THREE.Box3().setFromObject(s)
    s.position.set(-(box2.min.x + box2.max.x) / 2, -box2.min.y, -(box2.min.z + box2.max.z) / 2)
    return s
  }, [gltf])
  useEffect(() => {
    const t = textile(style.material)
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.castShadow = m.receiveShadow = true
      const mat = new THREE.MeshPhysicalMaterial({ color: style.color, roughness: t.roughness, sheen: t.sheen, clearcoat: t.clearcoat, side: THREE.DoubleSide })
      const old = m.material as THREE.MeshStandardMaterial
      if (old?.map) mat.map = old.map
      if (old?.normalMap) mat.normalMap = old.normalMap
      m.material = mat
    })
  }, [scene, style])
  return <primitive object={scene} />
}

export function GarmentModel({ design, selectedZone, selectedLayer, onPick }: { design: GarmentDesign; selectedZone?: string; selectedLayer?: string; onPick?: PickHandler }) {
  const body = getBody(design.mannequin)
  const def = getGarment(design.garment)
  const buildKey = JSON.stringify([design.garment, design.mannequin, design.fit, design.variant, Object.values(design.zones).map((z) => z.material)])
  const built = useMemo(() => def.build(body, design), // eslint-disable-next-line react-hooks/exhaustive-deps
    [buildKey])
  const frames: Frame[] = ['torso', 'armL', 'armR', 'legL', 'legR']
  if (design.customModel) {
    const main = Object.values(design.zones)[0]
    return <group name="garment"><CustomModel url={design.customModel} style={main} /></group>
  }
  return (
    <group name="garment">
      {frames.map((f) => {
        const parts = built.parts.filter((p) => p.frame === f)
        const extras = built.extras.filter((p) => p.frame === f)
        if (!parts.length && !extras.length) return null
        return (
          <FrameGroup key={f} body={body} frame={f}>
            {parts.map((p) => <Part key={p.key} part={p} design={design} selectedZone={selectedZone} selectedLayer={selectedLayer} onPick={onPick} />)}
            {extras.map((e, i) => <Extra key={i} spec={e} design={design} />)}
          </FrameGroup>
        )
      })}
    </group>
  )
}
