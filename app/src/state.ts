import { create } from 'zustand'
import {
  enablePatches,
  produceWithPatches,
  applyPatches,
  type Patch,
} from 'immer'
import {
  obj,
  uid,
  descendants,
  reparent,
  world,
  transform,
  type Obj,
  type Project,
  type TR,
  type Clip,
  type V,
} from './core/model'
import { character } from './core/character'
enablePatches()
export const modes = ['Object', 'Edit', 'Paint', 'Rig', 'Animate'] as const
export type Mode = (typeof modes)[number]
export const components = ['Vertex', 'Edge', 'Face'] as const
export type Component = (typeof components)[number]
const project = character()
export let cameraState: Project['view']['camera']
export function rememberCamera(state: Project['view']['camera']) {
  cameraState = state
}
export function serialize() {
  const { p, snap, local, shade, meshOpacity } = get()
  return JSON.stringify({
    ...p,
    view: {
      ...p.view,
      camera: cameraState,
      preferences: { snap, local, shade, meshOpacity },
    },
  })
}
type State = {
  p: Project
  ids: string[]
  parts: string[]
  mode: Mode
  component: Component
  tool: string
  material: number
  dirty: boolean
  path: string
  notice: string
  frame: number
  clip: number
  playing: boolean
  loop: boolean
  local: boolean
  snap: boolean
  vertexSnap: boolean
  edgeSnap: boolean
  meshOpacity: number
  referenceId?: string
  referencePanel: boolean
  alignRefs: boolean
  shade: string
  xray: boolean
  ortho: boolean
  dialog: string
  brush: number
  axis: number
  falloff: number
  ghost: boolean
}
export const useStore = create<State>(() => ({
  p: project,
  ids: [project.objects[1].id],
  parts: [],
  mode: 'Object',
  component: 'Face',
  tool: 'Select',
  material: 0,
  dirty: false,
  path: '',
  notice: '',
  frame: 0,
  clip: 0,
  playing: false,
  loop: true,
  local: false,
  snap: false,
  vertexSnap: false,
  edgeSnap: false,
  meshOpacity: 1,
  referencePanel: false,
  alignRefs: false,
  shade: 'Material',
  xray: false,
  ortho: false,
  dialog: '',
  brush: 0,
  axis: -1,
  falloff: 0,
  ghost: false,
}))
export const get = useStore.getState,
  set = useStore.setState
export const active = (s = get()) =>
  s.p.objects.find((o) => o.id === s.ids.at(-1))
let timer: number
export function tell(notice: unknown) {
  set({ notice: String(notice instanceof Error ? notice.message : notice) })
  clearTimeout(timer)
  timer = window.setTimeout(() => set({ notice: '' }), 3400)
}
type Entry = {
  label: string
  forward: Patch[]
  back: Patch[]
  before: string[]
  after: string[]
  revision: number
  previous: number
}
const undoList: Entry[] = [],
  redoList: Entry[] = []
let revision = 0,
  serial = 0,
  saved = 0
