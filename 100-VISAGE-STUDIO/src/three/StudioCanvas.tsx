import { Suspense, useEffect, useRef } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import type { GarmentDesign } from '../lib/types'
import { GarmentModel, Mannequin, type PickHandler } from './GarmentModel'
import { getGarment } from './garments'
import { getBody } from './body'

export type ViewName = 'front' | 'back' | 'left' | 'right' | 'threeQuarter' | 'threeQuarterBack'
export const VIEW_ANGLES: Record<ViewName, number> = { front: 0, back: Math.PI, left: Math.PI / 2, right: -Math.PI / 2, threeQuarter: Math.PI / 5, threeQuarterBack: Math.PI - Math.PI / 5 }
export const VIEW_LABELS: Record<ViewName, string> = { front: 'Face', back: 'Dos', left: 'Profil gauche', right: 'Profil droit', threeQuarter: '3/4 avant', threeQuarterBack: '3/4 arrière' }

export interface CaptureOptions { width: number; height: number; transparent?: boolean; background?: string }
export interface StudioApi {
  capture: (view: ViewName | null, o: CaptureOptions) => string
  exportGLB: (includeMannequin: boolean) => Promise<Blob>
  setView: (view: ViewName) => void
}

/** Cadrage selon la famille de vêtement */
export function framing(design: GarmentDesign) {
  const g = getGarment(design.garment)
  const b = getBody(design.mannequin)
  if (g.category === 'Tête' || g.id === 'bucket' || g.id === 'gaiter') return { target: new THREE.Vector3(0, b.y.eyes - 0.03, 0), distance: 1.05 }
  if (g.category === 'Bas') return { target: new THREE.Vector3(0, 0.6, 0), distance: 3 }
  if (g.category === 'Ensembles') return { target: new THREE.Vector3(0, 0.95, 0), distance: 4.1 }
  return { target: new THREE.Vector3(0, 1.2, 0), distance: 2.6 }
}

function Rig({ design, apiRef, autoRotate, enabled }: { design: GarmentDesign; apiRef: React.MutableRefObject<StudioApi | null>; autoRotate: boolean; enabled: boolean }) {
  const { gl, scene, camera, size } = useThree()
  const controls = useRef<OrbitControlsImpl>(null)
  const anim = useRef<{ from: THREE.Vector3; to: THREE.Vector3; t: number } | null>(null)
  const frame = framing(design)
  const frameKey = design.garment + design.mannequin

  // recadre quand le type de vêtement change
  useEffect(() => {
    const c = controls.current
    if (!c) return
    c.target.copy(frame.target)
    camera.position.set(frame.target.x + frame.distance * Math.sin(0.35), frame.target.y + 0.08, frame.target.z + frame.distance * Math.cos(0.35))
    c.update()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameKey])

  useFrame((_, dt) => {
    const a = anim.current
    const c = controls.current
    if (!a || !c) return
    a.t = Math.min(1, a.t + dt * 2.2)
    const k = 1 - Math.pow(1 - a.t, 3)
    // interpolation sphérique autour de la cible
    const from = a.from.clone().sub(c.target), to = a.to.clone().sub(c.target)
    const r = THREE.MathUtils.lerp(from.length(), to.length(), k)
    const af = Math.atan2(from.x, from.z), at = Math.atan2(to.x, to.z)
    let d = at - af
    if (d > Math.PI) d -= Math.PI * 2
    if (d < -Math.PI) d += Math.PI * 2
    const ang = af + d * k
    const y = THREE.MathUtils.lerp(from.y, to.y, k)
    const hr = Math.sqrt(Math.max(r * r - y * y, 0.0001))
    camera.position.set(c.target.x + Math.sin(ang) * hr, c.target.y + y, c.target.z + Math.cos(ang) * hr)
    c.update()
    if (a.t >= 1) anim.current = null
  })

  useEffect(() => {
    const viewPos = (view: ViewName, dist?: number) => {
      const c = controls.current!
      const distance = dist ?? camera.position.distanceTo(c.target)
      const ang = VIEW_ANGLES[view]
      return new THREE.Vector3(c.target.x + Math.sin(ang) * distance, c.target.y + 0.04, c.target.z + Math.cos(ang) * distance)
    }
    apiRef.current = {
      setView: (view) => {
        anim.current = { from: camera.position.clone(), to: viewPos(view), t: 0 }
      },
      capture: (view, o) => {
        const cam = camera as THREE.PerspectiveCamera
        const c = controls.current!
        const savedPos = cam.position.clone()
        const savedAspect = cam.aspect
        const savedPR = gl.getPixelRatio()
        const savedBg = scene.background
        const saved = new THREE.Vector2()
        gl.getSize(saved)
        if (view) {
          cam.position.copy(viewPos(view, frame.distance))
          cam.lookAt(c.target)
        }
        if (o.transparent) scene.background = null
        else if (o.background) scene.background = new THREE.Color(o.background)
        gl.setPixelRatio(1)
        gl.setSize(o.width, o.height, false)
        cam.aspect = o.width / o.height
        cam.updateProjectionMatrix()
        gl.render(scene, cam)
        const url = gl.domElement.toDataURL('image/png')
        // restauration
        scene.background = savedBg
        gl.setPixelRatio(savedPR)
        gl.setSize(saved.x, saved.y, false)
        cam.aspect = savedAspect
        cam.position.copy(savedPos)
        cam.updateProjectionMatrix()
        cam.lookAt(c.target)
        gl.render(scene, cam)
        return url
      },
      exportGLB: (includeMannequin) =>
        new Promise((resolve, reject) => {
          const root = new THREE.Group()
          const g = scene.getObjectByName('garment')
          const m = scene.getObjectByName('mannequin')
          if (g) root.add(g.clone(true))
          if (includeMannequin && m) root.add(m.clone(true))
          new GLTFExporter().parse(root, (res) => resolve(new Blob([res as ArrayBuffer], { type: 'model/gltf-binary' })), reject, { binary: true, maxTextureSize: 2048 })
        }),
    }
  }, [gl, scene, camera, apiRef, frame.distance, size])

  return <OrbitControls ref={controls} enableRotate={enabled} makeDefault enableDamping dampingFactor={0.08} minDistance={0.45} maxDistance={7} target={frame.target} autoRotate={autoRotate} autoRotateSpeed={1.2} maxPolarAngle={Math.PI * 0.62} />
}

