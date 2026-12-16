import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Vector3 } from 'three'
import { blank, readProject, empty, vertex } from '../src/core/model'
import {
  directions,
  views,
  viewOf,
  snappedVertex,
  nearestEdge,
  type Reference,
} from '../src/core/references'
import { moveVertices } from '../src/core/ops'
const sample: Reference = {
  id: 'turnaround',
  name: 'Front',
  view: 'Front',
  opacity: 0.62,
  angle: 21,
  height: 3,
  aspect: 1.5,
  x: 0.4,
  y: -0.5,
  hidden: false,
  locked: true,
  front: false,
  flipX: false,
  flipY: true,
  image:
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
}
test('saved references are portable and do not become scene objects', () => {
  const p = blank()
  p.references.push(sample)
  const restored = readProject(JSON.stringify(p))
  assert.deepEqual(restored.references, p.references)
  assert.equal(restored.objects.length, 0)
  const { references, ...legacy } = p
  assert.ok(references.length)
  assert.deepEqual(readProject(JSON.stringify(legacy)).references, [])
})
test('invalid reference transforms, URLs and duplicate IDs fail validation', () => {
  for (const change of [
    { image: 'https://example.org/guide.png' },
    { angle: '90' },
    { view: 'Perspective' },
    { opacity: -1 },
    { aspect: 0 },
    { locked: 1 },
  ])
    assert.throws(() =>
      readProject(
        JSON.stringify({ ...blank(), references: [{ ...sample, ...change }] }),
      ),
    )
  assert.throws(() =>
    readProject(JSON.stringify({ ...blank(), references: [sample, sample] })),
  )
})
for (const view of views)
  test('reference projection ' + view, () => {
    const v = new Vector3(...directions[view])
    assert.equal(viewOf(v, true), view)
    assert.equal(viewOf(v, false), undefined)
    assert.equal(viewOf(new Vector3(1, 2, 3).normalize(), true), undefined)
  })
test('snap against the local edge under an object transform', () => {
  const g = empty()
  vertex(g, [0, 0, 0])
  vertex(g, [2, 0, 0])
  vertex(g, [1, 1, 0])
  g.loose.push([0, 1])
  assert.equal(nearestEdge(g, new Vector3(), new Set([0])), undefined)
  const m = new Matrix4().makeTranslation(4, 0, 0)
  assert.deepEqual(
    snappedVertex(g, new Vector3(5, 0.09, 0), m, 0.1, true, true).position,
    [1, 0, 0],
  )
  assert.equal(
    snappedVertex(g, new Vector3(4.02, 0, 0), m, 0.1, true, true).reuse,
    0,
  )
  moveVertices(
    g,
    [2],
    new Matrix4().makeTranslation(0.25, -0.7, 0),
    -1,
    0,
    false,
    true,
  )
  assert.deepEqual(g.verts[2].p, [1.25, 0, 0])
})
