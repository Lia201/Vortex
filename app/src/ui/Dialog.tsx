import { useState, useEffect } from 'react'
import { X } from 'lucide-react'
import {
  active,
  add,
  edit,
  get,
  mode,
  remove,
  set,
  useStore,
  camera,
} from '../state'
import { create, meshAction } from '../actions'
import { mat, obj, type V } from '../core/model'
import { primitive, shapes } from '../core/shapes'
import { templates, character, proportions } from '../core/character'
import { exportModel, importModel, options } from '../interchange'
import {
  mirrorBone,
  solveIK,
  addBone,
  autoRig,
  bind,
  pose,
  preset,
  presets,
} from '../rig'
import { choose, download, open, recent, discard } from '../files'
import { shortcuts } from '../main'
import { Btn, Num, dialog } from './widgets'
import { Texture, textureFile } from './Texture'
import { newClip } from './Timeline'
const close = () => dialog('')
function Select({
  list,
  value,
  pick,
}: {
  list: string[]
  value: string
  pick: (v: string) => void
}) {
  return (
    <select value={value} onChange={(e) => pick(e.target.value)}>
      {list.map((n) => (
        <option key={n}>{n}</option>
      ))}
    </select>
  )
}
export function Dialog() {
  const s = useStore(),
    p = s.p,
    o = active(),
    m = p.materials[s.material],
    title = s.dialog,
    c = p.clips[s.clip]
  const [name, pick] = useState(
      title === 'Character'
        ? templates[0]
        : title === 'Accessory'
          ? 'Hat'
          : shapes[0],
    ),
    [a, adjust] = useState(proportions),
    [n, count] = useState(12),
    [size, resize] = useState(1),
    [format, formatAs] = useState('glb'),
    [cfg, update] = useState(options)
  const [target, goal] = useState<V>([0, 1, 0])
  const apply = (label: string, fn: () => unknown) => (
    <Btn
      title={label}
      cls="primary"
      click={async () => {
        await fn()
        close()
      }}
    >
      {label}
    </Btn>
  )
  function characterAdd() {
    const q = character(name, a),
      start = p.materials.length
    for (const o of q.objects) for (const f of o.mesh?.faces ?? []) f.m += start
    if (p.objects.length) q.objects[0].position[0] = 3.8
    edit(
      'Add character',
      (p) => {
        p.materials.push(...q.materials)
        p.objects.push(...q.objects)
        for (const c of q.clips)
          if (c.keys.length) p.clips.push({ ...c, name: name + ' ' + c.name })
      },
      [q.objects[0].id],
    )
    mode('Object')
    camera('All')
  }
  function accessory() {
    if (!o) throw Error('Select a parent part')
    const names = [
        'Hat',
        'Hair',
        'Shoulder armor',
        'Belt',
        'Backpack',
        'Goggles',
      ],
      i = names.indexOf(name),
      g = primitive(
        ['Cone', 'UV Sphere', 'Icosphere', 'Torus', 'Cube', 'Torus'][i],
        n,
      )
    const b = obj(
      name,
      g,
      (
        [
          [0, 1, 0],
          [0, 0.47, -0.12],
          [0, 0.04, 0],
          [0, 0.24, 0],
          [0, 0.63, -0.52],
          [0, 0.1, 0.63],
        ] as V[]
      )[i],
      o.id,
    )
    b.scale = (
      [
        [1.75, 1.3, 1.75],
        [1.6, 0.77, 1.32],
        [0.67, 0.54, 0.71],
        [1.4, 0.7, 1.22],
        [0.87, 1, 0.55],
        [1.21, 0.3, 0.61],
      ] as V[]
    )[i]
    if (i === 5) b.rotation[0] = 90
    g.faces.forEach((f) => (f.m = s.material))
    add(b)
  }
  const panels: Record<string, React.ReactNode> = {
    'Recent projects': <Recent />,
    'Mesh operation': <Operation />,
    Project: (
      <label>
        Project name
        <input
          defaultValue={p.name}
          onBlur={(e) =>
            edit('Rename project', (p) => {
              p.name = e.target.value.trim() || p.name
            })
          }
        />
      </label>
    ),
    Delete: (
      <>
        <p>
          Delete{' '}
          {s.mode === 'Edit'
            ? s.parts.length + ' selected components'
            : s.ids.length + ' selected objects and their children'}
          ?
        </p>
        {apply('Delete selection', () =>
          s.mode === 'Edit' ? meshAction('Delete') : remove(),
        )}
      </>
    ),
    Recovery: (
      <>
        <p>
          There is an automatically saved working copy from your last session.
        </p>
        {apply('Recover', () => open('backup'))}
        {apply('Discard working copy', discard)}
      </>
    ),
    'Add mesh': (
      <>
        <label>
          Primitive
          <Select list={shapes} value={name} pick={pick} />
        </label>
        <label>
          Size
          <Num value={size} min={0.01} onChange={resize} />
        </label>
        <label>
          Segments
          <Num value={n} step={1} min={3} max={64} onChange={count} />
        </label>
        {apply('Create mesh', () => create(name, n, size))}
      </>
    ),
    Character: (
      <>
        <label>
          Template
          <Select list={templates} value={name} pick={pick} />
        </label>
        {(Object.keys(a) as (keyof typeof a)[]).map((k) => (
          <label key={k}>
            {k}
            <Num
              value={a[k]}
              min={0.2}
              max={4}
              onChange={(v) => adjust({ ...a, [k]: v })}
            />
          </label>
        ))}
        {apply('Add character', characterAdd)}
      </>
    ),
    Accessory: (
      <>
        <p>
          Attach a part to {o?.name ?? 'the selected object'} using the active
          material.
        </p>
        <Select
          list={[
            'Hat',
            'Hair',
            'Shoulder armor',
            'Belt',
            'Backpack',
            'Goggles',
          ]}
          value={name}
          pick={pick}
        />
        {apply('Attach', accessory)}
      </>
    ),
    Viewport: (
      <>
        <label>
          Grid snap spacing
          <Num
            value={p.view.snap}
            min={0.001}
            onChange={(v) =>
              edit('Spacing', (p) => {
                p.view.snap = v
              })
            }
          />
        </label>
        {(['grid', 'axes'] as const).map((k) => (
          <label key={k}>
            Show {k}
            <input
              type="checkbox"
              checked={p.view[k]}
              onChange={() =>
                edit(k, (p) => {
                  p.view[k] = !p.view[k]
                })
              }
            />
          </label>
        ))}
      </>
    ),
    Material: (
      <>
        <label>
          Color
          <input
            type="color"
            value={m.color}
            onChange={(e) =>
              edit(
                'Color',
                (p) => {
                  p.materials[s.material].color = e.target.value
                },
                undefined,
                true,
              )
            }
          />
        </label>
        {(['rough', 'metal'] as const).map((k) => (
          <label key={k}>
            {k === 'rough' ? 'Roughness' : 'Metallic'}
            <Num
              min={0}
              max={1}
              value={m[k]}
              onChange={(v) =>
                edit(k, (p) => {
                  p.materials[s.material][k] = v
                })
              }
            />
          </label>
        ))}
        <Btn title="Load image" click={textureFile}>
          Import texture
        </Btn>
        <Btn title="Edit UVs" click={() => dialog('UV & texture')}>
          UV & texture editor
        </Btn>
        <Btn
          title="Save palette"
          click={() =>
            download(
              'palette.json',
              JSON.stringify(p.materials.map((m) => m.color)),
            )
          }
        >
          Export palette
        </Btn>
        <Btn
          title="Load palette"
          click={async () => {
            const f = (await choose('.json'))[0]
            if (!f) return
            const a = JSON.parse(await f.text())
            if (!Array.isArray(a) || !a.every((x) => /^#[a-f0-9]{6}$/i.test(x)))
              throw Error('Expected an array of hex colors')
            edit('Load palette', (p) => {
              a.forEach((c) => p.materials.push(mat(c, c)))
            })
          }}
        >
          Import palette
        </Btn>
      </>
    ),
    'UV & texture': <Texture />,
    Rigging: (
      <>
        <p>
          Auto-rig a character from its parts, or create bones and select a mesh
          to bind it. Use Animate to pose the rig.
        </p>
        {apply('Auto-rig character', autoRig)}
        {apply('Add bone', addBone)}
        {apply('Mirror bone and weights', mirrorBone)}
        {apply('Pose with IK', () => {
          if (!o?.bone) throw Error('Select an end bone')
          mode('Animate')
          setTimeout(() => dialog('IK target'), 0)
        })}
        {apply('Bind mesh by distance', bind)}
        {apply('Weight paint', () => {
          if (!active()?.bone) throw Error('Select the bone to paint first')
          mode('Rig')
          set({ tool: 'Weight paint' })
        })}
      </>
    ),
    'IK target': (
      <>
        {target.map((x, i) => (
          <label key={i}>
            {'XYZ'[i]}
            <Num
              value={x}
              onChange={(v) =>
                goal(target.map((n, j) => (i === j ? v : n)) as V)
              }
            />
          </label>
        ))}
        {apply('Solve and key pose', () => solveIK(target))}
      </>
    ),
    Animation: (
      <>
        <label>
          Previous pose ghost
          <input
            type="checkbox"
            checked={s.ghost}
            onChange={() => set({ ghost: !s.ghost })}
          />
        </label>
        <label>
          Clip
          <input
            key={s.clip}
            defaultValue={c.name}
            onBlur={(e) =>
              edit('Clip name', (p) => {
                p.clips[s.clip].name = e.target.value
              })
            }
          />
        </label>
        {(['end', 'fps'] as const).map((k) => (
          <label key={k}>
            {k === 'end' ? 'Last frame' : 'FPS'}
            <Num
              min={1}
              max={k === 'end' ? 10000 : 120}
              step={1}
              value={c[k]}
              onChange={(v) => {
                edit(k, (p) => {
                  p.clips[s.clip][k] = Math.round(v)
                })
                if (k === 'end' && s.frame > v) set({ frame: Math.round(v) })
              }}
            />
          </label>
        ))}
        <label>
          Interpolation
          <Select
            list={['Linear', 'Smooth']}
            value={c.smooth ? 'Smooth' : 'Linear'}
            pick={(v) =>
              edit('Interpolation', (p) => {
                p.clips[s.clip].smooth = v === 'Smooth'
              })
            }
          />
        </label>
        <div className="inline">
          <Btn title="Create clip" click={newClip}>
            New clip
          </Btn>
          <Btn
            title="Presets"
            items={presets.map((n) => [
              n,
              () => {
                preset(n)
                close()
              },
            ])}
          >
            Presets ▾
          </Btn>
        </div>
        <div className="inline">
          {['Copy', 'Paste', 'Reset'].map((k) => (
            <Btn key={k} title={k + ' pose'} click={() => pose(k)}>
              {k} pose
            </Btn>
          ))}
        </div>
        <div className="inline">
          {['Duplicate', 'Delete'].map((k) => (
            <Btn key={k} title={k + ' key'} click={() => pose(k)}>
              {k} key
            </Btn>
          ))}
        </div>
      </>
    ),
    Import: (
      <>
        <p>
          Open a GLB, glTF or OBJ as a new project. Include external buffers and
          textures in the same selection.
        </p>
        {apply('Choose model files', importModel)}
      </>
    ),
    Export: (
      <>
        <label>
          Format
          <Select
            list={['glb', 'gltf', 'obj']}
            value={format}
            pick={formatAs}
          />
        </label>
        <label>
          Scale
          <Num
            value={cfg.scale}
            min={0.001}
            onChange={(scale) => update({ ...cfg, scale })}
          />
        </label>
        {(
          [
            'selection',
            'zUp',
            'modifiers',
            'textures',
            'bones',
            'animation',
          ] as const
        ).map((k, i) =>
          format === 'obj' && i > 2 ? null : (
            <label key={k}>
              {
                [
                  'Selected objects only',
                  'Z up',
                  'Apply modifiers',
                  'Include textures',
                  'Include skeleton',
                  'Include animation',
                ][i]
              }
              <input
                type="checkbox"
                checked={cfg[k]}
                onChange={() => update({ ...cfg, [k]: !cfg[k] })}
              />
            </label>
          ),
        )}
        <p>
          Exports use triangles.{' '}
          {format === 'obj'
            ? 'OBJ exports geometry, normals and UVs.'
            : 'Use GLB for a single game asset.'}
        </p>
        {apply('Export ' + format.toUpperCase(), () =>
          exportModel(format, cfg),
        )}
      </>
    ),
    Guide: (
      <>
        <p>
          Right-drag to orbit, middle-drag to pan and scroll to zoom.
          Shift-click adds to the selection. Press F to frame it.
        </p>
        <p>
          Use G, R or S, then drag the handles. Tab opens Edit mode. Choose
          vertex, edge or face selection with 1, 2 or 3. Select a face and press
          E to extrude.
        </p>
        <p>
          Pick a palette color and brush a face in Paint mode. In Animate, move
          to a frame and transform a part to create a key.
        </p>
        <Btn title="Keys" click={() => dialog('Shortcuts')}>
          Keyboard shortcuts
        </Btn>
      </>
    ),
    Shortcuts: (
      <>
        {Object.keys(shortcuts).map((k) => (
          <label key={k}>
            {k}
            <input
              defaultValue={shortcuts[k]}
              onBlur={(e) => {
                shortcuts[k] = e.target.value
                localStorage.setItem('shortcuts', JSON.stringify(shortcuts))
              }}
            />
          </label>
        ))}
      </>
    ),
  }
  return (
    <div
      className={title === 'Mesh operation' ? 'scrim preview' : 'scrim'}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div role="dialog" className="dialog">
        <div className="inline">
          <h3>{title}</h3>
          <Btn title="Close" icon={X} click={close} />
        </div>
        {panels[title]}
      </div>
    </div>
  )
}

import { operate } from '../core/ops'
import { tell } from '../state'
function Recent() {
  const [names, list] = useState<string[]>([])
  useEffect(() => {
    void recent().then(list).catch(tell)
  }, [])
  return names.length ? (
    names.map((name) => (
      <Btn key={name} title={name} click={() => open('recent:' + name)}>
        {name}
      </Btn>
    ))
  ) : (
    <p>No saved projects yet.</p>
  )
}
function Operation() {
  const [op, pick] = useState('Extrude'),
    [value, adjust] = useState(0.2),
    [error, warn] = useState('')
  const s = get(),
    o = active()
  useEffect(() => {
    if (s.mode !== 'Edit' || !o?.mesh || o.locked) return
    try {
      const g = structuredClone(o.mesh)
      operate(g, op, s.component, s.parts, value, s.material, s.axis)
      window.dispatchEvent(new CustomEvent('preview', { detail: g }))
      warn('')
    } catch (e) {
      warn(String(e))
    }
    return () => {
      window.dispatchEvent(new CustomEvent('preview'))
    }
  }, [op, value])
  if (s.mode !== 'Edit' || !o?.mesh || o.locked)
    return <p>In Edit mode, select geometry on an unlocked mesh first.</p>
  return (
    <>
      <Select
        list={[
          'Extrude',
          'Inset',
          'Bevel',
          'Knife',
          'Duplicate',
          'Merge by distance',
        ]}
        value={op}
        pick={pick}
      />
      <label>
        {['Inset', 'Bevel', 'Knife'].includes(op) ? 'Fraction' : 'Distance'}
        <Num value={value} onChange={adjust} step={0.01} />
      </label>
      <input
        type="range"
        min={op === 'Extrude' || op === 'Duplicate' ? -2 : 0.001}
        max={1}
        step={0.001}
        value={value}
        onChange={(e) => adjust(+e.target.value)}
      />
      {error ? (
        <p>{error}</p>
      ) : (
        <Btn
          title="Apply"
          cls="primary"
          click={() => {
            meshAction(op, value)
            close()
          }}
        >
          Apply
        </Btn>
      )}
    </>
  )
}
