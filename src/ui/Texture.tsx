import { useState, useRef, useEffect } from 'react'
import { active, edit, change, get, useStore } from '../state'
import { choose, download } from '../files'
import { edge, projectUV, type UV } from '../core/model'
import { Btn } from './widgets'
export async function textureFile() {
  const file = (await choose('image/png,image/jpeg,image/webp'))[0]
  if (!file) return
  const image = await createImageBitmap(file),
    c = document.createElement('canvas')
  c.width = image.width
  c.height = image.height
  c.getContext('2d')!.drawImage(image, 0, 0)
  edit('Import texture', (p) => {
    p.materials[get().material].texture = c.toDataURL()
  })
}
export function Texture() {
  const s = useStore(),
    m = s.p.materials[s.material],
    g = active()?.mesh,
    ref = useRef<HTMLCanvasElement>(null),
    [size, resize] = useState(32),
    [color, pick] = useState('#f7a644'),
    [uv, toggle] = useState(true),
    [selected, select] = useState<string[]>(
      s.component === 'Face' ? s.parts : [],
    ),
    [kind, type] = useState('Face'),
    [snap, grid] = useState(true)
  const drawing = useRef(false)
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')!
    ctx.imageSmoothingEnabled = false
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, size, size)
    if (m.texture) {
      const img = new Image()
      img.onload = () => ctx.drawImage(img, 0, 0, size, size)
      img.src = m.texture
      return () => {
        img.onload = null
      }
    }
  }, [size, m.texture])
  if (!g) return <p>Select a mesh to edit UVs.</p>
  const chosen = (i: number, j: number) =>
    !selected.length ||
    selected.includes(String(i)) ||
    selected.includes(i + '-' + j) ||
    (kind === 'Edge' &&
      selected.includes(
        i + '-' + ((j + g.faces[i].v.length - 1) % g.faces[i].v.length),
      ))
  function selectPart(id: string, multi: boolean) {
    select(
      multi
        ? selected.includes(id)
          ? selected.filter((k) => k !== id)
          : [...selected, id]
        : [id],
    )
  }
  function modify(op: string, dx = 0, dy = 0) {
    change(op, (o) => {
      const g = o.mesh!,
        n = Math.ceil(Math.sqrt(g.faces.length))
      if (op === 'Mark seams') {
        if (s.component !== 'Edge' || !s.parts.length)
          throw Error('Select edges in Edit mode')
        g.seams = [...new Set([...g.seams, ...s.parts])]
        return
      }
      g.faces.forEach((f, i) => {
        if (!f.v.some((_, j) => chosen(i, j))) return
        let u = f.uv
        if (['Unwrap', 'Box', 'Planar'].includes(op))
          u = projectUV(g, f.v, op === 'Planar' ? 2 : undefined)
        if (op === 'Cylinder')
          u = f.v.map((v) => {
            const [x, y, z] = g.verts[v].p
            return [Math.atan2(x, z) / (2 * Math.PI) + 0.5, y]
          })
        if (['Pack', 'Unwrap', 'Box', 'Planar', 'Cylinder'].includes(op)) {
          for (const k of [0, 1]) {
            const values = u.map((v) => v[k]),
              lo = Math.min(...values),
              d = Math.max(...values) - lo || 1
            for (const p of u) p[k] = ((p[k] - lo) / d) * 0.94 + 0.03
          }
          if (op === 'Pack' || op === 'Unwrap')
            u = u.map(([x, y]) => [
              (x + (i % n)) / n,
              (y + Math.floor(i / n)) / n,
            ])
        }
        f.uv = u.map(([a, b], j): UV => {
          if (!chosen(i, j)) return f.uv[j]
          if (op === 'Mirror') return [1 - a, b]
          if (op === 'Rotate') return [1 - b, a]
          if (op === 'Scale')
            return [(a - 0.5) * dx + 0.5, (b - 0.5) * dx + 0.5]
          if (op === 'Move')
            return [a + dx, b + dy].map((x) =>
              snap ? Math.round(x * size) / size : x,
            ) as UV
          return [a, b]
        })
      })
    })
  }
  const start = useRef<UV>([0, 0])
  function draw(e: React.PointerEvent<HTMLCanvasElement>) {
    if (uv || !drawing.current) return
    const ctx = e.currentTarget.getContext('2d')!,
      r = e.currentTarget.getBoundingClientRect()
    ctx.fillStyle = color
    ctx.fillRect(
      Math.floor(((e.clientX - r.left) * size) / r.width),
      Math.floor(((e.clientY - r.top) * size) / r.height),
      1,
      1,
    )
  }
  return (
    <>
      <div className="inline">
        <Btn title="UV" on={uv} click={() => toggle(true)}>
          UV layout
        </Btn>
        <Btn title="Pixels" on={!uv} click={() => toggle(false)}>
          Pixel paint
        </Btn>
        <select value={size} onChange={(e) => resize(+e.target.value)}>
          {[16, 32, 64, 128, 256].map((n) => (
            <option value={n} key={n}>
              {n} × {n}
            </option>
          ))}
        </select>
      </div>
      <div style={{ position: 'relative', aspectRatio: 1 }}>
        <canvas
          ref={ref}
          width={size}
          height={size}
          style={{
            width: '100%',
            imageRendering: 'pixelated',
            display: 'block',
            cursor: 'crosshair',
          }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            drawing.current = true
            draw(e)
          }}
          onPointerMove={draw}
          onPointerUp={() => {
            drawing.current = false
            const png = ref.current!.toDataURL()
            edit('Paint pixels', (p) => {
              p.materials[s.material].texture = png
            })
          }}
        />
        {uv && (
          <svg
            viewBox="0 0 1 1"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              strokeWidth: 0.003,
            }}
            onPointerDown={(e) => {
              start.current = [e.clientX, e.clientY]
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerUp={(e) => {
              const x = e.clientX - start.current[0],
                y = e.clientY - start.current[1]
              if (x || y)
                modify(
                  'Move',
                  x / e.currentTarget.clientWidth,
                  -y / e.currentTarget.clientHeight,
                )
            }}
          >
            {g.faces.map((f, i) => (
              <g key={i}>
                <polygon
                  points={f.uv.map(([x, y]) => x + ',' + (1 - y)).join(' ')}
                  fill={
                    selected.includes(String(i)) ? '#08cc9777' : '#2130440b'
                  }
                  stroke="#23384e"
                  onPointerDown={(e) => {
                    if (kind === 'Face') selectPart(String(i), e.shiftKey)
                  }}
                />
                {f.uv.map(([x, y], j) => {
                  const k = (j + 1) % f.v.length,
                    id = i + '-' + j,
                    picked = selected.includes(id)
                  return kind === 'Vertex' ? (
                    <circle
                      key={j}
                      cx={x}
                      cy={1 - y}
                      r={0.008}
                      fill={picked ? 'orange' : '#111'}
                      onPointerDown={(e) => selectPart(id, e.shiftKey)}
                    />
                  ) : kind === 'Edge' ? (
                    <line
                      key={j}
                      x1={x}
                      y1={1 - y}
                      x2={f.uv[k][0]}
                      y2={1 - f.uv[k][1]}
                      stroke={
                        picked
                          ? 'orange'
                          : g.seams.includes(edge(f.v[j], f.v[k]))
                            ? 'red'
                            : '#23384e'
                      }
                      style={{ strokeWidth: 0.009 }}
                      onPointerDown={(e) => selectPart(id, e.shiftKey)}
                    />
                  ) : null
                })}
              </g>
            ))}
          </svg>
        )}
      </div>
      {uv ? (
        <>
          <div className="inline">
            <select
              value={kind}
              onChange={(e) => {
                type(e.target.value)
                select([])
              }}
            >
              {['Face', 'Edge', 'Vertex'].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            <Btn title="All" click={() => select([])}>
              All
            </Btn>
            <Btn title="Snap UVs" on={snap} click={() => grid(!snap)}>
              Snap
            </Btn>
            <Btn
              title="Project"
              items={[
                'Unwrap',
                'Planar',
                'Cylinder',
                'Box',
                'Pack',
                'Mark seams',
              ].map((n) => [n, () => modify(n)])}
            >
              Project ▾
            </Btn>
          </div>
          <div className="inline">
            {['Rotate', 'Mirror', '−', '+'].map((n, i) => (
              <Btn
                key={n}
                title={n}
                click={() =>
                  i < 2 ? modify(n) : modify('Scale', i === 2 ? 0.9 : 1.1)
                }
              >
                {n}
              </Btn>
            ))}
          </div>
          <small>
            Drag to move. Shift adds to the selection. An empty selection
            affects all UVs.
          </small>
        </>
      ) : (
        <label>
          Paint color
          <input
            type="color"
            value={color}
            onChange={(e) => pick(e.target.value)}
          />
        </label>
      )}
      <div className="inline">
        <Btn title="Import texture" click={textureFile}>
          Load texture
        </Btn>
        <Btn
          title="Save texture"
          click={async () => {
            const blob = await fetch(ref.current!.toDataURL())
            await download(m.name + '.png', await blob.arrayBuffer())
          }}
        >
          Save PNG
        </Btn>
        <Btn
          title="Clear texture"
          click={() =>
            edit('Clear texture', (p) => {
              delete p.materials[s.material].texture
            })
          }
        >
          Clear
        </Btn>
      </div>
    </>
  )
}
