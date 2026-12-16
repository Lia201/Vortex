import test from 'node:test'
import assert from 'node:assert/strict'
import { primitive, shapes } from '../src/core/shapes'
import {
  edges,
  validate,
  blank,
  obj,
  readProject,
  triangles,
} from '../src/core/model'
for (const name of shapes)
  test(name, () => {
    const g = primitive(name)
    validate(g)
    if (name !== 'Plane')
      assert.ok([...edges(g).values()].every((e) => e.length === 2))
    for (const f of g.faces)
      assert.equal(triangles(g, f).length, f.v.length - 2)
  })
test('native round trip and cycle rejection', () => {
  const p = blank(),
    o = obj('Box', primitive('Cube'))
  p.objects.push(o)
  const data = JSON.stringify(p)
  assert.equal(JSON.stringify(readProject(data)), data)
  o.parent = o.id
  assert.throws(() => readProject(JSON.stringify(p)))
})
