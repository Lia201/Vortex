import { Vector3, Plane, Ray, Quaternion } from 'three'
import { choose } from './files'
import {
  get,
  edit,
  set,
  tell,
  camera,
  cameraState,
  mode,
  active,
} from './state'
import { uid, vec, world, empty, obj, vertex, face, normal } from './core/model'
import { snappedVertex, viewOf, type Reference } from './core/references'

export function patchReference(
  id: string,
  patch: Partial<Reference>,
  group = false,
) {
  edit(
    'Reference ' + id + ' ' + Object.keys(patch).join(','),
    (p) => {
      const r = p.references.find((a) => a.id === id)
      if (
        r &&
        (!r.locked ||
          Object.keys(patch).every((k) => ['hidden', 'locked'].includes(k)))
      )
        Object.assign(r, patch)
    },
    undefined,
    group,
  )
}
export function showView(view: Reference['view']) {
  if (view === 'All') return
  set({ ortho: true })
  camera(view)
}
async function decode(file: File) {
  if (!/\.(png|jpe?g|webp|bmp|gif)$/i.test(file.name))
    throw Error('Unsupported image')
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw Error('Image canvas unavailable')
    ctx.drawImage(bitmap, 0, 0)
    const image = canvas.toDataURL('image/png')
    if (!image.startsWith('data:image/png;base64,'))
      throw Error('Unable to decode this image size')
    return { image, aspect: bitmap.width / bitmap.height, name: file.name }
  } finally {
    bitmap.close()
  }
}
export async function addReferences(files?: File[]) {
  const selected =
    files ?? (await choose('.png,.jpg,.jpeg,.webp,.bmp,.gif', true))
  if (!selected.length) return
  const s = get(),
    list: Reference[] = [],
    failed: string[] = []
  const dir = cameraState
    ? vec(cameraState.eye).sub(vec(cameraState.target)).normalize()
    : new Vector3(0, 0, 1)
  const view = viewOf(dir, s.ortho) ?? 'All'
  for (const file of selected)
    try {
      const image = await decode(file)
      const target = cameraState
        ? vec(cameraState.target).applyQuaternion(viewQuaternion(dir).invert())
        : new Vector3()
      list.push({
        ...image,
        id: uid(),
        height: Math.min(5, 7 / image.aspect),
        angle: 0,
        opacity: 0.65,
        x: s.alignRefs ? 0 : target.x,
        y: s.alignRefs ? 0 : target.y,
        view,
        front: false,
        flipX: false,
        flipY: false,
        hidden: false,
        locked: false,
      })
    } catch {
      failed.push(file.name)
    }
  if (list.length) {
    edit('Add reference images', (p) => {
      p.references.push(...list)
    })
    set({ referencePanel: true, referenceId: list[0].id })
  }
  if (failed.length) tell('Could not open ' + failed.join(', '))
}
export function viewQuaternion(dir: Vector3) {
  const right = new Vector3(0, 1, 0).cross(dir)
  if (right.lengthSq() < 1e-12) right.set(1, 0, 0)
  right.normalize()
  return new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(right, dir.clone().cross(right), dir),
  )
}
import { Matrix4 } from 'three'
export function startTrace(newMesh = true) {
  let id = active()?.id
  if (newMesh || !active()?.mesh || active()?.locked) {
    const o = obj('Trace mesh', empty())
    id = o.id
    edit(
      'New trace mesh',
      (p) => {
        p.objects.push(o)
      },
      [o.id],
    )
  }
  mode('Edit')
  set({
    component: 'Vertex',
    tool: 'Place vertex',
    parts: [],
    ids: [id!],
    referencePanel: false,
  })
}
export function placeVertex(ray: Ray, normal: Vector3, radius: number) {
  const s = get(),
    o = active()
  if (!o?.mesh || o.locked) return tell('Select an unlocked mesh')
  const m = world(s.p, o),
    hit = ray.intersectPlane(
      new Plane().setFromNormalAndCoplanarPoint(
        normal,
        new Vector3().setFromMatrixPosition(m),
      ),
      new Vector3(),
    )
  if (!hit) return
  if (s.snap)
    hit.divideScalar(s.p.view.snap).round().multiplyScalar(s.p.view.snap)
  const { reuse, position } = snappedVertex(
    o.mesh,
    hit,
    m,
    radius,
    s.vertexSnap,
    s.edgeSnap,
  )
  let index = reuse
  if (reuse < 0)
    edit('Place vertex', (p) => {
      const g = p.objects.find((a) => a.id === o.id)!.mesh!
      index = vertex(g, position)
      if (s.axis >= 0 && Math.abs(position[s.axis]) > 0.00001) {
        const other = vec(position)
        other.setComponent(s.axis, -position[s.axis])
        vertex(g, other.toArray())
      }
    })
  set({ parts: [...new Set([...s.parts, String(index)])] })
}
export function finishTrace() {
  const o = active(),
    s = get()
  if (!o?.mesh || o.locked || s.component !== 'Vertex' || s.parts.length < 3)
    return tell('Select at least three vertices in order')
  const ids = s.parts.map(Number)
  if (
    ids.some((i) => !o.mesh!.verts[i]) ||
    normal(o.mesh, ids).lengthSq() < 0.001
  )
    return tell('Choose a non-degenerate polygon')
  const part = o.mesh.faces.length
  edit('Create face', (p) => {
    const g = p.objects.find((a) => a.id === o.id)!.mesh!
    face(g, ids, s.material)
    if (s.axis >= 0) {
      const mirrored = ids.map((i) => {
        const position = vec(g.verts[i].p)
        position.setComponent(s.axis, -position.getComponent(s.axis))
        return g.verts.findIndex((v) => vec(v.p).distanceTo(position) < 0.00001)
      })
      if (
        mirrored.every((i) => i >= 0) &&
        mirrored.some((i) => !ids.includes(i))
      )
        face(g, mirrored.reverse(), s.material)
    }
  })
  set({ tool: 'Select', component: 'Face', parts: [String(part)] })
}
