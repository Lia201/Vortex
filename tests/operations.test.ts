import test from 'node:test'
import assert from 'node:assert/strict'
import { primitive } from '../src/core/shapes'
import { edges, readProject, validate } from '../src/core/model'
import { operate, evaluate, modifiers } from '../src/core/ops'
import { character, templates } from '../src/core/character'
for (const [op, n] of Object.entries({
  Extrude: 10,
  Inset: 10,
  Subdivide: 9,
  Triangulate: 7,
  Delete: 5,
})) {
  test(op, () => {
    const g = primitive('Cube')
    operate(g, op, 'Face', ['1'])
    validate(g)
    assert.equal(g.faces.length, n)
    if (op !== 'Delete')
      assert.ok([...edges(g).values()].every((x) => x.length === 2))
  })
}
test('loop cut', () => {
  const g = primitive('Cube')
  operate(g, 'Loop cut', 'Edge', ['0-1'])
  assert.equal(g.faces.length, 10)
})
for (const kind of modifiers)
  test(kind, () => {
    const g = primitive('Cube')
    validate(evaluate(g, [{ kind, value: 0.1, enabled: true, axis: 0 }]))
    assert.equal(g.faces.length, 6)
  })
for (const name of templates)
  test(name, () => {
    readProject(JSON.stringify(character(name)))
  })
import { moveVertices, allParts } from '../src/core/ops'
import { geometry } from '../src/core/geometry'
import { Matrix4 } from 'three'
import { empty, face, vertex, triangles, type V } from '../src/core/model'
test('concave polygon stays editable', () => {
  const g = empty()
  const f = face(
    g,
    (
      [
        [0, 0, 0],
        [0, 2, 0],
        [1, 1, 0],
        [2, 2, 0],
        [2, 0, 0],
      ] as V[]
    ).map((p) => vertex(g, p)),
  )
  assert.equal(triangles(g, f).length, 3)
  assert.equal(geometry(g).getIndex()?.count, 9)
  assert.equal(g.faces.length, 1)
})
test('symmetry and clipping', () => {
  const g = empty()
  vertex(g, [1, 0, 0])
  vertex(g, [-1, 0, 0])
  moveVertices(g, [0], new Matrix4().makeTranslation(0.75, 0, 0), 0)
  assert.equal(g.verts[1].p[0], -1.75)
  moveVertices(g, [0], new Matrix4().makeTranslation(-2, 0, 0), 0)
  assert.equal(g.verts[0].p[0], 0)
})
test('vertex snap', () => {
  const g = empty()
  vertex(g, [1, 1, 1])
  vertex(g, [0, 0, 0])
  moveVertices(g, [0], new Matrix4(), -1, 0, true)
  assert.deepEqual(g.verts[0].p, [0, 0, 0])
})
test('merge welding and triangulation', () => {
  const g = primitive('Cube')
  vertex(g, g.verts[0].p)
  operate(g, 'Merge by distance', 'Vertex', [], 0.0001)
  assert.equal(g.verts.length, 8)
  operate(g, 'Triangulate', 'Face', allParts(g, 'Face'))
  assert.equal(g.faces.length, 12)
  validate(g)
})
test('bad face references are rejected', () => {
  const g = primitive('Cube')
  g.faces[0].v[1] = 88
  assert.throws(() => validate(g))
})

test('oversized stacks never silently apply a partial result', () => {
  const g = empty()
  g.faces = Array(50001).fill({ id: 'f', v: [0, 1, 2], m: 0, uv: [] })
  assert.throws(
    () =>
      evaluate(g, [{ kind: 'Subdivision', enabled: true, axis: 0, value: 1 }]),
    /50,000/,
  )
})
