import { active, add, change, edit, get, mode, set, tell } from './state'
import { allParts, operate, ring, selected } from './core/ops'
import { append, empty, obj, vec, world, vertex, face } from './core/model'
import { primitive } from './core/shapes'
export function create(name: string, n = 12, size = 1) {
  const g = primitive(name, n)
  for (const f of g.faces) f.m = get().material
  for (const v of g.verts) v.p = vec(v.p).multiplyScalar(size).toArray()
  add(obj(name, g, [0, size / 2, 0]))
  mode('Object')
}
export function paint(id: string, fi: number, vi: number) {
  const { tool, material, brush, p } = get(),
    source = p.objects.find((o) => o.id === id)!.mesh!.faces[fi].m
  if (tool === 'Sample') {
    set({ material: source, tool: 'Brush' })
    return
  }
  change(
    'Paint',
    (o, p) => {
      const g = o.mesh!,
        point = vec(g.verts[vi].p)
      if (tool === 'Vertex paint') {
        for (const v of g.verts)
          if (vec(v.p).distanceTo(point) <= brush)
            v.color = p.materials[material].color
      } else
        for (const [i, f] of g.faces.entries())
          if (
            tool === 'Fill' ||
            (tool === 'Replace' && f.m === source) ||
            i === fi ||
            (brush &&
              f.v.some((v) => vec(g.verts[v].p).distanceTo(point) < brush))
          )
            f.m = material
    },
    id,
  )
}
export const operations = [
  'Extrude',
  'Inset',
  'Subdivide',
  'Bevel',
  'Loop cut',
  'Knife',
  'Merge',
  'Merge by distance',
  'Dissolve',
  'Bridge',
  'Fill',
  'Duplicate',
  'Separate',
  'Triangulate',
  'Flip normals',
  'Recalculate normals',
  'Delete',
]
export function meshAction(
  op: string,
  value = op === 'Merge by distance' ? 0.001 : 0.2,
) {
  const s = get(),
    o = active()
  if (!o?.mesh) return tell('Select a mesh')
  if (s.mode !== 'Edit') {
    mode('Edit')
    return tell('Select geometry in Edit mode')
  }
  let parts: string[] = s.parts
  if (op === 'Loop') {
    if (s.component === 'Edge' && s.parts.length)
      set({ parts: ring(o.mesh, s.parts[0]) })
    else tell('Select an edge')
    return
  }
  if (op === 'All' || op === 'Invert') {
    const all = allParts(o.mesh, s.component)
    set({ parts: op === 'All' ? all : all.filter((i) => !s.parts.includes(i)) })
    return
  }
  change(op, (o, p) => {
    const g = o.mesh!
    if (op === 'Separate') {
      if (s.component !== 'Face' || !s.parts.length)
        throw Error('Select faces to separate')
      const b = empty(),
        map = new Map(
          selected(g, 'Face', s.parts).map((i) => [
            i,
            vertex(b, g.verts[i].p, g.verts[i]),
          ]),
        )
      for (const i of s.parts) {
        const f = g.faces[+i]
        face(
          b,
          f.v.map((j) => map.get(j)!),
          f.m,
          f.uv,
        )
      }
      p.objects.push({
        ...o,
        ...obj(o.name + ' part', b, o.position, o.parent),
        scale: o.scale,
        rotation: o.rotation,
      })
      op = 'Delete'
    }
    parts = operate(g, op, s.component, s.parts, value, s.material, s.axis)
  })
  set({ parts })
}
export function join() {
  const s = get(),
    target = active()
  if (!target?.mesh || s.ids.length < 2)
    return tell('Select two or more mesh objects')
  edit(
    'Join',
    (p) => {
      const t = p.objects.find((o) => o.id === target.id)!,
        remove = new Set<string>()
      if (t.locked) throw Error('Locked mesh')
      for (const o of p.objects)
        if (s.ids.includes(o.id) && o !== t && o.mesh && !o.locked) {
          if (p.objects.some((a) => a.parent === o.id))
            throw Error('Unparent child objects before joining')
          append(t.mesh!, o.mesh, world(p, t).invert().multiply(world(p, o)))
          remove.add(o.id)
        }
      p.objects = p.objects.filter((o) => !remove.has(o.id))
    },
    [target.id],
  )
}
