import { IcosahedronGeometry, Matrix4, Vector3 } from 'three'
import { append, empty, face, vertex, type V, type Mesh } from './model'
export const shapes = [
  'Cube',
  'Plane',
  'Cylinder',
  'Cone',
  'UV Sphere',
  'Icosphere',
  'Capsule',
  'Torus',
  'Prism',
]
export type Ring = [y: number, rx: number, rz: number, x?: number, z?: number]
export function loft(rings: Ring[], n = 8, m = 0, offset = 0) {
  const g = empty()
  const rows = rings.map(([y, x, z, cx = 0, cz = 0]) =>
    Array.from({ length: x || z ? n : 1 }, (_, i) => {
      const a = ((i + offset) * 2 * Math.PI) / n
      return vertex(g, [cx + x * Math.sin(a), y, cz + z * Math.cos(a)])
    }),
  )
  rows.forEach((r, j) => {
    if (!j) {
      if (r.length > 1) face(g, r.slice().reverse(), m)
      return
    }
    const b = rows[j - 1]
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n
      const v = [
        b[i % b.length],
        b[k % b.length],
        r[k % r.length],
        r[i % r.length],
      ]
      const u = i / n,
        w = (i + 1) / n,
        l = (j - 1) / (rows.length - 1),
        h = j / (rows.length - 1)
      const tex: [
        [number, number],
        [number, number],
        [number, number],
        [number, number],
      ] = [
        [u, l],
        [w, l],
        [w, h],
        [u, h],
      ]
      face(
        g,
        [...new Set(v)],
        m,
        tex.filter((_, t) => v.indexOf(v[t]) === t),
      )
    }
    if (j === rows.length - 1 && r.length > 1) face(g, r.slice(), m)
  })
  return g
}
export function primitive(name: string, n = 12) {
  n = Math.max(3, Math.min(64, Math.floor(n)))
  if (name === 'Cube')
    return loft(
      [
        [-0.5, Math.SQRT1_2, Math.SQRT1_2],
        [0.5, Math.SQRT1_2, Math.SQRT1_2],
      ],
      4,
      0,
      0.5,
    )
  if (name === 'Plane') {
    const g = empty()
    face(
      g,
      (
        [
          [-0.5, 0, 0.5],
          [0.5, 0, 0.5],
          [0.5, 0, -0.5],
          [-0.5, 0, -0.5],
        ] as V[]
      ).map((p) => vertex(g, p)),
      0,
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    )
    return g
  }
  if (name === 'Icosphere') {
    const geo = new IcosahedronGeometry(0.5, Math.floor(n / 10)),
      g = empty(),
      map = new Map<string, number>(),
      p = geo.attributes.position
    for (let i = 0; i < p.count; i += 3)
      face(
        g,
        [i, i + 1, i + 2].map((j) => {
          const v: V = [p.getX(j), p.getY(j), p.getZ(j)]
          if (!map.has(v.join())) map.set(v.join(), vertex(g, v))
          return map.get(v.join())!
        }),
      )
    geo.dispose()
    return g
  }
  if (name === 'Torus') {
    const g = empty(),
      k = Math.max(4, Math.ceil(n / 2))
    for (let i = 0; i < n; i++)
      for (let j = 0; j < k; j++) {
        const a = (i * 2 * Math.PI) / n,
          b = (j * 2 * Math.PI) / k,
          r = 0.36 + 0.14 * Math.cos(b)
        vertex(g, [Math.sin(a) * r, 0.14 * Math.sin(b), Math.cos(a) * r])
      }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < k; j++) {
        const a = i * k,
          b = ((i + 1) % n) * k,
          l = (j + 1) % k
        face(g, [a + j, b + j, b + l, a + l])
      }
    return g
  }
  if (name === 'UV Sphere' || name === 'Capsule') {
    const k = 2 * Math.max(2, Math.round(n / 4)),
      h = name === 'Capsule' ? 0.35 : 0,
      rings: Ring[] = []
    for (let i = 0; i <= k; i++) {
      const a = Math.PI * (i / k - 0.5),
        r = i && i !== k ? 0.5 * Math.cos(a) : 0
      rings.push([0.5 * Math.sin(a) + (i <= k / 2 ? -h : h), r, r])
      if (i === k / 2 && h) rings.push([h, r, r])
    }
    return loft(rings, n)
  }
  return loft(
    [[-0.5, 0.5, 0.5], name === 'Cone' ? [0.5, 0, 0] : [0.5, 0.5, 0.5]],
    name === 'Prism' ? 3 : n,
  )
}
export function part(
  g: Mesh,
  b: Mesh,
  m: number,
  p: V,
  s: V = [1, 1, 1],
  z = 0,
  y = 0,
  x = 0,
) {
  append(
    g,
    b,
    new Matrix4()
      .makeTranslation(...p)
      .multiply(new Matrix4().makeRotationZ(z))
      .multiply(new Matrix4().makeRotationY(y))
      .multiply(new Matrix4().makeRotationX(x))
      .scale(new Vector3(...s)),
    m,
  )
}
