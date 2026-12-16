import * as T from 'three'
import { character } from '../src/core/character'
import { build } from '../src/core/geometry'
import { edges, pair, vec } from '../src/core/model'
const scene = new T.Scene(),
  cam = new T.OrthographicCamera(-2.68, 2.68, 2.68, -2.68, 0.01, 100)
const p = character()
const { root, nodes } = build(p)
const renderer = new T.WebGLRenderer({
  alpha: true,
  antialias: true,
  preserveDrawingBuffer: true,
})
renderer.setSize(1640, 1640)
scene.add(root)
const light = (
  color: number,
  intensity: number,
  x: number,
  y: number,
  z: number,
) => {
  const d = new T.DirectionalLight(color, intensity)
  d.position.set(x, y, z)
  scene.add(d)
}
light(0xffefcf, 2.15, -3, 6, 4)
light(0xffe1b9, 1.85, 4, 6, 2)
light(0x61ffdc, 4.8, 3, 4, -5)
scene.add(new T.HemisphereLight(0xfff7ff, 0xbdcdec, 1.39))
const node = (n: string) => nodes.get(p.objects.find((o) => o.name === n)!.id)!
node('Head').rotation.set(0.055, -0.09, -0.065)
node('Arm.R').rotation.x = -0.22
node('Arm.L').rotation.x = 0.26
node('Leg.L').rotation.z = 0.08
node('Leg.R').rotation.z = -0.08
node('Tail').rotation.y = -0.13
cam.position.set(5.8, 4.4, 12)
cam.lookAt(0.1, 2.21, 0)
function render() {
  renderer.render(scene, cam)
  return renderer.domElement.toDataURL('image/png').split(',')[1]
}
const pose = render()
for (const o of p.objects) {
  const mesh = nodes.get(o.id)!
  if (!o.mesh || !(mesh instanceof T.Mesh)) continue
  const g = o.mesh
  mesh.material = new T.MeshBasicMaterial({
    color: 0x0f3736,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  })
  mesh.geometry.clearGroups()
  const geometry = new T.BufferGeometry().setFromPoints(
    [...edges(g).keys()].flatMap((e) => pair(e).map((i) => vec(g.verts[i].p))),
  )
  const line = new T.LineSegments(
    geometry,
    new T.LineBasicMaterial({ color: 0x76fdda }),
  )
  mesh.add(line)
}
const wire = render()
Object.assign(window, { renders: [pose, wire] })
renderer.dispose()
