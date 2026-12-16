import {
  active,
  edit,
  get,
  mode,
  set,
  tell,
  change,
  key,
  sample,
} from './state'
import {
  clip,
  descendants,
  obj,
  vec,
  world,
  type Project,
  type TR,
  type V,
} from './core/model'
import { Vector3, Quaternion, Euler } from 'three'
export function autoRig() {
  const s = get(),
    a = active()
  if (!a) return tell('Select the root of a character')
  let root = a
  while (root.parent) root = s.p.objects.find((o) => o.id === root.parent)!
  const all = descendants(s.p, [root.id])
  let id = ''
  edit('Automatic rig', (p) => {
    const parts = p.objects.filter((o) => all.has(o.id) && o.mesh)
    if (!parts.length) throw Error('Select a character')
    const base = obj(
      'Hips',
      undefined,
      [0, 0, 0],
      root.mesh ? root.parent : root.id,
    )
    base.bone = true
    id = base.id
    p.objects.push(base)
    const torso = obj(
      'Spine',
      undefined,
      [0, parts.find((o) => o.name === 'Torso')?.position[1] ?? 1, 0],
      base.id,
    )
    torso.bone = true
    p.objects.push(torso)
    for (const o of parts) {
      const parent = /Leg|Tail/.test(o.name) ? base : torso
      const pos = new Vector3()
        .setFromMatrixPosition(world(p, o))
        .applyMatrix4(world(p, parent).invert())
        .toArray()
      const b = obj('Bone ' + o.name, undefined, pos, parent.id)
      b.bone = true
      p.objects.push(b)
      for (const v of o.mesh!.verts) v.weights = { [b.id]: 1 }
    }
  })
  if (id) {
    mode('Rig')
    set({ ids: [id] })
  }
}
export function addBone() {
  const a = active(),
    b = obj('Bone', undefined, [0, 0.65, 0], a?.bone ? a.id : undefined)
  b.bone = true
  edit(
    'Create bone',
    (p) => {
      p.objects.push(b)
    },
    [b.id],
  )
}
export function normalize(weights: Record<string, number>) {
  const sum = Object.values(weights).reduce((a, b) => a + b, 0)
  if (sum) for (const id in weights) weights[id] /= sum
  return weights
}
export function bind() {
  const s = get(),
    bones = s.p.objects.filter((o) => o.bone)
  if (!bones.length) throw Error('Create bones first')
  change('Automatic weights', (o, p) => {
    if (!o.mesh) throw Error('Select the mesh to skin')
    const m = world(p, o),
      positions = bones.map((b) =>
        new Vector3().setFromMatrixPosition(world(p, b)),
      )
    for (const v of o.mesh.verts) {
      const x = vec(v.p).applyMatrix4(m),
        pairs = bones
          .map(
            (b, i) =>
              [b.id, 1 / (0.001 + positions[i].distanceToSquared(x))] as const,
          )
          .sort((a, b) => b[1] - a[1])
          .slice(0, 4)
      v.weights = normalize(Object.fromEntries(pairs))
    }
  })
}
export const presets = ['Idle', 'Walk', 'Run', 'Jump', 'Crouch']
export function preset(name: string) {
  const s = get(),
    c = clip(name)
  c.end = name === 'Run' ? 16 : 32
  c.smooth = true
  const bones = s.p.objects.some((o) => o.bone)
  for (const o of s.p.objects) {
    if (!!o.bone !== bones) continue
    for (let i = 0; i <= 4; i++) {
      const tr = structuredClone(sample(o, clip(), 0)),
        n = Math.sin((i * Math.PI) / 2),
        d = o.name.endsWith('L') ? 1 : -1
      if (name === 'Idle') {
        if (o.name.includes('Head')) tr.rotation[1] += n * 9
        else if (o.name.includes('Torso') || o.name === 'Spine')
          tr.position[1] += n * 0.055
        else continue
      } else if (name === 'Jump' || name === 'Crouch') {
        if (o.name === 'Hips' || (!bones && !o.parent))
          tr.position[1] +=
            (name === 'Jump' ? 0.87 : -0.31) * Math.sin((i * Math.PI) / 4)
        else if (o.name.includes('Arm'))
          tr.rotation[2] += d * 57 * Math.sin((i * Math.PI) / 4)
        else continue
      } else if (/Arm|Leg/.test(o.name))
        tr.rotation[0] +=
          d *
          n *
          (name === 'Walk' ? 26 : 51) *
          (o.name.includes('Arm') ? -1 : 1)
      else continue
      key(c, o.id, Math.round((c.end * i) / 4), tr)
    }
  }
  if (!c.keys.length) throw Error('Select a compatible character project')
  edit('Animation preset', (p) => {
    p.clips.push(c)
  })
  mode('Animate')
  set({ clip: s.p.clips.length, frame: 0 })
}
let copied: TR | undefined
export function pose(action: string) {
  const s = get(),
    o = active()
  if (!o) return
  const tr = sample(o, s.p.clips[s.clip], s.frame)
  if (action === 'Copy') {
    copied = structuredClone(tr)
    return
  }
  edit(action + ' pose', (p) => {
    const c = p.clips[s.clip]
    if (action === 'Delete') {
      c.keys = c.keys.filter((k) => !s.ids.includes(k.id) || k.time !== s.frame)
      return
    }
    if (action === 'Paste' && !copied) throw Error('Copy a pose first')
    key(
      c,
      o.id,
      action === 'Duplicate' ? Math.min(c.end, s.frame + 1) : s.frame,
      action === 'Reset' ? o : action === 'Paste' ? copied! : tr,
    )
  })
  mode('Animate')
}
export function mirrorBone() {
  const b = active()
  if (!b?.bone) throw Error('Select a bone')
  const copy = obj(
    b.name.endsWith('.L') ? b.name.slice(0, -2) + '.R' : b.name + '.L',
    undefined,
    [-b.position[0], b.position[1], b.position[2]],
    b.parent,
  )
  copy.bone = true
  copy.rotation = [b.rotation[0], -b.rotation[1], -b.rotation[2]]
  edit(
    'Mirror bone',
    (p) => {
      p.objects.push(copy)
      for (const o of p.objects) {
        if (!o.mesh) continue
        const m = world(p, o)
        const hash = (v: Vector3) =>
          v
            .toArray()
            .map((x) => Math.round(x * 1e4))
            .join()
        const index = new Map(
          o.mesh.verts.map((v) => [hash(vec(v.p).applyMatrix4(m)), v]),
        )
        for (const v of o.mesh.verts) {
          const w = v.weights?.[b.id]
          if (!w) continue
          const x = vec(v.p).applyMatrix4(m)
          x.x *= -1
          const mirrored = index.get(hash(x))
          if (mirrored)
            mirrored.weights = normalize({ ...mirrored.weights, [copy.id]: w })
        }
      }
    },
    [copy.id],
  )
}
export function solveIK(target: V) {
  const s = get(),
    o = active()
  if (!o?.bone) throw Error('Select an end bone')
  const p = structuredClone(s.p),
    c = p.clips[s.clip],
    end = p.objects.find((a) => a.id === o.id)!
  for (const b of p.objects) Object.assign(b, sample(b, c, s.frame))
  const chain: Project['objects'] = []
  let joint = p.objects.find((b) => b.id === end.parent)
  while (joint?.bone && chain.length < 3) {
    chain.push(joint)
    const id = joint.parent
    joint = p.objects.find((b) => b.id === id)
  }
  if (!chain.length) throw Error('The selected bone needs a parent bone')
  for (let i = 0; i < 10; i++)
    for (const joint of chain) {
      const inverse = world(p, joint).invert(),
        current = new Vector3()
          .setFromMatrixPosition(world(p, end))
          .applyMatrix4(inverse)
      const goal = vec(target).applyMatrix4(inverse)
      if (current.lengthSq() < 1e-9 || goal.lengthSq() < 1e-9) continue
      const delta = new Quaternion().setFromUnitVectors(
          current.normalize(),
          goal.normalize(),
        ),
        r = new Euler().setFromQuaternion(
          new Quaternion()
            .setFromEuler(
              new Euler(
                ...(joint.rotation.map((n) => (n * Math.PI) / 180) as V),
              ),
            )
            .multiply(delta),
        )
      joint.rotation = [
        (r.x * 180) / Math.PI,
        (r.y * 180) / Math.PI,
        (r.z * 180) / Math.PI,
      ]
    }
  edit('IK pose', (project) => {
    for (const b of chain) key(project.clips[s.clip], b.id, s.frame, b)
  })
  mode('Animate')
}
