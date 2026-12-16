import * as T from 'three'
import {
  triangles,
  normal,
  type Mesh,
  type Project,
  type Obj,
  type V,
} from './model'
export function geometry(g: Mesh, smooth = false, bones: string[] = []) {
  const geo = new T.BufferGeometry(),
    positions: number[] = [],
    tex: number[] = [],
    colors: number[] = [],
    normals: number[] = [],
    indices: number[] = [],
    weights: number[] = [],
    polys: number[] = [],
    skin: number[] = []
  const sums = g.verts.map(() => new T.Vector3())
  if (smooth)
    for (const f of g.faces) {
      const n = normal(g, f.v)
      for (const i of f.v) sums[i].add(n)
    }
  const groups = new Map<number, number[]>()
  g.faces.forEach((f, i) => {
    if (!groups.has(f.m)) groups.set(f.m, [])
    groups.get(f.m)!.push(i)
  })
  for (const [m, faces] of groups) {
    const start = indices.length
    for (const fi of faces) {
      const f = g.faces[fi],
        n = normal(g, f.v),
        offset = positions.length / 3
      for (const [j, i] of f.v.entries()) {
        const v = g.verts[i]
        positions.push(...v.p)
        tex.push(...f.uv[j])
        colors.push(...new T.Color(v.color ?? '#ffffff').toArray())
        normals.push(...(smooth ? sums[i].clone().normalize() : n).toArray())
        if (bones.length) {
          const entries = Object.entries(v.weights ?? {})
            .filter(([id]) => bones.includes(id))
            .sort((a, b) => b[1] - a[1])
            .slice(0, 4)
          for (let k = 0; k < 4; k++) {
            skin.push(entries[k] ? bones.indexOf(entries[k][0]) : 0)
            weights.push(entries[k]?.[1] ?? 0)
          }
        }
      }
      for (const tri of triangles(g, f)) {
        indices.push(...tri.map((k) => k + offset))
        polys.push(fi)
      }
    }
    geo.addGroup(start, indices.length - start, m)
  }
  geo.setIndex(indices)
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(tex, 2))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  if (bones.length) {
    geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(skin, 4))
    geo.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
  }
  geo.userData.polys = polys
  return geo
}
export function applyTR(
  node: T.Object3D,
  t: Pick<Obj, 'position' | 'rotation' | 'scale'>,
) {
  node.position.set(...t.position)
  node.rotation.set(...(t.rotation.map(T.MathUtils.degToRad) as V))
  node.scale.set(...t.scale)
}
export function build(
  p: Project,
  shade = 'Material',
  xray = false,
  textures = true,
  onModifierError?: (message: string) => void,
) {
  const root = new T.Group(),
    nodes = new Map<string, T.Object3D>(),
    meshes = new Map<string, Mesh>()
  const mats = p.materials.map((m) => {
    const map =
      textures && m.texture
        ? new T.TextureLoader().load(m.texture, () =>
            window.dispatchEvent(new Event('texture-ready')),
          )
        : null
    if (map) {
      map.colorSpace = T.SRGBColorSpace
      map.magFilter = T.NearestFilter
      map.wrapS = map.wrapT = T.RepeatWrapping
    }
    return new T.MeshStandardMaterial({
      map,
      color: shade === 'Solid' ? '#b5bbc5' : m.color,
      vertexColors: true,
      metalness: m.metal,
      roughness: m.rough,
      side: T.DoubleSide,
      transparent: xray,
      opacity: xray ? 0.38 : 1,
      wireframe: shade === 'Wireframe',
    })
  })
  const bones = p.objects.filter((o) => o.bone).map((o) => o.id)
  for (const o of p.objects) {
    let g = o.mesh
    if (g && o.mods.length)
      try {
        g = evaluate(g, o.mods)
      } catch (e) {
        if (!onModifierError) throw e
        onModifierError(
          o.name +
            ' shows its base mesh. ' +
            (e instanceof Error ? e.message : String(e)),
        )
      }
    const skinned =
      bones.length &&
      g?.verts.some((v) => v.weights && Object.keys(v.weights).length)
    const n = o.bone
      ? new T.Bone()
      : g
        ? skinned
          ? new T.SkinnedMesh(geometry(g, o.smooth, bones), mats)
          : new T.Mesh(geometry(g, o.smooth), mats)
        : new T.Group()
    if (g) meshes.set(o.id, g)
    n.name = o.name
    n.userData.id = o.id
    n.visible = !o.hidden
    n.castShadow = true
    n.receiveShadow = true
    applyTR(n, o)
    nodes.set(o.id, n)
  }
  for (const o of p.objects)
    (nodes.get(o.parent!) ?? root).add(nodes.get(o.id)!)
  root.updateMatrixWorld(true)
  const skeleton = new T.Skeleton(bones.map((id) => nodes.get(id) as T.Bone))
  for (const n of nodes.values())
    if (n instanceof T.SkinnedMesh) {
      n.bind(skeleton)
      n.normalizeSkinWeights()
    }
  return { root, nodes, meshes, mats, skeleton }
}
import { evaluate } from './ops'
