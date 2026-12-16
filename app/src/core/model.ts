import { Vector3, Matrix4, Euler, Quaternion, ShapeUtils, Vector2 } from 'three'
export type V = [number, number, number]
export type UV = [number, number]
export const uid = () => crypto.randomUUID()
export const vec = (p: V) => new Vector3(...p)
export type Vertex = {
  p: V
  id: string
  color?: string
  weights?: Record<string, number>
}
export type Face = { id: string; v: number[]; m: number; uv: UV[] }
export type Mesh = {
  verts: Vertex[]
  faces: Face[]
  loose: [number, number][]
  seams: string[]
}
export type TR = { position: V; rotation: V; scale: V }
export type Mod = {
  kind: string
  axis: number
  value: number
  enabled: boolean
}
export type Obj = TR & {
  id: string
  name: string
  parent?: string
  mesh?: Mesh
  bone?: boolean
  hidden?: boolean
  locked?: boolean
  smooth?: boolean
  mods: Mod[]
}
export type Mat = {
  name: string
  color: string
  metal: number
  rough: number
  texture?: string
}
export type Key = { time: number; id: string; pose: TR }
export type Clip = {
  name: string
  end: number
  fps: number
  keys: Key[]
  smooth?: boolean
}
import { validateReferences, type Reference } from './references'
export type Project = {
  references: Reference[]
  version: 1
  name: string
  objects: Obj[]
  materials: Mat[]
  clips: Clip[]
  view: {
    grid: boolean
    axes: boolean
    snap: number
    camera?: { eye: V; target: V; ortho: boolean; zoom: number }
    preferences?: {
      snap: boolean
      local: boolean
      shade: string
      meshOpacity?: number
    }
  }
}
export const empty = (): Mesh => ({
  verts: [],
  faces: [],
  loose: [],
  seams: [],
})
export const obj = (
  name: string,
  mesh?: Mesh,
  position: V = [0, 0, 0],
  parent?: string,
): Obj => ({
  id: uid(),
  name,
  mesh,
  parent,
  position,
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  mods: [],
})
export const mat = (name: string, color: string): Mat => ({
  name,
  color,
  metal: 0,
  rough: 0.82,
})
export const clip = (name = 'Action'): Clip => ({
  name,
  end: 60,
  fps: 24,
  keys: [],
})
export function blank(name = 'Untitled'): Project {
  return {
    version: 1,
    references: [],
    name,
    objects: [],
    materials: [mat('Clay', '#c2c9d6')],
    clips: [clip()],
    view: { grid: true, axes: true, snap: 0.25 },
  }
}
export const rad = Math.PI / 180
export function matrix(t: TR) {
  return new Matrix4().compose(
    vec(t.position),
    new Quaternion().setFromEuler(
      new Euler(...(t.rotation.map((x) => x * rad) as V)),
    ),
    vec(t.scale),
  )
}
export function transform(m: Matrix4): TR {
  const p = new Vector3(),
    q = new Quaternion(),
    s = new Vector3()
  m.decompose(p, q, s)
  const { x, y, z } = new Euler().setFromQuaternion(q)
  return {
    position: p.toArray(),
    scale: s.toArray(),
    rotation: [x / rad, y / rad, z / rad],
  }
}
export function world(p: Project, o?: Obj): Matrix4 {
  return !o
    ? new Matrix4()
    : world(
        p,
        p.objects.find((x) => x.id === o.parent),
      ).multiply(matrix(o))
}
export function descendants(p: Project, ids: string[]) {
  const set = new Set(ids)
  for (const id of set)
    for (const o of p.objects) if (o.parent === id) set.add(o.id)
  return set
}
export function reparent(p: Project, o: Obj, parent?: string) {
  if (parent && descendants(p, [o.id]).has(parent))
    throw Error('Circular hierarchy')
  Object.assign(
    o,
    transform(
      world(
        p,
        p.objects.find((x) => x.id === parent),
      )
        .invert()
        .multiply(world(p, o)),
    ),
    { parent },
  )
}
export function vertex(g: Mesh, p: V, from?: Vertex) {
  return g.verts.push({ ...from, id: uid(), p }) - 1
}
export function normal(g: Mesh, v: number[]) {
  const n = new Vector3()
  v.forEach((a, i) =>
    n.add(vec(g.verts[a].p).cross(vec(g.verts[v[(i + 1) % v.length]].p))),
  )
  return n.normalize()
}
export function projectUV(g: Mesh, v: number[], axis?: number): UV[] {
  const n = normal(g, v).toArray().map(Math.abs)
  const a = axis ?? n.indexOf(Math.max(...n))
  return v.map((i) => {
    const p = g.verts[i].p
    return [p[a === 0 ? 2 : 0], p[a === 1 ? 2 : 1]]
  })
}
export function face(g: Mesh, v: number[], m = 0, uv = projectUV(g, v)) {
  const f = { id: uid(), v, m, uv }
  g.faces.push(f)
  return f
}
export const edge = (a: number, b: number) =>
  [Math.min(a, b), Math.max(a, b)].join('-')