export const currentRevision = () => revision
export function markSaved(rev: number, path: string) {
  saved = rev
  set({ dirty: revision !== saved, path })
}
export function reset(p: Project, path = '', recovered = false) {
  undoList.length = redoList.length = 0
  revision = ++serial
  saved = recovered ? -1 : revision
  cameraState = p.view.camera
  set({
    p,
    path,
    ortho: p.view.camera?.ortho ?? false,
    shade: p.view.preferences?.shade ?? 'Material',
    snap: p.view.preferences?.snap ?? false,
    local: p.view.preferences?.local ?? false,
    dirty: recovered,
    referenceId: p.references[0]?.id,
    referencePanel: !!p.references.length,
    meshOpacity: p.view.preferences?.meshOpacity ?? 1,
    ids: p.objects[0] ? [p.objects[0].id] : [],
    mode: 'Object',
    tool: 'Select',
    frame: 0,
    playing: false,
    clip: 0,
    material: 0,
    parts: [],
    dialog: '',
  })
  camera(p.view.camera ? 'Restore' : 'All')
}
export function edit(
  label: string,
  mutate: (p: Project) => void,
  ids?: string[],
  group = false,
) {
  try {
    const s = get(),
      [p, forward, back] = produceWithPatches(s.p, (d) => {
        mutate(d)
      })
    if (!forward.length) return
    const last = undoList.at(-1)
    if (
      group &&
      last?.label === label &&
      revision !== saved &&
      last.revision === revision
    ) {
      last.forward.push(...forward)
      last.back.unshift(...back)
      last.revision = ++serial
    } else
      undoList.push({
        label,
        forward,
        back,
        before: s.ids,
        after: ids ?? s.ids,
        previous: revision,
        revision: ++serial,
      })
    revision = serial
    if (undoList.length > 100) undoList.shift()
    redoList.length = 0
    set({ p, ids: ids ?? s.ids, dirty: true })
  } catch (e) {
    tell(e)
  }
}
export function history(redo = false) {
  const a = redo ? redoList : undoList,
    b = redo ? undoList : redoList,
    item = a.pop()
  if (!item) return
  const s = get(),
    p = applyPatches(s.p, redo ? item.forward : item.back)
  revision = redo ? item.revision : item.previous
  b.push(item)
  set({
    p,
    dirty: saved !== revision,
    ids: redo ? item.after : item.before,
    parts: [],
    material: Math.min(s.material, p.materials.length - 1),
    clip: Math.min(s.clip, p.clips.length - 1),
    playing: false,
  })
  tell((redo ? 'Redo ' : 'Undo ') + item.label)
}
export function change(
  label: string,
  fn: (o: Obj, p: Project) => void,
  id = get().ids.at(-1),
) {
  edit(label, (p) => {
    const o = p.objects.find((x) => x.id === id)
    if (!o || o.locked) throw Error('Select an unlocked object')
    fn(o, p)
  })
}
export function select(id?: string, multi = false) {
  const s = get(),
    ids = !id
      ? []
      : !multi
        ? [id]
        : s.ids.includes(id)
          ? s.ids.filter((i) => i !== id)
          : [...s.ids, id]
  const m = s.p.objects.find((o) => o.id === ids.at(-1))?.mesh?.faces[0]?.m
  set({
    ids,
    parts: [],
    material: s.mode === 'Paint' || m === undefined ? s.material : m,
  })
}
export function mode(mode: Mode) {
  set({
    mode,
    tool: mode === 'Paint' ? 'Brush' : 'Select',
    parts: [],
    playing: false,
  })
}
export function camera(name: string) {
  window.dispatchEvent(new CustomEvent('camera', { detail: name }))
}
export function add(o: Obj) {
  edit(
    'Add ' + o.name,
    (p) => {
      p.objects.push(o)
    },
    [o.id],
  )
  set({ parts: [] })
}
export function remove() {
  const { ids, p } = get(),
    all = descendants(p, ids)
  if (p.objects.some((o) => all.has(o.id) && o.locked))
    return tell('Unlock the selection first')
  edit(
    'Delete',
    (p) => {
      p.objects = p.objects.filter((o) => !all.has(o.id))
      for (const c of p.clips) c.keys = c.keys.filter((k) => !all.has(k.id))
      for (const o of p.objects)
        o.mesh?.verts.forEach((v) => {
          if (v.weights) for (const id of all) delete v.weights[id]
        })
    },
    [],
  )
  set({ parts: [] })
}
export function duplicate() {
  const { ids, p } = get(),
    all = descendants(p, ids),
    map = new Map([...all].map((i) => [i, uid()]))
  const copies = structuredClone(p.objects.filter((o) => all.has(o.id)))
  for (const o of copies) {
    o.id = map.get(o.id)!
    if (o.parent && all.has(o.parent)) o.parent = map.get(o.parent)
    else {
      o.name += ' copy'
      o.position[0] += 0.5
    }
    o.mesh?.verts.forEach((v) => {
      if (v.weights)
        v.weights = Object.fromEntries(
          Object.entries(v.weights).map(([k, w]) => [map.get(k) ?? k, w]),
        )
    })
  }
  edit(
    'Duplicate',
    (d) => {
      d.objects.push(...copies)
      d.clips.forEach((c) =>
        c.keys.push(
          ...c.keys
            .filter((k) => all.has(k.id))
            .map((k) => ({ ...k, id: map.get(k.id)! })),
        ),
      )
    },
    ids.map((id) => map.get(id)!),
  )
}
export function group() {
  const { ids } = get(),
    folder = obj('Group')
  edit(
    'Group',
    (p) => {
      p.objects.push(folder)
      for (const o of p.objects)
        if (ids.includes(o.id) && !o.locked) reparent(p, o, folder.id)
    },
    [folder.id],
  )
}
export const fields = ['position', 'rotation', 'scale'] as const
export function sample(o: Obj, c: Clip, t: number): TR {
  const keys = c.keys
    .filter((k) => k.id === o.id)
    .sort((a, b) => a.time - b.time)
  const a = keys.findLast((k) => k.time <= t) ?? keys[0],
    b = keys.find((k) => k.time >= t) ?? keys.at(-1)
  if (!a || !b)
    return { position: o.position, rotation: o.rotation, scale: o.scale }
  let f = (t - a.time) / (b.time - a.time || 1)
  if (c.smooth) f = f * f * (3 - 2 * f)
  const pose = {} as TR
  for (const k of fields)
    pose[k] = a.pose[k].map((v, i) => v + f * (b.pose[k][i] - v)) as V
  return pose
}
export function key(c: Clip, id: string, time: number, pose: TR) {
  c.keys = c.keys.filter((k) => k.time !== time || k.id !== id)
  c.keys.push({
    id,
    time,
    pose: {
      position: [...pose.position],
      rotation: [...pose.rotation],
      scale: [...pose.scale],
    },
  })
}
export function put(o: Obj, p: Project, tr: TR) {
  const s = get()
  if (s.mode === 'Animate') key(p.clips[s.clip], o.id, s.frame, tr)
  else
    Object.assign(o, {
      position: tr.position,
      rotation: tr.rotation,
      scale: tr.scale,
    })
}
export function pivot(center: boolean) {
  change('Set origin', (o, p) => {
    if (!o.mesh?.verts.length) return
    const old = world(p, o),
      offset = center
        ? o.mesh.verts.reduce(
            (v, a) => v.map((x, i) => x + a.p[i] / o.mesh!.verts.length) as V,
            [0, 0, 0] as V,
          )
        : ([0, 0, 0] as V)
    const m = old.clone()
    if (center)
      m.multiply(
        new (
          old.constructor as typeof import('three').Matrix4
        )().makeTranslation(...offset),
      )
    else m.setPosition(0, 0, 0)
    Object.assign(
      o,
      transform(
        world(
          p,
          p.objects.find((a) => a.id === o.parent),
        )
          .invert()
          .multiply(m),
      ),
    )
    const delta = m.invert().multiply(old)
    for (const v of o.mesh.verts)
      v.p = new Vector3(...v.p).applyMatrix4(delta).toArray()
    for (const child of p.objects)
      if (child.parent === o.id)
        Object.assign(child, transform(delta.clone().multiply(matrix(child))))
  })
}
import { Vector3 } from 'three'
import { matrix } from './core/model'
