import type { Ring } from './rings'
import type { MannequinKind } from '../lib/types'

/** Morphologie d'un mannequin (mètres, pieds au sol y = 0) */
export interface BodyModel {
  kind: MannequinKind
  torso: Ring[] // bassin → sommet du crâne (une seule surface)
  arm: Ring[] // repère local du bras (y < 0 vers la main)
  leg: Ring[] // repère local de la jambe
  armPivot: [number, number, number]
  armAngle: number
  armScale: [number, number, number]
  legPivot: [number, number, number]
  legAngle: number
  legScale: [number, number, number]
  y: { crotch: number; hip: number; waist: number; chest: number; shoulder: number; neckBase: number; neck: number; chin: number; eyes: number; brow: number; crown: number; top: number }
}

const HEAD: Ring[] = [
  { y: 1.625, w: 0.062, d: 0.07, dz: 0.008 },
  { y: 1.655, w: 0.072, d: 0.088, dz: 0.013 },
  { y: 1.69, w: 0.08, d: 0.097, dz: 0.009 },
  { y: 1.73, w: 0.086, d: 0.102, dz: 0.003 },
  { y: 1.77, w: 0.086, d: 0.1, dz: -0.004 },
  { y: 1.81, w: 0.078, d: 0.09, dz: -0.008 },
  { y: 1.84, w: 0.062, d: 0.073, dz: -0.01 },
  { y: 1.86, w: 0.038, d: 0.046, dz: -0.01 },
  { y: 1.872, w: 0.006, d: 0.008, dz: -0.01 },
]

const MALE: BodyModel = {
  kind: 'male',
  torso: [
    { y: 0.8, w: 0.035, d: 0.035 },
    { y: 0.84, w: 0.13, d: 0.1, n: 2.2 },
    { y: 0.9, w: 0.168, d: 0.112, dz: -0.005, n: 2.3 },
    { y: 0.97, w: 0.175, d: 0.112, n: 2.3 },
    { y: 1.04, w: 0.16, d: 0.103, dz: 0.003, n: 2.3 },
    { y: 1.1, w: 0.15, d: 0.098, dz: 0.005, n: 2.3 },
    { y: 1.18, w: 0.157, d: 0.103, dz: 0.006, n: 2.4 },
    { y: 1.27, w: 0.172, d: 0.113, dz: 0.008, n: 2.5 },
    { y: 1.34, w: 0.183, d: 0.117, dz: 0.006, n: 2.6 },
    { y: 1.41, w: 0.19, d: 0.108, n: 2.7 },
    { y: 1.46, w: 0.184, d: 0.09, dz: -0.008, n: 2.6 },
    { y: 1.5, w: 0.14, d: 0.07, dz: -0.012, n: 2.3 },
    { y: 1.535, w: 0.072, d: 0.06, dz: -0.01 },
    { y: 1.57, w: 0.056, d: 0.055, dz: -0.006 },
    { y: 1.6, w: 0.055, d: 0.056, dz: -0.002 },
    ...HEAD,
  ],
  arm: [
    { y: -0.78, w: 0.004, d: 0.003 },
    { y: -0.765, w: 0.026, d: 0.011 },
    { y: -0.71, w: 0.041, d: 0.016 },
    { y: -0.65, w: 0.038, d: 0.02 },
    { y: -0.615, w: 0.027, d: 0.021 },
    { y: -0.56, w: 0.031, d: 0.026 },
    { y: -0.43, w: 0.04, d: 0.036 },
    { y: -0.31, w: 0.036, d: 0.036 },
    { y: -0.22, w: 0.045, d: 0.045 },
    { y: -0.1, w: 0.052, d: 0.05 },
    { y: -0.02, w: 0.058, d: 0.055 },
    { y: 0.03, w: 0.052, d: 0.052 },
    { y: 0.06, w: 0.026, d: 0.032 },
    { y: 0.072, w: 0.003, d: 0.003 },
  ],
  leg: [
    { y: -0.865, w: 0.028, d: 0.032 },
    { y: -0.8, w: 0.031, d: 0.036 },
    { y: -0.68, w: 0.043, d: 0.048, dz: -0.004 },
    { y: -0.58, w: 0.051, d: 0.056, dz: -0.006 },
    { y: -0.47, w: 0.045, d: 0.05 },
    { y: -0.41, w: 0.048, d: 0.052, dz: 0.003 },
    { y: -0.3, w: 0.063, d: 0.068, dz: 0.004 },
    { y: -0.15, w: 0.079, d: 0.085, dz: 0.004 },
    { y: -0.04, w: 0.089, d: 0.094 },
    { y: 0.04, w: 0.084, d: 0.09 },
    { y: 0.085, w: 0.05, d: 0.06 },
  ],
  armPivot: [0.176, 1.432, -0.006],
  armAngle: 0.2,
  armScale: [1, 1, 1],
  legPivot: [0.087, 0.9, 0],
  legAngle: 0.03,
  legScale: [1, 1, 1],
  y: { crotch: 0.84, hip: 0.95, waist: 1.08, chest: 1.32, shoulder: 1.44, neckBase: 1.535, neck: 1.58, chin: 1.64, eyes: 1.74, brow: 1.765, crown: 1.82, top: 1.872 },
}

