import * as T from 'three'
import {
  blank,
  empty,
  face,
  mat,
  obj,
  rad,
  transform,
  vertex,
  type V,
  type UV,
  clip,
} from './core/model'
import { build } from './core/geometry'
import { get, reset, sample, tell } from './state'
import { choose, download } from './files'
export const options = {
  selection: false,
  scale: 1,
  zUp: false,
  modifiers: true,
  textures: true,
  bones: true,
  animation: true,
}
export async function exportModel(format: string, cfg = options) {
  const s = get(),
    p = structuredClone(s.p)
  if (!cfg.modifiers) p.objects.forEach((o) => (o.mods = []))
  if (!cfg.bones) p.objects.forEach((o) => (o.bone = false))
  const { nodes, root, mats, skeleton } = build(
    p,
    'Material',
    false,
    cfg.textures,
  )
  try {
    if (cfg.selection) {
      if (!s.ids.length) throw Error('Select objects to export')
      for (const [id, n] of nodes)
        if (n instanceof T.Mesh && !s.ids.includes(id)) {
          let x = n.parent
          while (x && !s.ids.includes(x.userData.id)) x = x.parent
          if (!x) n.visible = false
        }
    }
    root.scale.setScalar(cfg.scale)
    if (cfg.zUp) root.rotation.x = Math.PI / 2
    root.updateMatrixWorld(true)
    const animations: T.AnimationClip[] = []
    if (cfg.animation)
      for (const c of p.clips) {
        const tracks: T.KeyframeTrack[] = []
        for (const o of p.objects) {
          const keys = c.keys
            .filter((k) => k.id === o.id)
            .sort((a, b) => a.time - b.time)
          if (!keys.length) continue
          const times = c.smooth
            ? Array.from({ length: c.end + 1 }, (_, i) => i)
            : [...new Set([0, ...keys.map((k) => k.time), c.end])].sort(
                (a, b) => a - b,
              )
          const poses = times.map((t) => sample(o, c, t)),
            sec = times.map((t) => t / c.fps),
            prefix = nodes.get(o.id)!.uuid + '.'
          tracks.push(
            new T.VectorKeyframeTrack(
              prefix + 'position',
              sec,
              poses.flatMap((t) => t.position),
            ),
            new T.VectorKeyframeTrack(
              prefix + 'scale',
              sec,
              poses.flatMap((t) => t.scale),
            ),
            new T.QuaternionKeyframeTrack(
              prefix + 'quaternion',
              sec,
              poses.flatMap((t) =>
                new T.Quaternion()
                  .setFromEuler(
                    new T.Euler(...(t.rotation.map((x) => x * rad) as V)),
                  )
                  .toArray(),
              ),
            ),
          )
        }
        if (tracks.length)
          animations.push(new T.AnimationClip(c.name, c.end / c.fps, tracks))
      }
    let data: string | ArrayBuffer
    if (format === 'obj') {
      const { OBJExporter } =
        await import('three/examples/jsm/exporters/OBJExporter.js')
      for (const n of nodes.values()) if (!n.visible) n.removeFromParent()
      data = new OBJExporter().parse(root)
    } else {
      for (const m of mats)
        if (m.map) {
          for (let i = 0; !m.map.image && i < 200; i++)
            await new Promise((r) => setTimeout(r, 10))
          if (!m.map.image) throw Error('Could not load texture')
        }
      const { GLTFExporter } =
        await import('three/examples/jsm/exporters/GLTFExporter.js')
      const result = await new GLTFExporter().parseAsync(root, {
        binary: format === 'glb',
        animations,
        trs: true,
      })
      data = result instanceof ArrayBuffer ? result : JSON.stringify(result)
    }
    if (await download(p.name + '.' + format, data))
      tell('Exported ' + format.toUpperCase())
  } finally {
    for (const m of mats) {
      m.map?.dispose()
      m.dispose()
    }
    nodes.forEach((n) => {
      if (n instanceof T.Mesh) n.geometry.dispose()
    })
    skeleton.dispose()
  }
}
export async function importModel() {
  const files = await choose('.glb,.gltf,.obj,.bin,.png,.jpg,.webp', true),
    file = files.find((f) => /\.(glb|gltf|obj)$/i.test(f.name))
  if (!file) return
  const urls = new Map(files.map((f) => [f.name, URL.createObjectURL(f)]))
  const manager = new T.LoadingManager()
  manager.setURLModifier((url) => {
    if (/^(data|blob):/.test(url)) return url
    const path = decodeURIComponent(url.split('/').pop()!)
    if (!urls.has(path)) throw Error('Select companion file ' + path)
    return urls.get(path)!
  })
  try {
    let root: T.Object3D,
      animations: T.AnimationClip[] = []
    if (/\.obj$/i.test(file.name)) {
      const { OBJLoader } =
        await import('three/examples/jsm/loaders/OBJLoader.js')
      root = new OBJLoader(manager).parse(await file.text())
    } else {
      const { GLTFLoader } =
        await import('three/examples/jsm/loaders/GLTFLoader.js')
      const gltf = await new GLTFLoader(manager).parseAsync(
        await file.arrayBuffer(),
        '',
      )
      root = gltf.scene
      animations = gltf.animations
    }
    const p = blank(file.name.replace(/\.[^.]+$/, '')),
      ids = new Map<T.Object3D, string>(),
      materials = new Map<T.Material, number>()
    root.traverse((n) => {
      const o = obj(
        n.name || n.type,
        undefined,
        undefined,
        n.parent ? ids.get(n.parent) : undefined,
      )
      n.updateMatrix()
      Object.assign(o, transform(n.matrix))
      o.bone = n instanceof T.Bone
      ids.set(n, o.id)
      p.objects.push(o)
    })
    root.traverse((n) => {
      if (!(n instanceof T.Mesh)) return
      const o = p.objects.find((o) => o.id === ids.get(n))!,
        geo = n.geometry as T.BufferGeometry,
        g = empty()
      o.mesh = g
      const { position, uv, skinIndex, skinWeight, color } = geo.attributes
      const map = (Array.isArray(n.material) ? n.material : [n.material]).map(
        (m: T.MeshStandardMaterial) => {
          if (!materials.has(m)) {
            const a = mat(
              m.name || 'Imported ' + p.materials.length,
              '#' + (m.color?.getHexString() ?? 'cccccc'),
            )
            a.rough = m.roughness ?? 0.8
            a.metal = m.metalness ?? 0
            if (m.map?.image) {
              const img = m.map.image as HTMLImageElement,
                canvas = document.createElement('canvas')
              canvas.width = img.width
              canvas.height = img.height
              canvas.getContext('2d')!.drawImage(img, 0, 0)
              a.texture = canvas.toDataURL()
            }
            materials.set(m, p.materials.push(a) - 1)
          }
          return materials.get(m)!
        },
      )
      const used = geo.index ? new Set(geo.index.array) : null,
        remap = new Map<number, number>()
      for (let i = 0; i < position.count; i++) {
        if (used && !used.has(i)) continue
        const j = vertex(g, [
            position.getX(i),
            position.getY(i),
            position.getZ(i),
          ]),
          v = g.verts[j]
        remap.set(i, j)
        if (color)
          v.color =
            '#' +
            new T.Color(
              color.getX(i),
              color.getY(i),
              color.getZ(i),
            ).getHexString()
        if (n instanceof T.SkinnedMesh && skinIndex && skinWeight) {
          v.weights = {}
          for (let k = 0; k < 4; k++) {
            const bone = ids.get(
                n.skeleton.bones[skinIndex.getComponent(i, k)],
              ),
              w = skinWeight.getComponent(i, k)
            if (bone && w) v.weights[bone] = w
          }
        }
      }
      for (let i = 0; i < (geo.index?.count ?? position.count); i += 3) {
        const v = [i, i + 1, i + 2].map((j) => geo.index?.getX(j) ?? j),
          group = geo.groups.find((t) => i >= t.start && i < t.start + t.count)
        face(
          g,
          v.map((i) => remap.get(i)!),
          map[group?.materialIndex ?? 0] ?? 0,
          uv ? v.map((j) => [uv.getX(j), 1 - uv.getY(j)] as UV) : undefined,
        )
      }
    })
    if (!p.objects.some((o) => o.mesh))
      throw Error('No triangle meshes in file')
    if (animations.length) {
      p.clips = []
      for (const a of animations) {
        const c = clip(a.name || 'Action')
        c.end = Math.max(1, Math.round(a.duration * c.fps))
        const mixer = new T.AnimationMixer(root),
          action = mixer.clipAction(a)
        action.setLoop(T.LoopOnce, 1)
        action.clampWhenFinished = true
        action.play()
        const tracked = new Set(
          a.tracks.map((t) =>
            T.PropertyBinding.findNode(
              root,
              T.PropertyBinding.parseTrackName(t.name).nodeName!,
            ),
          ),
        )
        for (let i = 0; i <= c.end; i++) {
          mixer.setTime(i / c.fps)
          for (const n of tracked)
            if (n instanceof T.Object3D && ids.has(n)) {
              n.updateMatrix()
              c.keys.push({
                time: i,
                id: ids.get(n)!,
                pose: transform(n.matrix),
              })
            }
        }
        mixer.stopAllAction()
        p.clips.push(c)
      }
    }
    if (!get().dirty || confirm('Replace the current unsaved project?'))
      reset(p, '', true)
  } finally {
    urls.forEach((url) => URL.revokeObjectURL(url))
  }
}
