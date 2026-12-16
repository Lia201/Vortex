import { createRoot } from 'react-dom/client'
import { useEffect, useState, useRef, useMemo } from 'react'
import * as L from 'lucide-react'
import {
  get,
  active,
  camera,
  duplicate,
  edit,
  group,
  history,
  mode,
  modes,
  components,
  pivot,
  select,
  set,
  useStore,
} from './state'
import { create, join, meshAction, operations } from './actions'
import { fresh, open, save, watch } from './files'
import { edges } from './core/model'
import { shapes } from './core/shapes'
import { mount } from './viewport'
import { Btn, Menu, Resize, dialog, popup, type Items } from './ui/widgets'
import { Tree, Inspector } from './ui/Inspector'
import { Timeline, addKey, play, newClip } from './ui/Timeline'
import { Dialog } from './ui/Dialog'
import { References } from './ui/References'
import { addReferences, finishTrace, startTrace } from './references'
import './style.css'
const actions: Record<string, () => unknown> = {
  'New project': fresh,
  'Open project': () => open(),
  Save: () => save(),
  'Save as': () => save(true),
  Undo: () => history(),
  Redo: () => history(true),
  Duplicate: () =>
    get().mode === 'Edit' ? meshAction('Duplicate') : duplicate(),
  Delete: () => dialog('Delete'),
  'Select all': () =>
    get().mode === 'Edit'
      ? meshAction('All')
      : set({
          ids: get()
            .p.objects.filter((o) => !o.locked && !o.hidden)
            .map((o) => o.id),
        }),
  'Toggle edit': () => mode(get().mode === 'Edit' ? 'Object' : 'Edit'),
  Frame: () => camera('Frame'),
  Play: play,
  ...Object.fromEntries(
    ['Move', 'Rotate', 'Scale', 'Select'].map((tool) => [
      tool,
      () => set({ tool }),
    ]),
  ),
  ...Object.fromEntries(
    components.map((component) => [
      component,
      () => {
        mode('Edit')
        set({ component })
      },
    ]),
  ),
  ...Object.fromEntries(
    operations
      .filter((o) => !['Delete', 'Duplicate'].includes(o))
      .map((op) => [op, () => meshAction(op)]),
  ),
}
export const shortcuts: Record<string, string> = Object.assign(
  {
    'New project': 'Ctrl+N',
    'Open project': 'Ctrl+O',
    Save: 'Ctrl+S',
    'Save as': 'Ctrl+Shift+S',
    Undo: 'Ctrl+Z',
    Redo: 'Ctrl+Shift+Z',
    Duplicate: 'Shift+D',
    Delete: 'X',
    'Select all': 'A',
    'Toggle edit': 'Tab',
    Move: 'G',
    Rotate: 'R',
    Scale: 'S',
    Select: 'Q',
    Frame: 'F',
    Vertex: '1',
    Edge: '2',
    Face: '3',
    Extrude: 'E',
    Inset: 'I',
    Knife: 'K',
    Play: 'Space',
  },
  JSON.parse(localStorage.getItem('shortcuts') || '{}'),
)
function keydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    if (get().tool === 'Place vertex') set({ tool: 'Select', parts: [] })
    camera('Cancel')
    dialog('')
    return
  }
  if (
    get().dialog ||
    /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)
  )
    return
  if (e.key === 'Enter' && get().tool === 'Place vertex') {
    e.preventDefault()
    finishTrace()
    return
  }
  const k =
    (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') +
    (e.shiftKey ? 'Shift+' : '') +
    (e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key)
  const name = Object.keys(shortcuts).find((n) => shortcuts[n] === k)
  if (name) {
    e.preventDefault()
    actions[name]()
  } else if (k === 'Delete') dialog('Delete')
}
function App() {
  const s = useStore(),
    o = active(),
    [width, size] = useState(313),
    [tools, show] = useState(true)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    window.addEventListener('keydown', keydown)
    const cleanup = mount(ref.current!)
    return () => {
      cleanup()
      window.removeEventListener('keydown', keydown)
    }
  }, [])
  const stats = useMemo(
    () =>
      s.p.objects.reduce(
        (a, o) => {
          const g = o.mesh
          if (g) {
            a[0] += g.verts.length
            a[1] += edges(g).size
            a[2] += g.faces.length
            a[3] += g.faces.reduce((n, f) => n + f.v.length - 2, 0)
          }
          return a
        },
        [0, 0, 0, 0],
      ),
    [s.p],
  )
  const item = (label: string): Items[number] => [
    label,
    actions[label],
    shortcuts[label],
  ]
  const objectItems: Items = [
    item('Duplicate'),
    ['Group', group],
    ['Join meshes', join],
    ['Origin to geometry', () => pivot(true)],
    ['Origin to world', () => pivot(false)],
    item('Delete'),
  ]
  const mesh: Items = [
    ['Adjust operation', () => dialog('Mesh operation')],
    ...operations.map(item),
  ]
  const view: Items = [
    item('Frame'),
    ...['All', 'Front', 'Back', 'Top', 'Bottom', 'Left', 'Right', 'Home'].map(
      (v): Items[number] => [v, () => camera(v)],
    ),
    [
      'World axes',
      () =>
        edit('Axes', (p) => {
          p.view.axes = !p.view.axes
        }),
    ],
    ['Viewport settings', () => dialog('Viewport')],
  ]
  const menus: Record<string, Items> = {
    File: [
      ['Add Reference Image', () => addReferences()],
      item('New project'),
      item('Open project'),
      ['Recent projects', () => dialog('Recent projects')],
      item('Save'),
      item('Save as'),
      ['Import model', () => dialog('Import')],
      ['Export model', () => dialog('Export')],
    ],
    Edit: [
      item('Undo'),
      item('Redo'),
      item('Select all'),
      ['Deselect', () => (s.mode === 'Edit' ? set({ parts: [] }) : select())],
      ...objectItems,
    ],
    View: view,
    Mesh: mesh,
    Character: [
      ['Create character', () => dialog('Character')],
      ['Add accessory', () => dialog('Accessory')],
      [
        'Rigging',
        () => {
          mode('Rig')
          dialog('Rigging')
        },
      ],
    ],
    Animation: [
      ['New clip', newClip],
      ['Insert key', addKey],
      ['Edit clip', () => dialog('Animation')],
      item('Play'),
    ],
    Help: [
      ['Editor guide', () => dialog('Guide')],
      ['Keyboard shortcuts', () => dialog('Shortcuts')],
    ],
  }
  const addItems: Items = [
    ['Add Reference Image', () => addReferences()],
    ['New trace mesh', () => startTrace()],
    ...shapes.map((n): Items[number] => [n, () => create(n)]),
    ['Custom dimensions', () => dialog('Add mesh')],
    ['Character', () => dialog('Character')],
  ]
  const toolbar: ([string, L.LucideIcon, () => unknown] | null)[] = [
    ...['Select', 'Move', 'Rotate', 'Scale'].map(
      (n, i): [string, L.LucideIcon, () => unknown] => [
        n,
        [L.MousePointer2, L.Move, L.Rotate3D, L.Scaling][i],
        actions[n],
      ],
    ),
    null,
  ]
  if (s.mode === 'Paint')
    for (const [i, n] of [
      'Brush',
      'Vertex paint',
      'Fill',
      'Replace',
      'Sample',
    ].entries())
      toolbar.push([
        n,
        [
          L.Paintbrush,
          L.PaintbrushVertical,
          L.PaintBucket,
          L.Replace,
          L.Pipette,
        ][i],
        () => set({ tool: n }),
      ])
  else if (s.mode === 'Rig')
    toolbar.push(['Rigging', L.Bone, () => dialog('Rigging')])
  else if (s.mode === 'Animate')
    toolbar.push(
      ['Insert key', L.DiamondPlus, addKey],
      ['Clip', L.Clapperboard, () => dialog('Animation')],
    )
  else
    for (const [i, n] of [
      'Extrude',
      'Inset',
      'Bevel',
      'Knife',
      'Loop cut',
    ].entries())
      toolbar.push([
        n,
        [
          L.BoxSelect,
          L.SquareDashed,
          L.Diamond,
          L.Scissors,
          L.SquareSplitHorizontal,
        ][i],
        actions[n],
      ])
  if (s.mode === 'Edit')
    toolbar.push(['Place vertex', L.PenTool, () => startTrace(false)])
  toolbar.push(
    null,
    ['Add Reference Image', L.ImagePlus, () => addReferences()],
    ['Add mesh', L.Box, () => dialog('Add mesh')],
    ['Character', L.PersonStanding, () => dialog('Character')],
  )
  return (
    <main>
      <header>
        <div className="brand">
          <svg viewBox="0 0 36 32">
            <path fill="#51e1bd" d="M0 2h8l10 18 6-11H14l-4-7h26L18 32Z" />
            <path fill="#258f81" d="M18 20 28 2h8L18 32Z" />
          </svg>
          VORTEX
        </div>
        {Object.entries(menus).map(([n, items]) => (
          <Btn key={n} title={n} items={items}>
            {n}
          </Btn>
        ))}
        <span />
        <button className="filename" onClick={() => dialog('Project')}>
          <L.FileBox />
          {s.path ? s.path.split(/[\\/]/).pop() : s.p.name + '.vortex'}
          {s.dirty ? ' *' : ''}
        </button>
        <span />
        <Btn icon={L.Save} title="Save (Ctrl+S)" click={() => save()} />
        <Btn
          cls="export"
          icon={L.Upload}
          title="Export"
          click={() => dialog('Export')}
        >
          Export
        </Btn>
        {window.desktop && (
          <div className="window">
            {['min', 'max', 'close'].map((a, i) => (
              <Btn
                title={a}
                key={a}
                icon={[L.Minus, L.Square, L.X][i]}
                click={() => window.desktop!(a)}
              />
            ))}
          </div>
        )}
      </header>
      <div className="work">
        <div className="center">
          <nav>
            {modes.map((m, i) => (
              <Btn
                key={m}
                icon={
                  [
                    L.Box,
                    L.SquareDashedMousePointer,
                    L.Brush,
                    L.Bone,
                    L.Clapperboard,
                  ][i]
                }
                title={m}
                on={m === s.mode}
                click={() => mode(m)}
              >
                {m}
              </Btn>
            ))}
            <i />
            <Btn title="Undo (Ctrl+Z)" icon={L.Undo2} click={actions.Undo} />
            <Btn
              title="Redo (Ctrl+Shift+Z)"
              icon={L.Redo2}
              click={actions.Redo}
            />
            <i />
            <Btn title="Add" icon={L.Plus} items={addItems}>
              Add
              <L.ChevronDown />
            </Btn>
            <span />
            <Btn
              title="Transform space"
              icon={s.local ? L.Box : L.Globe}
              click={() => set({ local: !s.local })}
            >
              {s.local ? 'Local' : 'Global'}
            </Btn>
            <Btn
              title="Snap to grid"
              icon={L.Magnet}
              on={s.snap}
              click={() => set({ snap: !s.snap })}
            />
            <i />
            <Btn
              title="Grid"
              icon={L.Grid3X3}
              on={s.p.view.grid}
              click={() =>
                edit('Grid', (p) => {
                  p.view.grid = !p.view.grid
                })
              }
            />
            <Btn
              title="X-ray"
              icon={L.Layers}
              on={s.xray}
              click={() => set({ xray: !s.xray })}
            />
            {['Wireframe', 'Solid', 'Material'].map((n, i) => (
              <Btn
                key={n}
                icon={[L.Box, L.Circle, L.Orbit][i]}
                title={n + ' shading'}
                on={s.shade === n}
                click={() => set({ shade: n })}
              />
            ))}
            <Btn
              title="Toggle inspector"
              icon={L.PanelRight}
              click={() => size(width ? 0 : 313)}
            />
          </nav>
          <div
            className="viewport"
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('Files')) {
                e.preventDefault()
                e.dataTransfer.dropEffect = 'copy'
              }
            }}
            onDrop={(e) => {
              e.preventDefault()
              if (e.dataTransfer.files.length)
                void addReferences([...e.dataTransfer.files])
            }}
            ref={ref}
            onContextMenu={(e) => {
              e.preventDefault()
              if (e.target instanceof HTMLCanvasElement)
                popup(
                  e.clientX,
                  e.clientY,
                  s.mode === 'Edit' ? mesh : objectItems,
                )
            }}
          >
            <div className="tools">
              {tools &&
                toolbar.map((b, i) =>
                  b ? (
                    <Btn
                      key={i}
                      title={
                        b[0] +
                        (shortcuts[b[0]] ? ' (' + shortcuts[b[0]] + ')' : '')
                      }
                      on={s.tool === b[0]}
                      icon={b[1]}
                      click={b[2]}
                    />
                  ) : (
                    <i key={i} />
                  ),
                )}
              <Btn
                title="Toggle tools"
                icon={tools ? L.ChevronsLeft : L.ChevronsRight}
                click={() => show(!tools)}
              />
            </div>
            <div className="caption">
              <Btn title="Camera views" items={view}>
                {s.ortho ? 'Orthographic' : 'User Perspective'}
                <L.ChevronDown />
              </Btn>
              <div>{o?.name ?? 'No selection'}</div>
            </div>
            {['Edit', 'Rig', 'Animate', 'Paint'].includes(s.mode) && (
              <div className="context">
                {s.mode === 'Edit' ? (
                  <>
                    {components.map((n, i) => (
                      <Btn
                        key={n}
                        icon={[L.Dot, L.Slash, L.Pentagon][i]}
                        title={n}
                        on={s.component === n}
                        click={actions[n]}
                      >
                        {n}
                      </Btn>
                    ))}
                    <Btn
                      title="Mesh operations"
                      items={[
                        ['Select loop', () => meshAction('Loop')],
                        ...mesh,
                      ]}
                    >
                      Mesh
                      <L.ChevronDown />
                    </Btn>
                  </>
                ) : (
                  <Btn
                    title="Settings"
                    click={() =>
                      dialog(
                        s.mode === 'Rig'
                          ? 'Rigging'
                          : s.mode === 'Animate'
                            ? 'Animation'
                            : 'UV & texture',
                      )
                    }
                  >
                    {s.mode === 'Rig'
                      ? 'Rigging'
                      : s.mode === 'Animate'
                        ? 'Clip settings'
                        : 'UV & texture'}
                    <L.Settings2 />
                  </Btn>
                )}
              </div>
            )}
            <div className="compass">
              {['Right', 'Top', 'Front', 'Left', 'Bottom', 'Back'].map(
                (n, i) => (
                  <button
                    key={n}
                    data-axis={i}
                    title={n}
                    onClick={() => camera(n)}
                  >
                    {i < 3 ? 'XYZ'[i] : ''}
                  </button>
                ),
              )}
            </div>
            <div className="cam">
              <Btn
                title="Frame selected (F)"
                icon={L.Scan}
                click={actions.Frame}
              />
              <Btn
                icon={L.Box}
                title="Toggle orthographic"
                on={s.ortho}
                click={() => set({ ortho: !s.ortho })}
              />
              <Btn
                title="Reset view"
                icon={L.House}
                click={() => {
                  camera('Home')
                  camera('All')
                }}
              />
            </div>
            {s.tool === 'Place vertex' && (
              <div className="traceHint">
                <span>{s.parts.length} points</span>
                <Btn title="Create face" click={finishTrace}>
                  Create face ↵
                </Btn>
                <Btn
                  title="Stop placing"
                  click={() => set({ tool: 'Select', parts: [] })}
                >
                  Esc
                </Btn>
              </div>
            )}
            <div className="hint">
              <L.Mouse /> RMB Orbit <i /> MMB Pan <i /> Scroll Zoom
            </div>
          </div>
          <Timeline />
        </div>
        {width > 0 && (
          <aside style={{ width }}>
            <Resize
              change={(d) =>
                size(Math.max(265, Math.min(innerWidth * 0.45, width + d)))
              }
            />
            <Tree />
            <References />
            {!s.referencePanel && <Inspector />}
          </aside>
        )}
      </div>
      <footer>
        <L.MousePointer2 />
        {s.tool}
        <i />
        <L.Box />
        {o?.name ?? 'No selection'}
        <span />
        {stats.map((v, i) => (
          <div key={i}>
            {['Verts', 'Edges', 'Faces', 'Tris'][i]}{' '}
            <b>{v.toLocaleString('en-US')}</b>
          </div>
        ))}
        <i />
        Vortex 0.2
      </footer>
      <Menu />
      {s.dialog && <Dialog key={s.dialog} />}{' '}
      {s.notice && <div className="toast">{s.notice}</div>}
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
watch()