export function edges(g: Mesh) {
  const map = new Map<string, number[]>()
  const add = (a: number, b: number, f?: number) => {
    const k = edge(a, b)
    if (!map.has(k)) map.set(k, [])
    if (f !== undefined) map.get(k)!.push(f)
  }
  g.faces.forEach(({ v }, f) =>
    v.forEach((a, i) => add(a, v[(i + 1) % v.length], f)),
  )
  g.loose.forEach(([a, b]) => add(a, b))
  return map
}
export const pair = (e: string) => e.split('-').map(Number) as [number, number]
export function triangles(g: Mesh, f: Face) {
  if (f.v.length === 3) return [[0, 1, 2]]
  return ShapeUtils.triangulateShape(
    projectUV(g, f.v).map((p) => new Vector2(...p)),
    [],
  ).map((t) =>
    normal(
      g,
      t.map((i) => f.v[i]),
    ).dot(normal(g, f.v)) < 0
      ? t.reverse()
      : t,
  )
}
export function append(g: Mesh, b: Mesh, m = new Matrix4(), material?: number) {
  const start = g.verts.length
  b.verts.forEach((v) => vertex(g, vec(v.p).applyMatrix4(m).toArray(), v))
  b.faces.forEach((f) => {
    const t = face(
      g,
      f.v.map((i) => i + start),
      material ?? f.m,
      f.uv.slice(),
    )
    if (m.determinant() < 0) {
      t.v.reverse()
      t.uv.reverse()
    }
  })
  b.loose.forEach(([a, b]) => g.loose.push([a + start, b + start]))
}
export function validate(g: Mesh, count = Infinity) {
  const ok = (i: number) => Number.isInteger(i) && i >= 0 && i < g.verts.length
  if (
    !Array.isArray(g.seams) ||
    !Array.isArray(g.loose) ||
    !Array.isArray(g.verts) ||
    !Array.isArray(g.faces) ||
    g.verts.some(
      (v) =>
        !validV(v.p) ||
        typeof v.id !== 'string' ||
        (v.weights &&
          Object.values(v.weights).some((w) => !Number.isFinite(w) || w < 0)),
    ) ||
    g.faces.some(
      (f) =>
        !Number.isInteger(f.m) ||
        f.m < 0 ||
        f.m >= count ||
        f.v.length < 3 ||
        new Set(f.v).size !== f.v.length ||
        !f.v.every(ok) ||
        f.uv.length !== f.v.length ||
        f.uv.some((u) => u.length !== 2 || !u.every(Number.isFinite)),
    ) ||
    g.loose.some((e) => !e.every(ok))
  )
    throw Error('Invalid polygon data')
}
const validV = (v: V) =>
  Array.isArray(v) && v.length === 3 && v.every(Number.isFinite)
export function readProject(text: string): Project {
  const p = JSON.parse(text) as Project
  if (Number(p.version) === 0) {
    p.version = 1
    p.view ??= blank().view
    p.clips ??= [clip()]
    for (const o of p.objects) {
      o.mods ??= []
      if (o.mesh) {
        o.mesh.loose ??= []
        o.mesh.seams ??= []
      }
    }
  }
  if (
    p.version !== 1 ||
    !Array.isArray(p.materials) ||
    !Array.isArray(p.clips) ||
    !Array.isArray(p.objects) ||
    !p.clips?.length ||
    !p.materials?.length ||
    !p.view ||
    !Number.isFinite(p.view.snap) ||
    p.view.snap <= 0 ||
    typeof p.name !== 'string'
  )
    throw Error('Unsupported or incomplete Vortex project')
  p.references ??= []
  validateReferences(p.references)
  const opacity = p.view.preferences?.meshOpacity
  if (
    opacity !== undefined &&
    (!Number.isFinite(opacity) || opacity < 0 || opacity > 1)
  )
    throw Error('Invalid mesh opacity')
  const camera = p.view.camera
  if (
    camera &&
    (!validV(camera.eye) ||
      !validV(camera.target) ||
      !(camera.zoom > 0) ||
      !Number.isFinite(camera.zoom))
  )
    throw Error('Invalid camera')
  const byId = new Map(p.objects.map((o) => [o.id, o]))
  if (byId.size !== p.objects.length) throw Error('Duplicate object IDs')
  for (const o of p.objects) {
    if (
      !validV(o.position) ||
      !validV(o.scale) ||
      !validV(o.rotation) ||
      typeof o.name !== 'string' ||
      typeof o.id !== 'string' ||
      !Array.isArray(o.mods)
    )
      throw Error('Invalid object')
    if (o.mesh) validate(o.mesh, p.materials.length)
    if (
      o.mods.some(
        (m) => !Number.isFinite(m.value) || ![0, 1, 2].includes(m.axis),
      )
    )
      throw Error('Invalid modifier')
    const seen = new Set([o.id])
    let parent = o.parent
    while (parent) {
      if (!byId.has(parent) || seen.has(parent))
        throw Error('Invalid hierarchy')
      seen.add(parent)
      parent = byId.get(parent)?.parent
    }
  }
  for (const m of p.materials)
    if (
      !/^#[a-f0-9]{6}$/i.test(m.color) ||
      (m.texture && !m.texture.startsWith('data:image/'))
    )
      throw Error('Invalid material')
  for (const c of p.clips)
    if (
      !(
        Number.isInteger(c.end) &&
        c.end >= 1 &&
        c.end <= 100000 &&
        c.fps > 0 &&
        Number.isFinite(c.fps)
      ) ||
      !Array.isArray(c.keys) ||
      c.keys.some(
        (k) =>
          !Number.isFinite(k.time) ||
          !validV(k.pose.position) ||
          !validV(k.pose.rotation) ||
          !validV(k.pose.scale),
      )
    )
      throw Error('Invalid animation')
  return p
}
