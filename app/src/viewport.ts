import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'
import {
  rememberCamera,
  active,
  edit,
  get,
  select,
  set,
  useStore,
  put,
  sample,
} from './state'
import { build, applyTR } from './core/geometry'
import { transform, vec, edges, pair, descendants, type V } from './core/model'
import { referenceLayer } from './referenceLayer'
import { patchReference, placeVertex } from './references'
import { views, type View, type Reference } from './core/references'
export function mount(host: HTMLElement) {
  const scene = new T.Scene(),
    renderer = new T.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    })
  const guides = referenceLayer(() => {
    invalid = true
  })
  const canvas = renderer.domElement
  host.prepend(canvas)
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const persp = new T.PerspectiveCamera(32, 1, 0.02, 1500),
    ortho = new T.OrthographicCamera(-4, 4, 4, -4, 0.01, 1500)
  let cam: T.PerspectiveCamera | T.OrthographicCamera = persp
  cam.position.set(4.4, 4.23, 10)
  const orbit = new OrbitControls<T.Camera>(cam, canvas)
  orbit.target.set(0, 2.22, 0)
  orbit.enableDamping = true
  orbit.dampingFactor = 0.19
  orbit.minDistance = 0.1
  orbit.maxDistance = 400
  orbit.mouseButtons.LEFT = null
  orbit.mouseButtons.RIGHT = T.MOUSE.ROTATE
  orbit.mouseButtons.MIDDLE = T.MOUSE.PAN
  const gizmo = new TransformControls(cam, canvas),
    helper = gizmo.getHelper()
  gizmo.setSize(0.8)
  scene.add(helper)
  const light = new T.DirectionalLight(0xffecd4, 2.12)
  light.position.set(4, 8, 5)
  light.castShadow = true
  light.shadow.mapSize.set(2048, 2048)
  light.shadow.normalBias = 0.012
  light.shadow.bias = -0.00025
  Object.assign(light.shadow.camera, { left: -5, bottom: -5, right: 5, top: 5 })
  const rim = new T.DirectionalLight(0xffead5, 2.54)
  rim.position.set(-4, 5, -4)
  scene.add(new T.HemisphereLight(0xfff9f2, 0xc1cced, 1.58), light, rim)
  const floor = new T.Mesh(
    new T.PlaneGeometry(300, 300),
    new T.ShadowMaterial({
      opacity: 0.29,
      transparent: true,
      depthWrite: false,
    }),
  )
  floor.receiveShadow = true
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.012
  scene.add(floor)
  function fade(mat: T.LineBasicMaterial) {
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>
gl_FragColor.a *= 1.0 - smoothstep(9.0, 26.0, gl_FragCoord.z/gl_FragCoord.w);`,
      )
    }
  }
  const grid = new T.GridHelper(220, 220, 0x737985, 0x777f8b)
  grid.material.transparent = true
  grid.material.opacity = 0.22
  fade(grid.material)
  scene.add(grid)
  const axes = new T.Group()
  for (const [x, z, color] of [
    [200, 0, 0xd76869],
    [0, 200, 0x629bdf],
  ])
    axes.add(
      new T.Line(
        new T.BufferGeometry().setFromPoints([
          new T.Vector3(-x, 0.003, -z),
          new T.Vector3(x, 0.003, z),
        ]),
        new T.LineBasicMaterial({ color, transparent: true, opacity: 0.57 }),
      ),
    )
  scene.add(axes)
  axes.children.forEach((l) =>
    fade((l as T.Line).material as T.LineBasicMaterial),
  )
  const mask = new T.WebGLRenderTarget(1, 1, { samples: 2 }),
    silhouette = new T.MeshBasicMaterial({ side: T.DoubleSide }),
    quadScene = new T.Scene(),
    quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const outline = new T.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      source: { value: mask.texture },
      pixel: { value: new T.Vector2() },
    },
    vertexShader:
      'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 v;uniform sampler2D source;uniform vec2 pixel;
void main(){float a=texture2D(source,v).a;float b=0.;
for(int i=0;i<8;i++){float t=float(i)*0.785398;b=max(b,texture2D(source,v+pixel*vec2(cos(t),sin(t))).a);}
gl_FragColor=vec4(.33,.94,.79,(b-a)*.96);}`,
  })
  quadScene.add(new T.Mesh(new T.PlaneGeometry(2, 2), outline))
  function drawOutline() {
    const s = get()
    if (!s.ids.length || s.mode !== 'Object') return
    const ids = descendants(s.p, s.ids),
      prev = new Map<T.Object3D, boolean>()
    for (const n of model.nodes.values())
      if (n instanceof T.Mesh && !ids.has(n.userData.id)) {
        prev.set(n, n.visible)
        n.visible = false
      }
    const tmp = new T.Scene()
    tmp.overrideMaterial = silhouette
    tmp.children = [model.root]
    renderer.setRenderTarget(mask)
    renderer.render(tmp, cam)
    renderer.setRenderTarget(null)
    prev.forEach((v, n) => (n.visible = v))
    renderer.autoClear = false
    renderer.render(quadScene, quadCam)
    renderer.autoClear = true
  }
  const overlay = new T.Group(),
    pivot = new T.Object3D()
  scene.add(overlay, pivot)
  let model: ReturnType<typeof build>,
    invalid = true
  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    mask.setSize(canvas.width, canvas.height)
    outline.uniforms.pixel.value.set(1.45 / w, 1.45 / h)
    persp.aspect = w / h
    ortho.left = (-ortho.top * w) / h
    ortho.right = -ortho.left
    cam.updateProjectionMatrix()
    invalid = true
  }
  const ro = new ResizeObserver(resize)
  ro.observe(host)
  resize()
  function dispose(group: T.Object3D) {
    group.traverse((n) => {
      n.userData.cleanup?.()
      if (n instanceof T.Mesh || n instanceof T.Line || n instanceof T.Points) {
        n.geometry.dispose()
        if (!Array.isArray(n.material)) n.material.dispose()
      }
    })
  }
  function rebuild() {
    overlay.visible = true
    if (model) {
      scene.remove(model.root)
      dispose(model.root)
      model.mats.forEach((m) => {
        m.map?.dispose()
        m.dispose()
      })
      model.skeleton.dispose()
    }
    const s = get()
    model = build(s.p, s.shade, s.xray, true, (message) =>
      queueMicrotask(() => tell(message)),
    )
    scene.add(model.root)
    for (const m of model.mats)
      if (m.map)
        m.map.onUpdate = () => {
          invalid = true
        }
    grid.visible = s.p.view.grid
    axes.visible = s.p.view.axes
    floor.visible = s.shade !== 'Wireframe'
    refresh()
  }
  function poses() {
    const s = get()
    for (const o of s.p.objects)
      applyTR(
        model.nodes.get(o.id)!,
        s.mode === 'Animate' ? sample(o, s.p.clips[s.clip], s.frame) : o,
      )
    model.root.updateMatrixWorld(true)
    invalid = true
  }
  function refresh() {
    poses()
    dispose(overlay)
    overlay.clear()
    gizmo.detach()
    const s = get(),
      o = active(),
      node = o && model.nodes.get(o.id)
    if (s.ghost && s.mode === 'Animate' && !s.playing && s.frame > 0) {
      const c = s.p.clips[s.clip],
        ghost = build(s.p, 'Solid', true, false, () => {})
      ghost.mats.forEach((m) => {
        m.color.set(0x53e7ca)
        m.opacity = 0.16
        m.depthWrite = false
      })
      for (const a of s.p.objects)
        applyTR(ghost.nodes.get(a.id)!, sample(a, c, Math.max(0, s.frame - 4)))
      ghost.root.userData.cleanup = () => {
        ghost.mats.forEach((m) => m.dispose())
        ghost.skeleton.dispose()
      }
      overlay.add(ghost.root)
    }
    if (s.mode === 'Rig' || (s.mode === 'Animate' && !s.playing)) {
      for (const [id, b] of model.nodes)
        if (b instanceof T.Bone && b.visible) {
          const pos = b.getWorldPosition(new T.Vector3()),
            color = s.ids.includes(id) ? 0xffbc48 : 0x64f4de
          const point = new T.Mesh(
            new T.OctahedronGeometry(0.102),
            new T.MeshBasicMaterial({
              color,
              depthTest: false,
              transparent: true,
            }),
          )
          point.position.copy(pos)
          point.userData.bone = id
          point.renderOrder = 5
          overlay.add(point)
          if (b.parent instanceof T.Bone) {
            const line = new T.Line(
              new T.BufferGeometry().setFromPoints([
                b.parent.getWorldPosition(new T.Vector3()),
                pos,
              ]),
              new T.LineBasicMaterial({
                color,
                transparent: true,
                depthTest: false,
              }),
            )
            line.renderOrder = 4
            overlay.add(line)
          }
        }
    }
    if (!o || !node || o.hidden) return
    const g = o.mesh,
      editMode = s.mode === 'Edit'
    if (editMode && g) {
      const lines: number[] = [],
        hi: number[] = []
      for (const k of edges(g).keys()) {
        const [a, b] = pair(k)
        ;(s.component === 'Edge' && s.parts.includes(k) ? hi : lines).push(
          ...g.verts[a].p,
          ...g.verts[b].p,
        )
      }
      for (const data of [lines, hi]) {
        const geo = new T.BufferGeometry()
        geo.setAttribute('position', new T.Float32BufferAttribute(data, 3))
        const l = new T.LineSegments(
          geo,
          new T.LineBasicMaterial({
            color: data === hi ? 0xffbf50 : 0x171d25,
            depthTest: !s.xray,
            transparent: true,
          }),
        )
        l.applyMatrix4(node.matrixWorld)
        l.renderOrder = 2
        overlay.add(l)
      }
      if (s.tool === 'Place vertex' && s.parts.length > 1) {
        const line = new T.Line(
          new T.BufferGeometry().setFromPoints(
            s.parts
              .map((i) => g.verts[+i])
              .filter(Boolean)
              .map((v) => vec(v.p)),
          ),
          new T.LineBasicMaterial({
            color: 0x56e2bf,
            transparent: true,
            depthTest: false,
          }),
        )
        line.applyMatrix4(node.matrixWorld)
        line.renderOrder = 6
        overlay.add(line)
      }
      if (s.component === 'Vertex') {
        const geo = new T.BufferGeometry().setFromPoints(
          g.verts.map((v) => vec(v.p)),
        )
        geo.setAttribute(
          'color',
          new T.Float32BufferAttribute(
            g.verts.flatMap((_, i) =>
              new T.Color(
                s.parts.includes(String(i)) ? 0xffb337 : 0x151b23,
              ).toArray(),
            ),
            3,
          ),
        )
        const pts = new T.Points(
          geo,
          new T.PointsMaterial({
            vertexColors: true,
            size: 7,
            sizeAttenuation: false,
            depthTest: !s.xray,
            transparent: true,
          }),
        )
        pts.applyMatrix4(node.matrixWorld)
        pts.renderOrder = 3
        overlay.add(pts)
      }
      if (s.component === 'Face' && s.parts.length) {
        const geo = geometry({
          ...g,
          faces: g.faces.filter((_, i) => s.parts.includes(String(i))),
        })
        geo.clearGroups()
        const h = new T.Mesh(
          geo,
          new T.MeshBasicMaterial({
            color: 0xffae42,
            transparent: true,
            opacity: 0.65,
            side: T.DoubleSide,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
          }),
        )
        h.applyMatrix4(node.matrixWorld)
        overlay.add(h)
      }
    }
    if (
      !s.playing &&
      !o.locked &&
      ['Move', 'Rotate', 'Scale'].includes(s.tool)
    ) {
      pivot.position.copy(node.getWorldPosition(new T.Vector3()))
      pivot.quaternion.copy(node.getWorldQuaternion(new T.Quaternion()))
      pivot.scale.set(1, 1, 1)
      if (editMode && g) {
        const vs = selected(g, s.component, s.parts)
        if (!vs.length) return
        pivot.position.set(0, 0, 0)
        vs.forEach((i) => pivot.position.add(vec(g.verts[i].p)))
        pivot.position.divideScalar(vs.length).applyMatrix4(node.matrixWorld)
      }
      gizmo.attach(pivot)
      gizmo.setMode(
        s.tool === 'Move'
          ? 'translate'
          : s.tool === 'Scale'
            ? 'scale'
            : 'rotate',
      )
      gizmo.setSpace(s.local ? 'local' : 'world')
      gizmo.setTranslationSnap(s.snap ? s.p.view.snap : null)
      gizmo.setRotationSnap(s.snap ? Math.PI / 12 : null)
      gizmo.setScaleSnap(s.snap ? s.p.view.snap : null)
    }
  }
  let start = new T.Matrix4(),
    delta = new T.Matrix4(),
    drag = false
  const original = new Map<string, T.Matrix4>()
  gizmo.addEventListener('dragging-changed', (e) => {
    orbit.enabled = !e.value
    drag = !!e.value
    const s = get()
    if (drag) {
      pivot.updateMatrixWorld()
      start.copy(pivot.matrixWorld).invert()
      delta.identity()
      original.clear()
      for (const id of s.mode === 'Edit' ? s.ids.slice(-1) : s.ids) {
        const o = s.p.objects.find((o) => o.id === id)
        if (
          o &&
          !o.locked &&
          !descendants(
            s.p,
            s.ids.filter((x) => x !== id),
          ).has(id)
        )
          original.set(id, model.nodes.get(id)!.matrixWorld.clone())
      }
    } else if (!cancelled) {
      edit(s.tool, (p) => {
        for (const o of p.objects)
          if (original.has(o.id)) {
            const node = model.nodes.get(o.id)!
            if (s.mode === 'Edit' && o.mesh) {
              const m = original.get(o.id)!
              moveVertices(
                o.mesh,
                selected(o.mesh, s.component, s.parts),
                m.clone().invert().multiply(delta).multiply(m),
                s.axis,
                s.falloff,
                s.vertexSnap,
                s.edgeSnap,
              )
            } else put(o, p, transform(node.matrix))
          }
      })
      refresh()
    }
    cancelled = false
  })
  let cancelled = false
  gizmo.addEventListener('objectChange', () => {
    pivot.updateMatrixWorld()
    delta.multiplyMatrices(pivot.matrixWorld, start)
    for (const [id, m] of original) {
      const node = model.nodes.get(id)!
      if (get().mode === 'Edit' && node instanceof T.Mesh) {
        const s = get(),
          g = structuredClone(active()!.mesh!)
        moveVertices(
          g,
          selected(g, s.component, s.parts),
          m.clone().invert().multiply(delta).multiply(m),
          s.axis,
          s.falloff,
          s.vertexSnap,
          s.edgeSnap,
        )
        node.geometry.dispose()
        node.geometry = geometry(g)
      } else {
        node.matrix
          .copy(node.parent!.matrixWorld)
          .invert()
          .multiply(delta)
          .multiply(m)
        node.matrix.decompose(node.position, node.quaternion, node.scale)
      }
    }
    invalid = true
  })
  const ray = new T.Raycaster(),
    pointer = new T.Vector2()
  let adjustment:
    | {
        base: Reference
        preview: Reference
        x: number
        y: number
        unit: number
        kind: string
      }
    | undefined
  function endAdjustment(commit = false) {
    if (!adjustment) return
    const { preview, base } = adjustment
    adjustment = undefined
    invalid = true
    orbit.enabled = true
    if (commit && get().p.references.includes(base))
      patchReference(base.id, {
        x: preview.x,
        y: preview.y,
        height: preview.height,
        angle: preview.angle,
      })
  }
  canvas.addEventListener('pointercancel', () => endAdjustment())
  let down: T.Vector2 | undefined, right: T.Vector2 | undefined
  const rectSelect = document.createElement('div')
  rectSelect.style.cssText =
    'position:absolute;pointer-events:none;border:1px solid #58dfbc;background:#58dfbc20;display:none'
  host.append(rectSelect)
  canvas.oncontextmenu = (e) => {
    e.preventDefault()
    if (right && right.distanceTo(new T.Vector2(e.clientX, e.clientY)) > 4)
      e.stopPropagation()
  }
  canvas.addEventListener('pointermove', (e) => {
    rectSelect.style.display = 'none'
    if (adjustment) {
      const { base, x, y, unit, kind } = adjustment,
        dx = e.clientX - x,
        dy = e.clientY - y
      adjustment.preview = {
        ...base,
        ...(kind === 'rotate'
          ? { angle: base.angle + dx * 0.5 }
          : kind === 'scale'
            ? { height: Math.max(0.001, base.height * Math.exp(-dy / 150)) }
            : { x: base.x + dx * unit, y: base.y - dy * unit }),
      }
      invalid = true
      return
    }
    if (!down || drag || get().tool !== 'Select' || !(e.buttons & 1)) return
    const r = host.getBoundingClientRect()
    Object.assign(rectSelect.style, {
      left: Math.min(e.clientX, down.x) - r.left + 'px',
      top: Math.min(e.clientY, down.y) - r.top + 'px',
      width: Math.abs(e.clientX - down.x) + 'px',
      height: Math.abs(e.clientY - down.y) + 'px',
      display: 'block',
    })
  })
  function boxPick(a: T.Vector2, b: T.Vector2, multi: boolean) {
    const s = get(),
      o = active(),
      r = canvas.getBoundingClientRect()
    function inside(point: T.Vector3) {
      point.project(cam)
      const x = ((point.x + 1) * r.width) / 2 + r.left,
        y = ((1 - point.y) * r.height) / 2 + r.top
      return (
        point.z < 1 && (x - a.x) * (x - b.x) <= 0 && (y - a.y) * (y - b.y) <= 0
      )
    }
    if (s.mode === 'Edit' && o?.mesh) {
      const g = o.mesh,
        node = model.nodes.get(o.id)!,
        parts = allParts(g, s.component).filter((k) => {
          const ids = selected(g, s.component, [k])
          return inside(
            ids
              .reduce((p, i) => p.add(vec(g.verts[i].p)), new T.Vector3())
              .divideScalar(ids.length)
              .applyMatrix4(node.matrixWorld),
          )
        })
      set({ parts: multi ? [...new Set([...s.parts, ...parts])] : parts })
    } else {
      const ids = s.p.objects
        .filter(
          (o) =>
            o.mesh &&
            !o.hidden &&
            !o.locked &&
            inside(model.nodes.get(o.id)!.getWorldPosition(new T.Vector3())),
        )
        .map((o) => o.id)
      set({ ids: multi ? [...new Set([...s.ids, ...ids])] : ids, parts: [] })
    }
  }
  canvas.onpointerdown = (e) => {
    const s = get()
    const ref =
      s.p.references.find((a) => a.id === s.referenceId) ?? s.p.references[0]
    if (
      e.altKey &&
      e.button === 0 &&
      s.referencePanel &&
      ref &&
      !ref.locked &&
      !ref.hidden &&
      !drag &&
      (ref.view === 'All' || ref.view === host.dataset.view)
    ) {
      const h =
        cam === ortho
          ? 8 / ortho.zoom
          : 2 *
            Math.abs(cam.position.dot(cam.getWorldDirection(new T.Vector3()))) *
            Math.tan((16 * Math.PI) / 180)
      adjustment = {
        base: ref,
        preview: ref,
        unit: h / canvas.clientHeight,
        x: e.clientX,
        y: e.clientY,
        kind: e.shiftKey ? 'scale' : e.ctrlKey ? 'rotate' : 'move',
      }
      orbit.enabled = false
      canvas.setPointerCapture(e.pointerId)
      return
    }
    if (e.button === 2) right = new T.Vector2(e.clientX, e.clientY)
    if (e.button === 0 && !gizmo.axis && !drag)
      down = new T.Vector2(e.clientX, e.clientY)
  }
  canvas.onpointerup = (e) => {
    rectSelect.style.display = 'none'
    if (adjustment) {
      endAdjustment(true)
      return
    }
    if (!down || drag || e.button !== 0) return
    const pos = down
    down = undefined
    if (pos.distanceTo(new T.Vector2(e.clientX, e.clientY)) > 5) {
      if (get().tool === 'Select')
        boxPick(pos, new T.Vector2(e.clientX, e.clientY), e.shiftKey)
      return
    }
    const rect = canvas.getBoundingClientRect()
    pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((e.clientY - rect.top) / rect.height) * 2,
    )
    ray.setFromCamera(pointer, cam)
    if (get().tool === 'Place vertex') {
      const h =
        cam === ortho
          ? 8 / ortho.zoom
          : 2 *
            cam.position.distanceTo(orbit.target) *
            Math.tan((16 * Math.PI) / 180)
      placeVertex(
        ray.ray,
        cam.getWorldDirection(new T.Vector3()),
        (h * 12) / rect.height,
      )
      return
    }
    const s = get(),
      hits = ray.intersectObject(model.root, true).filter((h) => {
        let a: T.Object3D | null = h.object
        while (a) {
          if (
            !a.visible ||
            s.p.objects.find((o) => o.id === a!.userData.id)?.locked
          )
            return false
          a = a.parent
        }
        return true
      })
    if (
      (s.mode === 'Rig' || s.mode === 'Animate') &&
      s.tool !== 'Weight paint'
    ) {
      const bone = ray
        .intersectObject(overlay, true)
        .find((h) => h.object.userData.bone)
      if (bone) {
        select(bone.object.userData.bone, e.shiftKey)
        return
      }
    }
    // Loose vertices and edges do not participate in triangle raycasts.
    const edited = active()
    if (
      s.mode === 'Edit' &&
      edited?.mesh &&
      !edited.locked &&
      !edited.hidden &&
      s.component !== 'Face'
    ) {
      const g = edited.mesh,
        matrix = model.nodes.get(edited.id)!.matrixWorld
      const maxDistance = s.xray
        ? Infinity
        : (hits[0]?.distance ?? Infinity) + 0.04
      const nearest = { key: '', distance: 8 }
      const world = g.verts.map((v) => vec(v.p).applyMatrix4(matrix))
      const screen = world.map((v) => v.clone().project(cam))
      const mouse = new T.Vector3(
        (pointer.x * rect.width) / 2,
        (pointer.y * rect.height) / 2,
        0,
      )
      function pixel(i: number) {
        return new T.Vector3(
          (screen[i].x * rect.width) / 2,
          (screen[i].y * rect.height) / 2,
          0,
        )
      }
      function consider(k: string, distance: number, depth: number) {
        if (depth <= maxDistance && distance < nearest.distance) {
          nearest.key = k
          nearest.distance = distance
        }
      }
      if (s.component === 'Vertex')
        world.forEach((v, i) =>
          consider(
            String(i),
            pixel(i).distanceTo(mouse),
            v.distanceTo(cam.position),
          ),
        )
      else
        for (const k of edges(g).keys()) {
          const [a, b] = pair(k),
            line = new T.Line3(pixel(a), pixel(b)),
            t = line.closestPointToPointParameter(mouse, true)
          consider(
            k,
            line.at(t, new T.Vector3()).distanceTo(mouse),
            world[a].clone().lerp(world[b], t).distanceTo(cam.position),
          )
        }
      if (nearest.key) {
        const k = nearest.key
        set({
          parts: e.shiftKey
            ? s.parts.includes(k)
              ? s.parts.filter((x) => x !== k)
              : [...s.parts, k]
            : [k],
        })
        return
      }
    }
    const hit = s.xray && e.altKey ? hits.at(-1) : hits[0],
      id = hit?.object.userData.id
    if (!hit) {
      if (s.mode === 'Edit') set({ parts: [] })
      else select()
      return
    }
    const o = s.p.objects.find((o) => o.id === id)!,
      g = o.mesh
    if (s.tool === 'Weight paint' && g && active()?.bone) {
      const point = hit.object.worldToLocal(hit.point.clone()),
        bone = active()!.id
      edit('Weight paint', (p) => {
        const object = p.objects.find((a) => a.id === id)!
        if (object.locked) return
        const min = Math.min(...g.verts.map((v) => vec(v.p).distanceTo(point)))
        let count = 0
        for (const v of object.mesh!.verts)
          if (vec(v.p).distanceTo(point) <= Math.max(s.brush, min + 0.00001)) {
            v.weights = normalize({ ...v.weights, [bone]: e.shiftKey ? 0 : 1 })
            count++
          }
        tell('Painted ' + count + ' vertices')
      })
      return
    }
    if (
      !g ||
      !(hit.object instanceof T.Mesh) ||
      !['Edit', 'Paint'].includes(s.mode)
    ) {
      select(id, e.shiftKey)
      return
    }
    if (active()?.id !== id) select(id)
    const fi = hit.object.geometry.userData.polys[hit.faceIndex!],
      f = g.faces[fi]
    if (!f) return
    const point = hit.object.worldToLocal(hit.point.clone())
    const near = f.v
      .slice()
      .sort(
        (a, b) =>
          vec(g.verts[a].p).distanceTo(point) -
          vec(g.verts[b].p).distanceTo(point),
      )[0]
    if (s.mode === 'Paint') {
      paint(id, fi, near)
      return
    }
    let k = String(fi)
    if (s.component === 'Vertex') k = String(near)
    if (s.component === 'Edge') {
      let dist = Infinity
      f.v.forEach((a, i) => {
        const b = f.v[(i + 1) % f.v.length],
          d = new T.Line3(vec(g.verts[a].p), vec(g.verts[b].p))
            .closestPointToPoint(point, true, new T.Vector3())
            .distanceTo(point)
        if (d < dist) {
          k = edge(a, b)
          dist = d
        }
      })
    }
    const parts = get().parts
    set({
      parts: e.shiftKey
        ? parts.includes(k)
          ? parts.filter((i) => i !== k)
          : [...parts, k]
        : [k],
    })
  }
  function view(name: string) {
    if (views.includes(name as View) && !get().ortho) set({ ortho: true })
    if (name === 'Home' && get().ortho) set({ ortho: false })
    if (views.includes(name as View) || name === 'Home') {
      orbit.enableDamping = false
      orbit.update()
      orbit.enableDamping = true
    }
    const target = orbit.target,
      distance = cam.position.distanceTo(orbit.target),
      dir = cam.position.clone().sub(target).normalize()
    const saved = get().p.view.camera
    if (name === 'Restore' && saved) {
      cam.position.set(...saved.eye)
      orbit.target.set(...saved.target)
      ortho.zoom = saved.zoom
    } else if (name === 'All' || name === 'Frame') {
      const node =
        name === 'Frame' && active()
          ? model.nodes.get(active()!.id)!
          : model.root
      const box = new T.Box3().setFromObject(node)
      if (box.isEmpty()) {
        target.set(0, 0, 0)
        cam.position.copy(dir.multiplyScalar(12))
        ortho.zoom = 1
        resize()
        orbit.update()
        invalid = true
        return
      }
      box.getCenter(target)
      const size = box.getSize(new T.Vector3()),
        height = Math.max(
          size.y * 1.34,
          (size.length() * 0.7) / persp.aspect,
          1,
        )
      cam.position
        .copy(target)
        .addScaledVector(dir, height / (2 * Math.tan((16 * Math.PI) / 180)))
      ortho.zoom = 8 / height
    } else if (name === 'Projection') {
      const h =
        cam === persp
          ? 2 * cam.position.distanceTo(target) * Math.tan((16 * Math.PI) / 180)
          : 8 / ortho.zoom
      cam = get().ortho ? ortho : persp
      cam.position
        .copy(target)
        .addScaledVector(dir, h / (2 * Math.tan((16 * Math.PI) / 180)))
      ortho.zoom = 8 / h
      orbit.object = cam
      gizmo.camera = cam
    } else {
      const dirs: Record<string, V> = {
        Front: [0, 0, 1],
        Back: [0, 0, -1],
        Left: [-1, 0, 0],
        Right: [1, 0, 0],
        Top: [0, 1, 0.00001],
        Bottom: [0, -1, 0.00001],
        Home: [0.44, 0.2, 1],
      }
      if (dirs[name])
        cam.position
          .copy(target)
          .addScaledVector(vec(dirs[name]).normalize(), distance)
    }
    resize()
    orbit.update()
    invalid = true
  }
  function command(e: Event) {
    const name = (e as CustomEvent).detail
    if (name === 'Cancel') endAdjustment()
    if (name === 'Cancel' && drag) {
      cancelled = true
      gizmo.reset()
      gizmo.pointerUp(null)
      rebuild()
    } else view(name)
  }
  window.addEventListener('camera', command)
  function preview(e: Event) {
    const g = (e as CustomEvent).detail,
      o = active()
    if (!o || !g) {
      rebuild()
      return
    }
    const node = model.nodes.get(o.id)
    if (node instanceof T.Mesh) {
      node.geometry.dispose()
      node.geometry = geometry(g)
      overlay.visible = false
      invalid = true
    }
  }
  const wake = () => {
    invalid = true
  }
  window.addEventListener('texture-ready', wake)
  window.addEventListener('preview', preview)
  rebuild()
  view('All')
  const unsub = useStore.subscribe((s, b) => {
    if (s.ortho !== b.ortho) view('Projection')
    if (
      s.p !== b.p &&
      s.p.objects === b.p.objects &&
      s.p.materials === b.p.materials &&
      s.shade === b.shade &&
      s.xray === b.xray
    ) {
      grid.visible = s.p.view.grid
      axes.visible = s.p.view.axes
      refresh()
    } else if (s.p !== b.p || s.shade !== b.shade || s.xray !== b.xray)
      rebuild()
    else if (s.frame !== b.frame && s.playing && b.playing) poses()
    else if (s.notice === b.notice) refresh()
  })
  orbit.addEventListener('change', () => {
    invalid = true
  })
  gizmo.addEventListener('change', () => {
    invalid = true
  })
  let last = 0
  renderer.setAnimationLoop((t) => {
    const s = get(),
      c = s.p.clips[s.clip]
    if (s.playing && t - last >= 1000 / c.fps) {
      last = t
      set(
        s.frame >= c.end
          ? s.loop
            ? { frame: 0 }
            : { playing: false }
          : { frame: s.frame + 1 },
      )
    }
    orbit.update()
    if (!invalid) return
    rememberCamera({
      eye: cam.position.toArray(),
      target: orbit.target.toArray(),
      ortho: cam === ortho,
      zoom: ortho.zoom,
    })
    invalid = false
    const axis = guides.sync(
      adjustment
        ? s.p.references.map((r) =>
            adjustment?.base === r ? adjustment.preview : r,
          )
        : s.p.references,
      cam,
      cam === ortho,
    )
    host.dataset.view = axis ?? (cam === ortho ? 'Orthographic' : 'Perspective')
    for (const m of model.mats) {
      const opacity = s.meshOpacity * (s.xray ? 0.38 : 1)
      if (m.opacity !== opacity) {
        m.opacity = opacity
        m.transparent = opacity < 1
        m.depthWrite = opacity === 1
        m.needsUpdate = true
      }
    }
    guides.render(renderer, scene, cam)
    drawOutline()
    const inv = cam.quaternion.clone().invert()
    host.querySelectorAll<HTMLElement>('[data-axis]').forEach((el, i) => {
      const v = new T.Vector3()
        .setComponent(i % 3, i < 3 ? 1 : -1)
        .applyQuaternion(inv)
      el.style.transform = 'translate(' + v.x * 29 + 'px,' + -v.y * 29 + 'px)'
      el.style.zIndex = String(Math.round(v.z * 20) + 22)
      el.style.opacity = String(0.76 + v.z * 0.24)
    })
  })
  return () => {
    unsub()
    window.removeEventListener('texture-ready', wake)
    window.removeEventListener('preview', preview)
    ro.disconnect()
    window.removeEventListener('camera', command)
    renderer.setAnimationLoop(null)
    gizmo.dispose()
    orbit.dispose()
    dispose(scene)
    guides.dispose()
    mask.dispose()
    silhouette.dispose()
    dispose(quadScene)
    renderer.dispose()
    canvas.remove()
  }
}
import { geometry } from './core/geometry'
import { edge } from './core/model'
import { selected, moveVertices } from './core/ops'
import { allParts } from './core/ops'
import { normalize } from './rig'
import { tell } from './state'
import { paint } from './actions'
