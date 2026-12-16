import * as L from 'lucide-react'
import { useState } from 'react'
import {
  active,
  change,
  edit,
  fields,
  put,
  sample,
  select,
  set,
  useStore,
  camera,
  add,
  group,
  duplicate,
} from '../state'
import { descendants, mat, obj, reparent, type Obj } from '../core/model'
import { evaluate, modifiers } from '../core/ops'
import { meshAction } from '../actions'
import { Btn, Num, Resize, Section, dialog, popup } from './widgets'
export function Tree() {
  const { p, ids } = useStore(),
    [search, query] = useState(''),
    [show, toggle] = useState(false),
    [collapsed, fold] = useState<string[]>([]),
    [height, size] = useState(301)
  function row(o: Obj, d: number): React.ReactNode {
    const children = p.objects.filter((a) => a.parent === o.id),
      closed = collapsed.includes(o.id),
      Icon = o.bone ? L.Bone : o.mesh ? L.Box : L.Boxes
    return (
      <div key={o.id}>
        <div
          draggable
          onDragStart={(e) => e.dataTransfer.setData('object', o.id)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            const id = e.dataTransfer.getData('object')
            if (id) change('Parent', (child, p) => reparent(p, child, o.id), id)
          }}
          className={
            'treeRow ' +
            (ids.includes(o.id) ? 'selected ' : '') +
            (o.hidden ? 'hidden' : '')
          }
          style={{ paddingLeft: 7 + d * 16 }}
          onClick={(e) => {
            set({ referencePanel: false })
            select(o.id, e.shiftKey || e.ctrlKey)
          }}
          onDoubleClick={() => camera('Frame')}
          onContextMenu={(e) => {
            e.preventDefault()
            select(o.id)
            popup(e.clientX, e.clientY, [
              ['Frame', () => camera('Frame')],
              ['Duplicate', duplicate],
              ['Unparent', () => change('Unparent', (o, p) => reparent(p, o))],
              ['Move up', () => reorder(-1)],
              ['Move down', () => reorder(1)],
              ['Delete', () => dialog('Delete')],
            ])
          }}
        >
          <button
            onClick={(e) => {
              e.stopPropagation()
              fold(
                closed
                  ? collapsed.filter((i) => i !== o.id)
                  : [...collapsed, o.id],
              )
            }}
          >
            {children.length > 0 &&
              (closed ? <L.ChevronRight /> : <L.ChevronDown />)}
          </button>
          <Icon />
          <span>{o.name}</span>
          {(['hidden', 'locked'] as const).map((k) => {
            const Icon =
              k === 'hidden'
                ? o.hidden
                  ? L.EyeOff
                  : L.Eye
                : o.locked
                  ? L.Lock
                  : L.LockOpen
            return (
              <button
                key={k}
                title={k === 'hidden' ? 'Toggle visibility' : 'Toggle lock'}
                onClick={(e) => {
                  e.stopPropagation()
                  edit('Toggle ' + k, (p) => {
                    p.objects.find((a) => a.id === o.id)![k] = !o[k]
                  })
                }}
              >
                <Icon />
              </button>
            )
          })}
        </div>
        {!closed && !search && children.map((a) => row(a, d + 1))}
      </div>
    )
  }
  function reorder(step: number) {
    change('Reorder', (o, p) => {
      const i = p.objects.indexOf(o)
      p.objects.splice(i, 1)
      p.objects.splice(Math.max(0, i + step), 0, o)
    })
  }
  return (
    <div className="tree" style={{ height: height || 38 }}>
      <div className="paneTitle">
        <Btn
          title="Toggle hierarchy"
          icon={height ? L.ChevronDown : L.ChevronRight}
          click={() => size(height ? 0 : 300)}
        />
        <L.Layers3 />
        Scene
        <span />
        <Btn
          title="Search"
          icon={L.Search}
          on={show}
          click={() => {
            toggle(!show)
            query('')
          }}
        />
        <Btn
          title="Create"
          icon={L.Plus}
          items={[
            ['Mesh', () => dialog('Add mesh')],
            ['Group selection', group],
            ['Empty group', () => add(obj('Group'))],
            ['Character', () => dialog('Character')],
          ]}
        />
      </div>
      {height > 0 && (
        <>
          {show && (
            <input
              autoFocus
              placeholder="Search scene"
              value={search}
              onChange={(e) => query(e.target.value)}
            />
          )}
          <div className="rows">
            {p.objects
              .filter((o) =>
                search
                  ? o.name.toLowerCase().includes(search.toLowerCase())
                  : !o.parent,
              )
              .map((o) => row(o, 0))}
          </div>
          <Resize vertical change={(d) => size(Math.max(90, height - d))} />
        </>
      )}
    </div>
  )
}
export function Palette() {
  const { p, material, mode, parts } = useStore(),
    m = p.materials[material],
    o = active()
  function addMat(copy: boolean) {
    edit('New material', (p) => {
      p.materials.push(
        copy
          ? { ...m, name: m.name + ' copy' }
          : mat('Material ' + (p.materials.length + 1), '#79b8ff'),
      )
    })
    set({ material: p.materials.length })
  }
  function assign(i: number) {
    set({ material: i })
    if (mode === 'Edit' && parts.length) meshAction('Assign')
    else if (o?.mesh && mode === 'Object')
      change('Assign material', (a) => {
        for (const f of a.mesh!.faces) f.m = i
      })
  }
  return (
    <Section
      title="Material"
      icon={L.SwatchBook}
      action={
        <>
          <Btn
            title="Duplicate material"
            icon={L.Copy}
            click={() => addMat(true)}
          />
          <Btn title="New material" icon={L.Plus} click={() => addMat(false)} />
        </>
      }
    >
      <div className="inline">
        <input
          type="color"
          title="Edit color"
          value={m.color}
          onChange={(e) =>
            edit(
              'Color',
              (p) => {
                p.materials[material].color = e.target.value
              },
              undefined,
              true,
            )
          }
        />
        <input
          key={material + m.name}
          defaultValue={m.name}
          onBlur={(e) =>
            edit('Rename material', (p) => {
              p.materials[material].name = e.target.value
            })
          }
        />
        <Btn
          title="Material settings"
          icon={L.Settings2}
          click={() => dialog('Material')}
        />
      </div>
      <div className="palette">
        {p.materials.map((m, i) => (
          <button
            key={i}
            title={m.name}
            className={i === material ? 'chosen' : ''}
            style={{ background: m.color }}
            onClick={() => set({ material: i })}
          />
        ))}
      </div>
      {(mode === 'Object' || mode === 'Edit') && o?.mesh && (
        <button className="wide" onClick={() => assign(material)}>
          Assign to {mode === 'Object' ? 'object' : 'selected faces'}
        </button>
      )}
    </Section>
  )
}
export function Inspector() {
  const s = useStore(),
    o = active(),
    p = s.p
  if (!o)
    return (
      <div className="scroll">
        <Palette />
      </div>
    )
  const t = s.mode === 'Animate' ? sample(o, p.clips[s.clip], s.frame) : o
  return (
    <div className="scroll" key={o.id}>
      <div className="name">
        <L.Box />
        <input
          defaultValue={o.name}
          key={o.name}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
          onBlur={(e) =>
            change('Rename', (o) => {
              o.name = e.target.value.trim() || o.name
            })
          }
        />
        <Btn
          icon={L.Focus}
          title="Frame selected (F)"
          click={() => camera('Frame')}
        />
      </div>
      {['Paint', 'Edit'].includes(s.mode) && (
        <Section
          title={s.mode === 'Paint' ? 'Paint' : s.component + ' selection'}
          icon={s.mode === 'Paint' ? L.Brush : L.Pentagon}
        >
          {s.mode === 'Paint' ? (
            <label>
              Radius
              <Num
                value={s.brush}
                min={0}
                onChange={(brush) => set({ brush })}
              />
            </label>
          ) : (
            <>
              <label>
                {s.parts.length} selected
                <Btn title="All" click={() => meshAction('All')}>
                  All
                </Btn>
                <Btn title="Invert" click={() => meshAction('Invert')}>
                  Invert
                </Btn>
              </label>
              <label>
                Symmetry
                <select
                  value={s.axis}
                  onChange={(e) => set({ axis: +e.target.value })}
                >
                  {['Off', 'X', 'Y', 'Z'].map((k, i) => (
                    <option key={k} value={i - 1}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Vertex snap
                <input
                  type="checkbox"
                  checked={s.vertexSnap}
                  onChange={() => set({ vertexSnap: !s.vertexSnap })}
                />
              </label>
              <label>
                Edge snap
                <input
                  type="checkbox"
                  checked={s.edgeSnap}
                  onChange={() => set({ edgeSnap: !s.edgeSnap })}
                />
              </label>
              <label>
                Soft radius
                <Num
                  value={s.falloff}
                  min={0}
                  onChange={(falloff) => set({ falloff })}
                />
              </label>
            </>
          )}
          <button className="wide" onClick={() => dialog('UV & texture')}>
            UV & texture editor
          </button>
        </Section>
      )}
      {s.tool === 'Weight paint' && (
        <Section icon={L.Brush} title="Weight paint">
          <label>
            Brush radius
            <Num value={s.brush} min={0} onChange={(brush) => set({ brush })} />
          </label>
          <small>Click to add weight. Shift-click to remove.</small>
        </Section>
      )}
      {s.mode === 'Paint' && <Palette />}
      <Section
        title="Transform"
        icon={L.Move3D}
        action={
          <Btn
            icon={L.RotateCcw}
            title="Reset transforms"
            click={() => change('Reset', (o, p) => put(o, p, obj('')))}
          />
        }
      >
        {fields.map((k) => (
          <div className="field" key={k}>
            <span>{k[0].toUpperCase() + k.slice(1)}</span>
            {['X', 'Y', 'Z'].map((x, i) => (
              <div key={x}>
                <b>{x}</b>
                <Num
                  label={k + x}
                  step={k === 'rotation' ? 5 : 0.1}
                  value={t[k][i]}
                  onChange={(v) => {
                    if (v !== t[k][i])
                      change(k, (o, p) => {
                        const pose = {
                          position: t.position,
                          rotation: t.rotation,
                          scale: t.scale,
                          [k]: t[k].map((n, j) => (i === j ? v : n)),
                        }
                        put(o, p, pose)
                      })
                  }}
                />
              </div>
            ))}
          </div>
        ))}
      </Section>
      {s.mode !== 'Paint' && <Palette />}
      {o.mesh && (
        <Section
          title="Modifiers"
          icon={L.Wrench}
          action={
            <Btn
              icon={L.Plus}
              title="Add modifier"
              items={modifiers.map((kind) => [
                kind,
                () =>
                  change(kind, (o) => {
                    o.mods.push({
                      kind,
                      axis: 0,
                      enabled: true,
                      value: kind === 'Array' ? 1.5 : 0.1,
                    })
                  }),
              ])}
            />
          }
        >
          {o.mods.map((m, i) => (
            <div key={i} className="inline">
              {m.kind}
              {['Array', 'Mirror'].includes(m.kind) && (
                <select
                  value={m.axis}
                  onChange={(e) =>
                    change('Axis', (o) => {
                      o.mods[i].axis = +e.target.value
                    })
                  }
                >
                  {['X', 'Y', 'Z'].map((x, j) => (
                    <option value={j} key={x}>
                      {x}
                    </option>
                  ))}
                </select>
              )}
              {!['Subdivision', 'Mirror'].includes(m.kind) && (
                <Num
                  value={m.value}
                  onChange={(v) =>
                    change('Modifier', (o) => {
                      o.mods[i].value = v
                    })
                  }
                />
              )}
              <Btn
                icon={m.enabled ? L.Eye : L.EyeOff}
                title="Toggle modifier"
                click={() =>
                  change('Toggle', (o) => {
                    o.mods[i].enabled = !m.enabled
                  })
                }
              />
              <Btn
                icon={L.Check}
                title="Apply through this modifier"
                click={() =>
                  change('Apply', (o) => {
                    o.mesh = evaluate(o.mesh!, o.mods.splice(0, i + 1))
                  })
                }
              />
              <Btn
                icon={L.X}
                title="Remove"
                click={() =>
                  change('Remove', (o) => {
                    o.mods.splice(i, 1)
                  })
                }
              />
            </div>
          ))}
        </Section>
      )}
      <Section title="Object" icon={L.Box} open={false}>
        <label>
          Parent
          <select
            value={o.parent ?? ''}
            onChange={(e) =>
              change('Parent', (o, p) =>
                reparent(p, o, e.target.value || undefined),
              )
            }
          >
            <option value="">None</option>
            {p.objects
              .filter((a) => !descendants(p, [o.id]).has(a.id))
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
        </label>
        {o.mesh && (
          <label>
            Smooth shading
            <input
              type="checkbox"
              checked={!!o.smooth}
              onChange={() =>
                change('Smooth', (o) => {
                  o.smooth = !o.smooth
                })
              }
            />
          </label>
        )}
      </Section>
    </div>
  )
}
