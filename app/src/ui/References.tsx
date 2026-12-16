import * as L from 'lucide-react'
import { get, edit, set, useStore } from '../state'
import { uid } from '../core/model'
import { views, type Reference } from '../core/references'
import {
  addReferences,
  patchReference,
  showView,
  startTrace,
} from '../references'
import { Btn, Num } from './widgets'
export function References() {
  const s = useStore(),
    list = s.p.references,
    r = list.find((a) => a.id === s.referenceId) ?? list[0]
  const patch = (data: Partial<Reference>, group = false) =>
    patchReference(r.id, data, group)
  function duplicate() {
    const copy = { ...r, id: uid(), name: r.name + ' copy', locked: false }
    edit('Duplicate reference', (p) => {
      p.references.push(copy)
    })
    set({ referenceId: copy.id })
  }
  function remove() {
    edit('Remove reference', (p) => {
      p.references = p.references.filter((a) => a.id !== r.id)
    })
    set({ referenceId: get().p.references[0]?.id })
  }
  return (
    <div className={'references' + (s.referencePanel ? ' expanded' : '')}>
      <div className="paneTitle">
        <Btn
          title="Toggle references"
          icon={s.referencePanel ? L.ChevronDown : L.ChevronRight}
          click={() => set({ referencePanel: !s.referencePanel })}
        >
          References <small>{list.length}</small>
        </Btn>
        <span />
        <Btn
          title="Add Reference Image"
          icon={L.ImagePlus}
          click={() => addReferences()}
        />
      </div>
      {s.referencePanel && (
        <div className="refBody">
          <label>
            Center imports at origin
            <input
              type="checkbox"
              checked={s.alignRefs}
              onChange={() => set({ alignRefs: !s.alignRefs })}
            />
          </label>
          {!list.length && (
            <Btn
              title="Import drawings"
              cls="wide"
              click={() => addReferences()}
            >
              Choose or drop images
            </Btn>
          )}
          {list.map((a) => (
            <div key={a.id} className={'refRow ' + (a === r ? 'chosen' : '')}>
              <button
                title={a.name}
                onClick={() => {
                  set({ referenceId: a.id })
                  showView(a.view)
                }}
              >
                <img src={a.image} />
                <span>{a.name}</span>
                <small>{a.view}</small>
              </button>
              <Btn
                icon={a.hidden ? L.EyeOff : L.Eye}
                title={a.hidden ? 'Show reference' : 'Hide reference'}
                click={() => patchReference(a.id, { hidden: !a.hidden })}
              />
              <Btn
                icon={a.locked ? L.Lock : L.LockOpen}
                title={a.locked ? 'Unlock reference' : 'Lock reference'}
                on={a.locked}
                click={() => patchReference(a.id, { locked: !a.locked })}
              />
            </div>
          ))}
          {r && (
            <>
              {!r.locked && (
                <small>
                  Alt-drag to move. Add Shift to scale or Ctrl to rotate.
                </small>
              )}
              <fieldset disabled={r.locked} key={r.id}>
                <label>
                  View
                  <select
                    aria-label="Reference view"
                    value={r.view}
                    onChange={(e) => {
                      const view = e.target.value as Reference['view']
                      patch({ view })
                      showView(view)
                    }}
                  >
                    {['All', ...views].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Opacity
                  <input
                    aria-label="Reference opacity"
                    type="range"
                    value={Math.round(r.opacity * 100)}
                    onChange={(e) =>
                      patch({ opacity: +e.target.value / 100 }, true)
                    }
                  />
                  {Math.round(r.opacity * 100)}%
                </label>
                <div className="inline">
                  <label>
                    X
                    <Num
                      label="Reference X"
                      value={r.x}
                      onChange={(x) => patch({ x })}
                    />
                  </label>
                  <label>
                    Y
                    <Num
                      label="Reference Y"
                      value={r.y}
                      onChange={(y) => patch({ y })}
                    />
                  </label>
                  <Btn
                    icon={L.Crosshair}
                    title="Align to world origin"
                    click={() => patch({ x: 0, y: 0 })}
                  />
                </div>
                <div className="inline">
                  <label>
                    Height
                    <Num
                      label="Reference height"
                      min={0.001}
                      value={r.height}
                      onChange={(height) => patch({ height })}
                    />
                  </label>
                  <label>
                    Angle °
                    <Num
                      label="Reference angle"
                      step={5}
                      value={r.angle}
                      onChange={(angle) => patch({ angle })}
                    />
                  </label>
                </div>
                <div className="inline">
                  <Btn
                    title="Flip horizontally"
                    on={r.flipX}
                    icon={L.FlipHorizontal2}
                    click={() => patch({ flipX: !r.flipX })}
                  />
                  <Btn
                    title="Flip vertically"
                    on={r.flipY}
                    icon={L.FlipVertical2}
                    click={() => patch({ flipY: !r.flipY })}
                  />
                  <Btn
                    title="Draw in front"
                    on={r.front}
                    icon={L.Layers}
                    click={() => patch({ front: !r.front })}
                  >
                    {r.front ? 'Front' : 'Behind'}
                  </Btn>
                  <span />
                  <Btn
                    title="Duplicate reference"
                    icon={L.Copy}
                    click={duplicate}
                  />
                  <Btn
                    title="Delete reference"
                    icon={L.Trash2}
                    click={remove}
                  />
                </div>
              </fieldset>
              <label>
                Mesh opacity
                <input
                  type="range"
                  aria-label="Mesh opacity"
                  value={Math.round(s.meshOpacity * 100)}
                  onChange={(e) => set({ meshOpacity: +e.target.value / 100 })}
                />
                {Math.round(s.meshOpacity * 100)}%
              </label>
              <Btn
                title="New trace mesh"
                cls="wide"
                icon={L.PenTool}
                click={() => {
                  showView(r.view)
                  startTrace()
                }}
              >
                New trace mesh
              </Btn>
              <small>
                Place points in order. Press Enter to create a face, then E to
                extrude.
              </small>
            </>
          )}
        </div>
      )}
    </div>
  )
}
