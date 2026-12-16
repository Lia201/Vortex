import { nearestEdge } from './references'
import { Matrix4, Vector3 } from 'three'
import {
  append,
  edges,
  edge,
  empty,
  face,
  normal,
  pair,
  triangles,
  validate,
  vec,
  vertex,
  type Mesh,
  type Mod,
  type V,
  type Face,
  type UV,
} from './model'
export function selected(g: Mesh, c: string, parts: string[]) {
  return [
    ...new Set(
      parts.flatMap((i) =>
        c === 'Vertex' ? [+i] : c === 'Edge' ? pair(i) : (g.faces[+i]?.v ?? []),
      ),
    ),
  ].filter((i) => !!g.verts[i])
}
export function moveVertices(
  g: Mesh,
  indices: number[],
  m: Matrix4,
  axis = -1,
  radius = 0,
  snap = false,
  snapEdge = false,
) {
  const original = g.verts.map((v) => vec(v.p)),
    set = new Set(indices),
    map = new Map(
      original.map((v, i) => [
        v
          .toArray()
          .map((x) => x.toFixed(5))
          .join(),
        i,
      ]),
    )
  if ((snap || snapEdge) && indices.length) {
    const center = mean(g, indices).applyMatrix4(m)
    let distance = Infinity,
      closest: Vector3 | undefined
    original.forEach((v, i) => {
      if (snap && !set.has(i) && v.distanceTo(center) < distance) {
        distance = v.distanceTo(center)
        closest = v
      }
    })
    if (snapEdge) closest = nearestEdge(g, center, set, distance) ?? closest
    if (closest)
      m = new Matrix4()
        .makeTranslation(...closest.clone().sub(center).toArray())
        .multiply(m)
  }
  original.forEach((v, i) => {
    const w = set.has(i)
      ? 1
      : radius
        ? Math.max(
            0,
            1 -
              indices.reduce(
                (d, j) => Math.min(d, original[j].distanceTo(v)),
                Infinity,
              ) /
                radius,
          )
        : 0
    if (!w) return
    const p = v.clone().lerp(v.clone().applyMatrix4(m), w)
    if (axis >= 0) {
      const mirror = v.clone().setComponent(axis, -v.getComponent(axis) || 0),
        j = map.get(
          mirror
            .toArray()
            .map((x) => x.toFixed(5))
            .join(),
        )
      if (v.getComponent(axis) * p.getComponent(axis) <= 0)
        p.setComponent(axis, 0)
      if (j !== undefined && !set.has(j))
        g.verts[j].p = p
          .clone()
          .setComponent(axis, -p.getComponent(axis))
          .toArray()
    }
    g.verts[i].p = p.toArray()
  })
}
export function allParts(g: Mesh, c: string) {
  return c === 'Edge'
    ? [...edges(g).keys()]
    : (c === 'Vertex' ? g.verts : g.faces).map((_, i) => String(i))
}
function mean(g: Mesh, ids: number[]) {
  return ids
    .reduce((v, i) => v.add(vec(g.verts[i].p)), new Vector3())
    .divideScalar(ids.length || 1)
}
function remap(
  g: Mesh,
  removed: Set<number>,
  replace = new Map<number, number>(),
) {
  const map = new Map<number, number>()
  g.verts = g.verts.filter((_, i) => {
    if (removed.has(i)) return false
    map.set(i, map.size)
    return true
  })
  const to = (i: number) => map.get(replace.get(i) ?? i)
  for (const f of g.faces) {
    const v = f.v.map(to),
      keep = v.map((i, j) => i !== undefined && v.indexOf(i) === j)
    f.v = v.filter((_, j) => keep[j]) as number[]
    f.uv = f.uv.filter((_, j) => keep[j])
  }
  g.faces = g.faces.filter((f) => f.v.length >= 3)
  g.loose = g.loose
    .map((e) => e.map(to))
    .filter((e) => e.every((i) => i !== undefined) && e[0] !== e[1]) as [
    number,
    number,
  ][]
  g.seams = g.seams
    .map((k) => pair(k).map(to))
    .filter((e) => e.every((i) => i !== undefined))
    .map(([a, b]) => edge(a!, b!))
}
function weld(g: Mesh, ids: number[], d: number) {
  const rep = new Map<number, number>()
  for (const [k, i] of ids.entries())
    if (!rep.has(i))
      for (let j = k + 1; j < ids.length; j++)
        if (vec(g.verts[i].p).distanceTo(vec(g.verts[ids[j]].p)) <= d)
          rep.set(ids[j], i)
  remap(g, new Set(rep.keys()), rep)
}
export function ring(g: Mesh, first: string) {
  const map = edges(g),
    list = new Set([first])
  for (const k of list)
    for (const i of map.get(k) ?? []) {
      const v = g.faces[i].v
      if (v.length !== 4) continue
      const j = v.findIndex((a, t) => edge(a, v[(t + 1) % 4]) === k)
      list.add(edge(v[(j + 2) % 4], v[(j + 3) % 4]))
    }
  return [...list]
}
function split(g: Mesh, cuts: Set<string>, sub: Set<Face>, factor = 0.5) {
  const mids = new Map<string, number>()
  for (const k of cuts) {
    const [a, b] = pair(k)
    mids.set(
      k,
      vertex(g, vec(g.verts[a].p).lerp(vec(g.verts[b].p), factor).toArray()),
    )
  }
  const old = g.faces
  g.faces = []
  for (const f of old) {
    const v: number[] = [],
      uv: UV[] = [],
      cut: number[] = []
    f.v.forEach((a, i) => {
      const j = (i + 1) % f.v.length,
        b = f.v[j],
        mid = mids.get(edge(a, b))
      v.push(a)
      uv.push(f.uv[i])
      if (mid !== undefined) {
        cut.push(v.length)
        v.push(mid)
        const t = a < b ? factor : 1 - factor
        uv.push(f.uv[i].map((x, k) => x * (1 - t) + f.uv[j][k] * t) as UV)
      }
    })
    if (sub.has(f)) {
      const center = vertex(g, mean(g, f.v).toArray()),
        cu = f.uv.reduce(
          (u, p) => [u[0] + p[0] / f.v.length, u[1] + p[1] / f.v.length] as UV,
          [0, 0] as UV,
        )
      for (let i = 0; i < v.length; i += 2) {
        const prev = (i + v.length - 1) % v.length
        face(g, [v[i], v[i + 1], center, v[prev]], f.m, [
          uv[i],
          uv[i + 1],
          cu,
          uv[prev],
        ])
      }
    } else if (!sub.size && cut.length === 2) {
      const [a, b] = cut
      face(g, v.slice(a, b + 1), f.m, uv.slice(a, b + 1))
      face(g, [...v.slice(b), ...v.slice(0, a + 1)], f.m, [
        ...uv.slice(b),
        ...uv.slice(0, a + 1),
      ])
    } else g.faces.push({ ...f, v, uv })
  }
}
export function operate(
  g: Mesh,
  op: string,
  c: string,
  parts: string[],
  value = 0.2,
  material = 0,
  axis = -1,
): string[] {
  if (axis >= 0) {
    const key = (p: V) => p.map((x) => Math.round(x * 1e5)).join()
    const verts = new Map(g.verts.map((v, i) => [key(v.p), i]))
    const signature = (ids: number[]) => ids.sort((a, b) => a - b).join(',')
    const choices = new Map(
      allParts(g, c).map((k) => [signature(selected(g, c, [k])), k]),
    )
    const result = new Set(parts)
    for (const part of parts) {
      const ids = selected(g, c, [part]).map((i) => {
        const p = g.verts[i].p.slice() as V
        p[axis] *= -1
        return verts.get(key(p)) ?? -1
      })
      const k = choices.get(signature(ids))
      if (k !== undefined) result.add(k)
    }
    parts = [...result]
  }
  if ((op === 'Bevel' && !parts.length) || (op === 'Bevel' && c !== 'Edge'))
    throw Error('Select manifold edges')
  if (op === 'Knife' && parts.length < 2)
    throw Error('Select two edges of a face')
  if (op === 'Inset' && (value <= 0 || value >= 1))
    throw Error('Choose a fraction between zero and one')
  const ids = selected(g, c, parts),
    fs = c === 'Face' ? parts.map((k) => g.faces[+k]).filter(Boolean) : [],
    sel = new Set(fs)
  const es = c === 'Edge' ? parts : [],
    adj = edges(g)
  let next: string[] = []
  if (!ids.length && op !== 'Merge by distance' && op !== 'Recalculate normals')
    throw Error('Select geometry first')
  if (op === 'Delete') {
    g.faces = g.faces.filter(
      (f) =>
        !sel.has(f) &&
        !f.v.some((v, i) =>
          c === 'Vertex'
            ? ids.includes(v)
            : es.includes(edge(v, f.v[(i + 1) % f.v.length])),
        ),
    )
    g.loose = g.loose.filter(([a, b]) => !es.includes(edge(a, b)))
    remap(g, new Set(c === 'Vertex' ? ids : []))
  } else if (op === 'Merge' || op === 'Merge by distance') {
    if (op === 'Merge') {
      g.verts[ids[0]].p = mean(g, ids).toArray()
      weld(g, ids, Infinity)
    } else weld(g, ids.length ? ids : g.verts.map((_, i) => i), Math.abs(value))
  } else if (op === 'Fill') {
    if (ids.length < 3) throw Error('Select three or more vertices in order')
    const ordered = [ids[0]]
    while (ordered.length < ids.length) {
      const i = ids.find(
        (j) => !ordered.includes(j) && adj.has(edge(j, ordered.at(-1)!)),
      )
      ordered.push(i ?? ids.find((j) => !ordered.includes(j))!)
    }
    face(g, ordered, material)
  } else if (op === 'Dissolve' && c === 'Vertex') remap(g, new Set(ids))
  else if (op === 'Dissolve') {
    const keys = es.length
      ? es
      : [...adj]
          .filter(([, a]) => a.filter((i) => sel.has(g.faces[i])).length === 2)
          .map(([e]) => e)
    for (const k of keys) {
      const a = edges(g).get(k)
      if (a?.length !== 2) continue
      const [x, y] = a.map((i) => g.faces[i]),
        [i, j] = pair(k)
      function path(f: Face) {
        const t = f.v.findIndex(
          (a, b) => edge(a, f.v[(b + 1) % f.v.length]) === edge(i, j),
        )
        return [...f.v.slice(t + 1), ...f.v.slice(0, t + 1)]
      }
      const u = path(x),
        v = path(y)
      if (v[0] === u[0]) v.reverse()
      const merged = [...u, ...v.slice(1, -1)]
      if (new Set(merged).size !== merged.length) continue
      g.faces = g.faces.filter((f) => f !== x && f !== y)
      face(g, merged, x.m)
    }
  } else if (op === 'Loop cut' || op === 'Knife') {
    if (!es.length) throw Error('Select edges to cut')
    split(
      g,
      new Set(op === 'Knife' ? es : ring(g, es[0])),
      new Set(),
      op === 'Knife' ? Math.max(0.01, Math.min(0.99, value)) : 0.5,
    )
  } else if (op === 'Bridge') {
    const unused = new Set(es),
      loops: number[][] = []
    while (unused.size) {
      const k = [...unused][0]
      unused.delete(k)
      const path = pair(k) as number[]
      while (true) {
        const end = path.at(-1)!,
          next = [...unused].find((a) => pair(a).includes(end))
        if (!next) break
        unused.delete(next)
        path.push(pair(next).find((a) => a !== end)!)
      }
      loops.push(path)
    }
    const [a, b] = loops
    if (loops.length !== 2 || a.length !== b.length)
      throw Error('Select two equal edge loops')
    for (let i = 1; i < a.length; i++)
      face(g, [a[i - 1], a[i], b[i], b[i - 1]], material)
  } else if (op === 'Extrude' || op === 'Duplicate') {
    const copy = new Map<number, number>()
    const sums = new Map<number, Vector3>()
    for (const f of fs) {
      const n = normal(g, f.v)
      for (const i of f.v) {
        if (!sums.has(i)) sums.set(i, new Vector3())
        sums.get(i)!.add(n)
      }
    }
    for (const i of ids) {
      const n = (sums.get(i) ?? new Vector3()).normalize()
      if (!n.lengthSq()) n.y = 1
      const j = vertex(
        g,
        vec(g.verts[i].p).addScaledVector(n, value).toArray(),
        g.verts[i],
      )
      copy.set(i, j)
      if (c === 'Vertex') {
        if (op === 'Extrude') g.loose.push([i, j])
        next.push(String(j))
      }
    }
    for (const f of fs) {
      const v = f.v.map((i) => copy.get(i)!)
      if (op === 'Extrude') {
        f.v.forEach((a, i) => {
          const j = (i + 1) % v.length,
            b = f.v[j]
          if (
            adj.get(edge(a, b))!.filter((k) => sel.has(g.faces[k])).length === 1
          )
            face(g, [a, b, v[j], v[i]], f.m)
        })
        f.v = v
        next.push(String(g.faces.indexOf(f)))
      } else {
        next.push(String(g.faces.length))
        face(g, v, f.m, f.uv.slice())
      }
    }
    for (const k of es) {
      const [a, b] = pair(k),
        i = copy.get(a)!,
        j = copy.get(b)!
      if (op === 'Extrude') face(g, [a, b, j, i], material)
      else g.loose.push([i, j])
      next.push(edge(i, j))
    }
  } else if (op === 'Recalculate normals') {
    const center = mean(
      g,
      g.verts.map((_, i) => i),
    )
    for (const f of fs.length ? fs : g.faces)
      if (normal(g, f.v).dot(mean(g, f.v).sub(center)) < 0) {
        f.v.reverse()
        f.uv.reverse()
      }
  } else if (op === 'Bevel') {
    for (const k of es) {
      const sides = edges(g).get(k)
      if (sides?.length !== 2) throw Error('Choose a manifold edge')
      const [a, b] = pair(k),
        rows = sides.map((i) => {
          const f = g.faces[i]
          const row = [a, b].map((v) => {
            const t = f.v.indexOf(v),
              j = [
                f.v[(t + 1) % f.v.length],
                f.v[(t + f.v.length - 1) % f.v.length],
              ].find((x) => x !== a && x !== b)!
            const n = vertex(
              g,
              vec(g.verts[v].p)
                .lerp(vec(g.verts[j].p), Math.min(0.49, Math.abs(value)))
                .toArray(),
            )
            return n
          })
          f.v = f.v.map((i) => (i === a ? row[0] : i === b ? row[1] : i))
          return row
        })
      const [[u, v], [w, x]] = rows
      face(g, [u, v, x, w], material)
      face(g, [a, u, w], material)
      face(g, [b, x, v], material)
    }
  } else {
    if (!fs.length) throw Error('Select faces first')
    if (op === 'Subdivide') {
      const cuts = new Set<string>()
      fs.forEach((f) =>
        f.v.forEach((a, i) => cuts.add(edge(a, f.v[(i + 1) % f.v.length]))),
      )
      split(g, cuts, sel)
    }
    if (op === 'Inset')
      for (const f of fs) {
        const center = mean(g, f.v),
          v = f.v.map((i) =>
            vertex(g, vec(g.verts[i].p).lerp(center, value).toArray()),
          )
        f.v.forEach((a, i) => {
          const j = (i + 1) % v.length
          face(g, [a, f.v[j], v[j], v[i]], f.m)
        })
        f.v = v
        next.push(String(g.faces.indexOf(f)))
      }
    if (op === 'Flip normals')
      for (const f of fs) {
        f.v.reverse()
        f.uv.reverse()
      }
    if (op === 'Triangulate') {
      g.faces = g.faces.filter((f) => !sel.has(f))
      for (const f of fs)
        for (const t of triangles(g, f))
          face(
            g,
            t.map((i) => f.v[i]),
            f.m,
            t.map((i) => f.uv[i]),
          )
    }
    if (op === 'Assign') for (const f of fs) f.m = material
  }
  validate(g)
  return next
}
export const modifiers = [
  'Mirror',
  'Array',
  'Solidify',
  'Subdivision',
  'Decimate',
]
export function evaluate(base: Mesh, mods: Mod[]) {
  if (!mods.some((m) => m.enabled)) return base
  let g = JSON.parse(JSON.stringify(base)) as Mesh
  for (const { kind, axis, value, enabled } of mods) {
    if (!enabled) continue
    if (g.faces.length > 50000 && kind !== 'Decimate')
      throw Error(
        'Reduce the stack. This modifier takes at most 50,000 input faces.',
      )
    if (!g.faces.length && (kind === 'Subdivision' || kind === 'Solidify'))
      continue
    const m = new Matrix4()
    if (kind === 'Mirror' || kind === 'Array') {
      const v: V = kind === 'Mirror' ? [1, 1, 1] : [0, 0, 0]
      v[axis] = kind === 'Mirror' ? -1 : value
      const old = g
      g = empty()
      append(g, old)
      append(
        g,
        old,
        kind === 'Mirror' ? m.makeScale(...v) : m.makeTranslation(...v),
      )
      if (kind === 'Mirror')
        weld(
          g,
          g.verts
            .map((_, i) => i)
            .filter((i) => Math.abs(g.verts[i].p[axis]) < 0.00001),
          0.00001,
        )
    }
    if (kind === 'Subdivision')
      operate(g, 'Subdivide', 'Face', allParts(g, 'Face'))
    if (kind === 'Solidify') {
      const old = g
      g = empty()
      append(g, old)
      operate(g, 'Extrude', 'Face', allParts(g, 'Face'), value)
      const n = g.verts.length
      append(g, old)
      for (const f of g.faces.slice(-old.faces.length)) {
        f.v.reverse()
        f.uv.reverse()
      }
      const rep = new Map(old.verts.map((_, i) => [n + i, i]))
      remap(g, new Set(rep.keys()), rep)
    }
    if (kind === 'Decimate') {
      const map = new Map<string, number>(),
        rep = new Map<number, number>()
      g.verts.forEach((v, i) => {
        const k = v.p
          .map((x) => Math.round(x / Math.max(0.001, Math.abs(value))))
          .join()
        if (map.has(k)) rep.set(i, map.get(k)!)
        else map.set(k, i)
      })
      remap(g, new Set(rep.keys()), rep)
    }
  }
  return g
}
