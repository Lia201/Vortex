import { Line3, Matrix4, Vector3 } from 'three'
import type { Mesh } from './model'
export const views = [
  'Front',
  'Back',
  'Left',
  'Right',
  'Top',
  'Bottom',
] as const
export type View = (typeof views)[number]
export const directions: Record<View, [number, number, number]> = {
  Front: [0, 0, 1],
  Back: [0, 0, -1],
  Left: [-1, 0, 0],
  Right: [1, 0, 0],
  Top: [0, 1, 0],
  Bottom: [0, -1, 0],
}
export function viewOf(outward: Vector3, ortho: boolean) {
  return ortho
    ? views.find((k) => outward.dot(new Vector3(...directions[k])) > 0.999999)
    : undefined
}
export type Reference = {
  id: string
  name: string
  image: string
  aspect: number
  view: View | 'All'
  x: number
  y: number
  height: number
  angle: number
  opacity: number
  flipX: boolean
  flipY: boolean
  hidden: boolean
  locked: boolean
  front: boolean
}
export function validateReferences(list: Reference[]) {
  if (
    !Array.isArray(list) ||
    new Set(list.map((r) => r.id)).size !== list.length
  )
    throw Error('Invalid reference list')
  for (const r of list)
    if (
      typeof r.id !== 'string' ||
      typeof r.name !== 'string' ||
      typeof r.image !== 'string' ||
      !/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/]+=*$/.test(r.image) ||
      ![r.aspect, r.height, r.angle, r.opacity, r.x, r.y].every(
        Number.isFinite,
      ) ||
      r.aspect <= 0 ||
      r.height <= 0 ||
      r.opacity < 0 ||
      r.opacity > 1 ||
      ![r.flipX, r.flipY, r.hidden, r.locked, r.front].every(
        (v) => typeof v === 'boolean',
      ) ||
      !(r.view === 'All' || views.includes(r.view))
    )
      throw Error('Invalid embedded reference image')
}
// Both vertex placement and transform snapping operate in editable mesh coordinates.
export function nearestEdge(
  g: Mesh,
  point: Vector3,
  omit: Set<number>,
  max = Infinity,
) {
  let best: Vector3 | undefined,
    dist = max
  function check(a: number, b: number) {
    if (a === b || omit.has(a) || omit.has(b)) return
    const segment = new Line3(
      new Vector3(...g.verts[a].p),
      new Vector3(...g.verts[b].p),
    )
    const candidate = segment.closestPointToPoint(point, true, new Vector3())
    if (candidate.distanceTo(point) < dist) {
      best = candidate
      dist = candidate.distanceTo(point)
    }
  }
  for (const { v } of g.faces)
    v.forEach((a, i) => check(a, v[(i + 1) % v.length]))
  for (const [a, b] of g.loose) check(a, b)
  return best
}
export function snappedVertex(
  g: Mesh,
  worldPoint: Vector3,
  world: Matrix4,
  radius: number,
  vertexSnap: boolean,
  edgeSnap: boolean,
) {
  const p = worldPoint.clone().applyMatrix4(world.clone().invert())
  let reuse = -1
  if (vertexSnap)
    g.verts.forEach((v, i) => {
      const d = p.distanceTo(new Vector3(...v.p))
      if (d < radius) {
        reuse = i
        radius = d
      }
    })
  if (reuse >= 0) return { reuse, position: g.verts[reuse].p }
  return {
    reuse,
    position: (
      (edgeSnap && nearestEdge(g, p, new Set(), radius)) ||
      p
    ).toArray(),
  }
}
