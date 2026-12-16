import * as T from 'three'
import { viewOf, type Reference } from './core/references'
export function referenceLayer(wake: () => void) {
  const planes = new Map<string, T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>>()
  const front = new T.Scene(),
    behind = new T.Scene(),
    geo = new T.PlaneGeometry()
  const loader = new T.TextureLoader()
  function remove(id: string) {
    const plane = planes.get(id)!
    plane.removeFromParent()
    plane.material.map?.dispose()
    plane.material.dispose()
    planes.delete(id)
  }
  function sync(refs: Reference[], cam: T.Camera, ortho: boolean) {
    const axis = viewOf(cam.getWorldDirection(new T.Vector3()).negate(), ortho)
    for (const [id, plane] of planes)
      if (!refs.some((r) => r.id === id && r.image === plane.userData.source))
        remove(id)
    refs.forEach((r, i) => {
      let plane = planes.get(r.id)
      if (!plane) {
        const tex = loader.load(r.image, wake)
        tex.colorSpace = T.SRGBColorSpace
        const mat = new T.MeshBasicMaterial({
          transparent: true,
          map: tex,
          depthTest: false,
          depthWrite: false,
          side: T.DoubleSide,
        })
        mat.forceSinglePass = true
        plane = new T.Mesh(geo, mat)
        plane.userData.source = r.image
        planes.set(r.id, plane)
      }
      const scene = r.front ? front : behind
      if (plane.parent !== scene) scene.add(plane)
      plane.visible =
        !r.hidden && r.opacity > 0 && (r.view === 'All' || r.view === axis)
      plane.position.set(r.x, r.y, 0).applyQuaternion(cam.quaternion)
      plane.quaternion.copy(cam.quaternion)
      plane.rotateZ(T.MathUtils.degToRad(r.angle))
      plane.scale.set(
        r.height * r.aspect * (r.flipX ? -1 : 1),
        r.height * (r.flipY ? -1 : 1),
        1,
      )
      plane.material.opacity = r.opacity
      plane.renderOrder = i
    })
    return axis
  }
  function render(renderer: T.WebGLRenderer, scene: T.Scene, cam: T.Camera) {
    renderer.autoClear = false
    renderer.clear()
    if (behind.children.length) renderer.render(behind, cam)
    renderer.render(scene, cam)
    if (front.children.length) renderer.render(front, cam)
    renderer.autoClear = true
  }
  return {
    sync,
    render,
    dispose() {
      for (const id of planes.keys()) remove(id)
      geo.dispose()
    },
  }
}
