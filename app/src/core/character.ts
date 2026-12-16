import { blank, empty, mat, obj, type Mesh, type V } from './model'
import { loft, part, primitive } from './shapes'
export const palette = [
  ['Ember', '#e96824'],
  ['Honey', '#ff9938'],
  ['Ivory', '#ffe7bb'],
  ['Midnight', '#241f2b'],
  ['Lagoon', '#11b8a5'],
  ['Deep teal', '#087778'],
  ['Leather', '#733b26'],
  ['Umber', '#412936'],
  ['Brass', '#ffb63b'],
  ['Slate', '#364463'],
  ['Ink', '#202b44'],
  ['Snow', '#ffffff'],
  ['Rose', '#fa8261'],
  ['Steel', '#92a9bc'],
  ['Skin', '#db8960'],
]
export const templates = [
  'Fox Ranger',
  'Human',
  'Chibi',
  'Robot',
  'Skeleton',
  'Quadruped',
  'Modular',
]
export const proportions = {
  Height: 1,
  Head: 1,
  Shoulders: 1,
  Torso: 1,
  Arms: 1,
  Legs: 1,
  Hands: 1,
  Feet: 1,
  Width: 1,
}
export function character(name = 'Fox Ranger', a = proportions) {
  const p = blank(name)
  p.materials = palette.map(([n, c]) => mat(n, c))
  const root = obj(name)
  root.scale = [a.Width, a.Height, a.Width]
  p.objects.push(root)
  const fox = name === templates[0] || name === 'Quadruped',
    robot = name === 'Robot',
    skeleton = name === 'Skeleton',
    quad = name === 'Quadruped'
  const skin = fox ? 0 : robot ? 13 : skeleton ? 2 : 14
  const make = (n: string, y: number, x = 0, z = 0) => {
    const o = obj(n, empty(), [x, y, z], root.id)
    p.objects.push(o)
    return o
  }
  const box = primitive('Cube'),
    ball = primitive('UV Sphere', 8)
  function build(g: Mesh) {
    const b = (m: number, pos: V, s: V, r = 0, y = 0, x = 0) =>
      part(g, box, m, pos, s, r, y, x)
    const ell = (m: number, pos: V, s: V, r = 0, y = 0) =>
      part(g, ball, m, pos, s, r, y)
    return { b, ell }
  }
  const hip = quad ? 1.02 : 1.24 * a.Legs,
    neck = quad ? 1.45 : hip + 1.27 * a.Torso
  const head = make('Head', neck + 0.72 * a.Head, 0, quad ? 0.83 : 0),
    h = head.mesh!,
    { b, ell } = build(h)
  const hs = a.Head * (name === 'Chibi' ? 1.24 : 1)
  head.scale = [hs, hs, hs]
  if (fox) {
    part(
      h,
      loft(
        [
          [-0.68, 0.26, 0.32, 0, 0.1],
          [-0.52, 0.67, 0.59, 0, 0.07],
          [-0.21, 0.91, 0.69],
          [0.22, 0.83, 0.67],
          [0.53, 0.67, 0.5],
          [0.69, 0.38, 0.29],
          [0.72, 0, 0],
        ],
        10,
      ),
      0,
      [0, 0, 0],
    )
    for (const d of [-1, 1]) {
      part(
        h,
        loft(
          [
            [0.29, 0.39, 0.28, 0.55 * d],
            [0.67, 0.32, 0.21, 0.67 * d],
            [1.2, 0.065, 0.045, 0.91 * d],
            [1.27, 0, 0, 0.93 * d],
          ],
          6,
        ),
        0,
        [0, 0, 0],
      )
      part(
        h,
        loft(
          [
            [0.92, 0.206, 0.132, 0.786 * d],
            [1.22, 0.061, 0.059, 0.924 * d],
            [1.29, 0, 0, 0.94 * d],
          ],
          6,
        ),
        3,
        [0, 0, 0],
      )
      part(
        h,
        loft(
          [
            [0.5, 0.265, 0.052, 0.59 * d, 0.237],
            [0.65, 0.222, 0.06, 0.672 * d, 0.218],
            [1.11, 0, 0, 0.89 * d, 0.092],
          ],
          5,
        ),
        7,
        [0, 0, 0],
      )
      part(
        h,
        loft(
          [
            [0.51, 0.164, 0.037, 0.58 * d, 0.283],
            [0.91, 0, 0, 0.79 * d, 0.195],
          ],
          5,
        ),
        12,
        [0, 0, 0],
      )
      // Faceted cheek tufts
      part(
        h,
        loft(
          [
            [-0.61, 0.05, 0.1, 0.46 * d, 0.21],
            [-0.4, 0.36, 0.29, 0.51 * d, 0.36],
            [-0.19, 0.41, 0.28, 0.59 * d, 0.38],
            [-0.065, 0, 0, 0.94 * d, 0.31],
          ],
          7,
        ),
        2,
        [0, 0, 0],
      )
      part(
        h,
        loft(
          [
            [-0.31, 0.3, 0.24, 0.68 * d, 0.13],
            [-0.025, 0, 0, 1.09 * d, 0.07],
          ],
          5,
        ),
        1,
        [0, 0, 0],
      )
      ell(
        3,
        [d * 0.371, 0.041, 0.632],
        [0.213, 0.319, 0.121],
        -d * 0.12,
        d * 0.37,
      )
      ell(11, [d * 0.36 - 0.023, 0.103, 0.695], [0.064, 0.068, 0.03])
      b(7, [d * 0.391, 0.287, 0.592], [0.24, 0.054, 0.053], d * 0.19, d * 0.38)
      ell(2, [d * 0.18, -0.294, 0.648], [0.58, 0.44, 0.48], d * 0.25)
      for (let i = 0; i < 3; i++)
        ell(
          6,
          [d * (0.36 + 0.072 * i), -0.263 + (i % 2) * 0.057, 0.786 - i * 0.034],
          [0.034, 0.034, 0.03],
        )
    }
    ell(2, [0, -0.45, 0.51], [0.77, 0.35, 0.55])
    ell(3, [0, -0.237, 0.879], [0.31, 0.203, 0.186])
    b(7, [0, -0.37, 0.862], [0.027, 0.127, 0.018])
    part(
      h,
      loft(
        [
          [0.536, 0.27, 0.22],
          [0.756, 0.151, 0.133, 0.084],
          [0.87, 0, 0, 0.26],
        ],
        6,
      ),
      1,
      [-0.1, 0, 0.225],
    )
  } else {
    if (robot) b(13, [0, 0, 0], [1.37, 1.18, 1.05])
    else ell(skin, [0, 0, 0], [1.49, 1.48, 1.28])
    if (robot) b(10, [0, 0, 0.56], [1.21, 0.54, 0.11])
    for (const d of [-1, 1])
      ell(
        robot ? 4 : 3,
        [d * 0.29, 0, 0.592],
        [skeleton ? 0.34 : 0.14, 0.24, 0.115],
      )
    if (!skeleton && !robot) {
      ell(6, [0, 0.395, -0.085], [1.59, 0.96, 1.4])
      b(6, [-0.36, 0.33, 0.49], [0.6, 0.29, 0.32], 0.27)
    }
    b(
      skeleton ? 2 : 7,
      [0, -0.333, 0.545],
      [0.27, skeleton ? 0.31 : 0.038, 0.04],
    )
  }
  const body = make('Torso', hip)
  body.scale = [a.Shoulders, a.Torso, 1]
  const t = body.mesh!,
    tb = build(t).b
  if (quad) build(t).ell(0, [0, 0.1, 0], [1.19, 1.12, 2.37])
  else if (skeleton) {
    tb(2, [0, 0.57, 0], [0.16, 1.47, 0.16])
    for (let i = 0; i < 4; i++)
      tb(2, [0, 0.48 + i * 0.2, 0], [0.7 + i * 0.08, 0.12, 0.41])
  } else {
    part(
      t,
      loft(
        [
          [-0.15, 0.61, 0.44],
          [0.19, 0.51, 0.38],
          [0.45, 0.47, 0.36],
          [0.94, 0.644, 0.445],
          [1.18, 0.52, 0.37],
          [1.31, 0.27, 0.27],
        ],
        8,
      ),
      robot ? 13 : 9,
      [0, 0, 0],
    )
    part(
      t,
      loft(
        [
          [-0.126, 0.624, 0.46],
          [-0.052, 0.604, 0.449],
        ],
        8,
      ),
      8,
      [0, 0, 0],
    )
    tb(6, [0.02, 0.75, 0.398], [0.163, 1.142, 0.073], -0.731)
    tb(8, [0.136, 0.88, 0.452], [0.21, 0.196, 0.055], -0.731)
    part(
      t,
      loft(
        [
          [0.139, 0.564, 0.433],
          [0.333, 0.536, 0.418],
        ],
        8,
      ),
      6,
      [0, 0, 0],
    )
    tb(8, [0, 0.23, 0.446], [0.283, 0.23, 0.067])
    tb(7, [0, 0.23, 0.485], [0.158, 0.108, 0.024])
    tb(6, [0.451, 0.202, 0.289], [0.28, 0.347, 0.239], -0.12)
    tb(8, [0.455, 0.25, 0.419], [0.064, 0.064, 0.047])
  }
  if (!skeleton && !robot && name !== 'Modular') {
    const s = make('Scarf', neck, 0, quad ? 0.78 : 0).mesh!
    part(
      s,
      loft(
        [
          [-0.292, 0.48, 0.41],
          [-0.129, 0.689, 0.547],
          [0.029, 0.708, 0.55],
          [0.199, 0.583, 0.461],
        ],
        9,
      ),
      5,
      [0, 0, 0],
      [1, 1, 1],
      0.107,
    )
    part(
      s,
      loft(
        [
          [-0.187, 0.579, 0.481],
          [0.045, 0.747, 0.599],
          [0.158, 0.644, 0.52],
        ],
        9,
      ),
      4,
      [0, 0, 0],
      [1, 1, 1],
      -0.115,
    )
    part(
      s,
      loft(
        [
          [-0.593, 0, 0, -0.122, 0.501],
          [-0.211, 0.359, 0.109, 0, 0.466],
          [0.023, 0.534, 0.1, 0.022, 0.436],
        ],
        5,
      ),
      4,
      [0, 0, 0],
    )
    part(
      s,
      loft(
        [
          [-0.72, 0.084, 0.104, -1.71],
          [-0.41, 0.319, 0.111, -1.438],
          [-0.051, 0.454, 0.132, -1.155],
          [0.163, 0.359, 0.102, -0.862],
          [0.131, 0, 0, -0.341],
        ],
        5,
      ),
      4,
      [0, 0, -0.285],
    )
  }
  for (const d of [-1, 1]) {
    const side = d < 0 ? 'R' : 'L'
    const arm = make(
      'Arm.' + side,
      quad ? hip : neck - 0.25,
      d * (quad ? 0.35 : 0.608 * a.Shoulders),
      quad ? 0.69 : 0,
    )
    arm.rotation[2] = quad ? 0 : d * 19
    arm.scale = [1, a.Arms, 1]
    const ag = arm.mesh!
    part(
      ag,
      loft(
        [
          [-0.813, 0.145, 0.155],
          [0, 0.216, 0.223],
          [0.117, 0, 0],
        ],
        7,
      ),
      skin,
      [0, 0, 0],
      skeleton ? [0.5, 1, 0.5] : [1, 1, 1],
    )
    if (!skeleton && !quad) {
      part(
        ag,
        loft(
          [
            [-0.426, 0.246, 0.244],
            [-0.161, 0.274, 0.292],
            [0.091, 0.236, 0.236],
            [0.168, 0, 0],
          ],
          8,
        ),
        robot ? 10 : 9,
        [0, 0, 0],
      )
      part(
        ag,
        loft(
          [
            [-0.424, 0.25, 0.251],
            [-0.351, 0.265, 0.272],
          ],
          8,
        ),
        8,
        [0, 0, 0],
      )
      part(
        ag,
        loft(
          [
            [-0.94, 0.188, 0.2],
            [-0.621, 0.212, 0.224],
          ],
          8,
        ),
        6,
        [0, 0, 0],
      )
      part(
        ag,
        loft(
          [
            [-0.712, 0.223, 0.242],
            [-0.626, 0.218, 0.239],
          ],
          8,
        ),
        7,
        [0, 0, 0],
      )
    }
    build(ag).ell(
      fox ? 7 : skin,
      [0, -0.987, 0],
      [0.399 * a.Hands, 0.475 * a.Hands, 0.405 * a.Hands],
    )
    const l = make(
      'Leg.' + side,
      hip,
      d * (quad ? 0.35 : 0.294),
      quad ? -0.69 : 0,
    )
    l.scale = [1, quad ? 0.83 : a.Legs, 1]
    const g = l.mesh!
    part(
      g,
      loft(
        [
          [-1, 0.169, 0.18],
          [-0.483, 0.214, 0.217],
          [0.056, 0.263, 0.276],
        ],
        8,
      ),
      skeleton || quad ? skin : 10,
      [0, 0, 0],
      skeleton ? [0.36, 1, 0.36] : [1, 1, 1],
    )
    if (!skeleton) {
      part(
        g,
        loft(
          [
            [-1.11, 0.2, 0.237],
            [-0.554, 0.237, 0.24],
          ],
          8,
        ),
        6,
        [0, 0, 0],
      )
      part(
        g,
        loft(
          [
            [-0.692, 0.249, 0.26],
            [-0.535, 0.258, 0.269],
          ],
          8,
        ),
        7,
        [0, 0, 0],
      )
      build(g).b(8, [0, -0.616, 0.249], [0.137, 0.096, 0.041])
    }
    part(
      g,
      loft(
        [
          [-1.24, 0.247, 0.377, 0, 0.092],
          [-1.136, 0.274, 0.41, 0, 0.092],
          [-1.008, 0.238, 0.355, 0, 0.095],
          [-0.94, 0.192, 0.233],
        ],
        8,
      ),
      skeleton ? 2 : 7,
      [0, 0, 0],
      [a.Feet, 1, a.Feet],
    )
  }
  if (fox) {
    const tail = make('Tail', hip - 0.17, 0, quad ? -1 : -0.26)
    part(
      tail.mesh!,
      loft(
        [
          [-0.22, 0.158, 0.186, 0.448],
          [-0.091, 0.378, 0.356, 0.732],
          [0.317, 0.512, 0.485, 1.124],
          [0.722, 0.46, 0.453, 1.393],
        ],
        8,
      ),
      0,
      [0, 0, -0.44],
    )
    part(
      tail.mesh!,
      loft(
        [
          [0.722, 0.46, 0.453, 1.393],
          [1.088, 0.297, 0.34, 1.592],
          [1.548, 0, 0, 1.792],
        ],
        8,
      ),
      2,
      [0, 0, -0.44],
    )
  }
  if (fox) {
    const idle = p.clips[0]
    idle.name = 'Idle'
    idle.smooth = true
    for (let i = 0; i <= 4; i++) {
      const phase = Math.sin((i * Math.PI) / 2)
      idle.keys.push({
        id: head.id,
        time: 15 * i,
        pose: {
          position: [0, head.position[1] + phase * 0.045, head.position[2]],
          rotation: [phase * 2, phase * 7, -phase * 2],
          scale: [...head.scale],
        },
      })
      const tail = p.objects.find((o) => o.name === 'Tail')!
      idle.keys.push({
        id: tail.id,
        time: 15 * i,
        pose: {
          position: [...tail.position],
          rotation: [0, phase * 12, phase * 4],
          scale: [1, 1, 1],
        },
      })
    }
  }
  return p
}