const FEMALE: BodyModel = {
  kind: 'female',
  torso: [
    { y: 0.8, w: 0.035, d: 0.035 },
    { y: 0.84, w: 0.135, d: 0.1, n: 2.2 },
    { y: 0.9, w: 0.18, d: 0.115, dz: -0.008, n: 2.3 },
    { y: 0.96, w: 0.183, d: 0.112, dz: -0.004, n: 2.3 },
    { y: 1.03, w: 0.155, d: 0.098, n: 2.3 },
    { y: 1.09, w: 0.13, d: 0.088, dz: 0.002, n: 2.3 },
    { y: 1.16, w: 0.138, d: 0.092, dz: 0.004, n: 2.4 },
    { y: 1.23, w: 0.15, d: 0.11, dz: 0.014, n: 2.4 },
    { y: 1.28, w: 0.158, d: 0.12, dz: 0.02, n: 2.4 },
    { y: 1.33, w: 0.16, d: 0.104, dz: 0.01, n: 2.5 },
    { y: 1.39, w: 0.165, d: 0.095, n: 2.6 },
    { y: 1.43, w: 0.16, d: 0.082, dz: -0.006, n: 2.5 },
    { y: 1.47, w: 0.12, d: 0.064, dz: -0.01, n: 2.3 },
    { y: 1.5, w: 0.062, d: 0.052, dz: -0.008 },
    { y: 1.535, w: 0.047, d: 0.048, dz: -0.004 },
    { y: 1.565, w: 0.047, d: 0.05 },
    ...HEAD.map((r) => ({ ...r, y: 1.565 + (r.y - 1.6) * 0.94, w: r.w * 0.93, d: r.d * 0.94 })),
  ],
  arm: MALE.arm,
  leg: MALE.leg.map((r) => (r.y > -0.35 ? { ...r, w: r.w * 1.06, d: r.d * 1.04 } : { ...r, w: r.w * 0.94, d: r.d * 0.94 })),
  armPivot: [0.152, 1.4, -0.006],
  armAngle: 0.19,
  armScale: [0.86, 0.92, 0.86],
  legPivot: [0.09, 0.9, 0],
  legAngle: 0.025,
  legScale: [1, 1, 1],
  y: { crotch: 0.84, hip: 0.95, waist: 1.09, chest: 1.28, shoulder: 1.41, neckBase: 1.5, neck: 1.55, chin: 1.6, eyes: 1.695, brow: 1.72, crown: 1.77, top: 1.82 },
}

export const getBody = (k: MannequinKind) => (k === 'female' ? FEMALE : MALE)
