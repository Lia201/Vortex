import * as L from 'lucide-react'
import { useState } from 'react'
import { edit, get, key, mode, sample, set, useStore } from '../state'
import { clip } from '../core/model'
import { Btn, Num, Resize, dialog } from './widgets'
export function addKey() {
  const s = get()
  edit('Keyframe', (p) => {
    const c = p.clips[s.clip]
    for (const o of p.objects)
      if (s.ids.includes(o.id)) key(c, o.id, s.frame, sample(o, c, s.frame))
  })
  mode('Animate')
}
export function play() {
  const s = get()
  set({
    mode: 'Animate',
    playing: !s.playing,
    frame: s.frame >= s.p.clips[s.clip].end ? 0 : s.frame,
  })
}
export function Timeline() {
  const s = useStore(),
    c = s.p.clips[s.clip],
    [height, resize] = useState(112)
  const jump = (frame: number) =>
    set({ frame, mode: 'Animate', playing: false })
  const times = [
    ...new Set(c.keys.filter((k) => s.ids.includes(k.id)).map((k) => k.time)),
  ].sort((a, b) => a - b)
  const gap = Math.max(5, Math.ceil(c.end / 75) * 5)
  return (
    <div className="timeline" style={{ height: height || 38 }}>
      <Resize
        vertical
        change={(d) =>
          resize(Math.max(86, Math.min(innerHeight * 0.45, height + d)))
        }
      />
      <div className="timebar">
        <Btn
          title="Toggle timeline"
          icon={height ? L.ChevronDown : L.ChevronUp}
          click={() => resize(height ? 0 : 112)}
        />
        <L.Clapperboard />
        <strong>Timeline</strong>
        <select
          value={s.clip}
          onChange={(e) => set({ clip: +e.target.value, frame: 0 })}
        >
          {s.p.clips.map((c, i) => (
            <option key={i} value={i}>
              {c.name}
            </option>
          ))}
        </select>
        <Btn
          title="Clip settings"
          icon={L.Settings2}
          click={() => dialog('Animation')}
        />
        <span />
        <Btn title="First frame" icon={L.SkipBack} click={() => jump(0)} />
        <Btn title="Stop" icon={L.Square} click={() => jump(0)} />
        <Btn
          title="Previous key"
          icon={L.ChevronLeft}
          click={() => jump(times.findLast((t) => t < s.frame) ?? 0)}
        />
        <Btn
          title={s.playing ? 'Pause' : 'Play'}
          cls="play"
          icon={s.playing ? L.Pause : L.Play}
          click={play}
        />
        <Btn
          title="Next key"
          icon={L.ChevronRight}
          click={() => jump(times.find((t) => t > s.frame) ?? c.end)}
        />
        <Btn
          title="Last frame"
          icon={L.SkipForward}
          click={() => jump(c.end)}
        />
        <Btn
          title="Loop"
          on={s.loop}
          icon={L.Repeat2}
          click={() => set({ loop: !s.loop })}
        />
        <span />
        <Btn title="Insert key" icon={L.DiamondPlus} click={addKey} />
        <Num
          label="Frame"
          value={s.frame}
          min={0}
          max={c.end}
          step={1}
          onChange={(v) => jump(Math.round(v))}
        />
        <small>/ {c.end}</small>
        <i />
        <button onClick={() => dialog('Animation')}>
          {c.fps} fps
          <L.ChevronDown />
        </button>
      </div>
      {height > 0 && (
        <div
          className="ruler"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            jump(
              Math.round(
                (c.end *
                  (e.clientX - e.currentTarget.getBoundingClientRect().left)) /
                  e.currentTarget.clientWidth,
              ),
            )
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              jump(
                Math.min(
                  c.end,
                  Math.max(
                    0,
                    Math.round(
                      (c.end *
                        (e.clientX -
                          e.currentTarget.getBoundingClientRect().left)) /
                        e.currentTarget.clientWidth,
                    ),
                  ),
                ),
              )
          }}
        >
          <div
            className="ticks"
            style={{ backgroundSize: (100 * gap) / c.end / 5 + '% 7px' }}
          />
          {Array.from({ length: 1 + Math.floor(c.end / gap) }, (_, i) => (
            <div
              key={i}
              className="tick"
              style={{ left: (100 * i * gap) / c.end + '%' }}
            >
              {i * gap}
            </div>
          ))}
          {times.map((t) => (
            <div
              key={t}
              className="key"
              style={{ left: (t * 100) / c.end + '%' }}
            />
          ))}
          <div
            className="playhead"
            style={{ left: (100 * s.frame) / c.end + '%' }}
          >
            <b>{s.frame}</b>
          </div>
        </div>
      )}
    </div>
  )
}
export function newClip() {
  const i = get().p.clips.length
  edit('New clip', (p) => {
    p.clips.push(clip('Action ' + (i + 1)))
  })
  set({ clip: i, frame: 0 })
  mode('Animate')
}