export function StudioCanvas({ design, apiRef, onPick, selectedZone, selectedLayer, autoRotate = false, background = '#111111', interactive = true, orbit = true }: {
  orbit?: boolean
  design: GarmentDesign
  apiRef?: React.MutableRefObject<StudioApi | null>
  onPick?: PickHandler
  selectedZone?: string
  selectedLayer?: string
  autoRotate?: boolean
  background?: string
  interactive?: boolean
}) {
  const localApi = useRef<StudioApi | null>(null)
  const api = apiRef ?? localApi
  const f = framing(design)
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      gl={{ preserveDrawingBuffer: true, antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.9 }}
      camera={{ fov: 30, near: 0.05, far: 50, position: [f.target.x + f.distance * Math.sin(0.35), f.target.y + 0.08, f.distance * Math.cos(0.35)] }}
      style={{ touchAction: 'none', pointerEvents: interactive ? 'auto' : 'none' }}
    >
      <color attach="background" args={[background]} />
      <fog attach="fog" args={[background, 6, 14]} />
      <hemisphereLight args={['#ffffff', '#202020', 0.35]} />
      <directionalLight position={[2.5, 4, 3]} intensity={1.8} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02}>
        <orthographicCamera attach="shadow-camera" args={[-1.5, 1.5, 2.2, -0.2, 0.1, 12]} />
      </directionalLight>
      <directionalLight position={[-3, 2.5, -2]} intensity={1.1} color="#dfe6ff" />
      <spotLight position={[0, 3.5, -3.5]} intensity={18} angle={0.5} penumbra={1} color="#ffffff" />
      {/* environnement studio généré localement (aucun téléchargement) */}
      <Environment resolution={256} frames={1} environmentIntensity={0.55}>
        <Lightformer intensity={2.4} position={[0, 4, 2]} scale={[6, 2, 1]} rotation-x={Math.PI / 2.4} />
        <Lightformer intensity={1.6} position={[-4, 1.5, 0]} scale={[1.5, 4, 1]} rotation-y={Math.PI / 2} />
        <Lightformer intensity={1.6} position={[4, 1.5, 0]} scale={[1.5, 4, 1]} rotation-y={-Math.PI / 2} />
        <Lightformer intensity={0.8} position={[0, 1, -4]} scale={[6, 3, 1]} />
        <Lightformer intensity={0.3} form="ring" position={[0, -1, 3]} scale={3} color="#bbbbbb" />
      </Environment>
      <Suspense fallback={null}>
        <group>
          {design.showMannequin && !design.customModel && <Mannequin kind={design.mannequin} skin={design.skin} />}
          <GarmentModel design={design} selectedZone={selectedZone} selectedLayer={selectedLayer} onPick={onPick} />
        </group>
      </Suspense>
      <ContactShadows position={[0, -0.023, 0]} opacity={0.6} scale={4} blur={2.4} far={2} resolution={1024} frames={Infinity} />
      <Rig design={design} apiRef={api} autoRotate={autoRotate} enabled={orbit} />
    </Canvas>
  )
}
