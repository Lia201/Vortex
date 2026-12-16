import { blank, readProject } from './core/model'
import {
  serialize,
  currentRevision,
  get,
  markSaved,
  reset,
  set,
  tell,
  useStore,
} from './state'
declare global {
  interface Window {
    desktop?: (
      action: string,
      data?: string | Uint8Array,
      file?: string,
    ) => Promise<any>
  }
}
export function choose(accept: string, multiple = false) {
  return new Promise<File[]>((resolve) => {
    const el = document.createElement('input')
    el.type = 'file'
    el.accept = accept
    el.multiple = multiple
    el.onchange = () => resolve(Array.from(el.files ?? []))
    el.oncancel = () => resolve([])
    el.click()
  })
}
export async function download(file: string, data: string | ArrayBuffer) {
  if (window.desktop)
    return window.desktop(
      'export',
      typeof data === 'string' ? data : new Uint8Array(data),
      file,
    )
  const el = document.createElement('a')
  el.href = URL.createObjectURL(new Blob([data]))
  el.download = file
  el.click()
  setTimeout(() => URL.revokeObjectURL(el.href), 1000)
  return true
}
const accept = () => !get().dirty || confirm('Discard unsaved changes?')
export function fresh() {
  if (accept()) reset(blank())
}
const storage = new Promise<IDBDatabase>((resolve, reject) => {
  const req = indexedDB.open('vortex-projects', 1)
  req.onupgradeneeded = () => req.result.createObjectStore('files')
  req.onsuccess = () => resolve(req.result)
  req.onerror = () => reject(req.error)
})
async function cache(key: string, value?: string | null) {
  const db = await storage
  return new Promise<string | undefined>((resolve, reject) => {
    const transaction = db.transaction(
        'files',
        value === undefined ? 'readonly' : 'readwrite',
      ),
      store = transaction.objectStore('files')
    const req =
      value === undefined
        ? store.get(key)
        : value === null
          ? store.delete(key)
          : store.put(value, key)
    transaction.oncomplete = () => resolve(req.result as string)
    transaction.onabort = () => reject(transaction.error)
  })
}
export const discard = () => cache('backup', null).catch(tell)
async function remember(data: string) {
  const index = JSON.parse((await cache('index')) ?? '[]') as string[],
    name = readProject(data).name
  const names = [name, ...index.filter((k) => k !== name)]
  if (names.length > 6) await cache('recent:' + names.pop(), null)
  await cache('recent:' + name, data)
  await cache('index', JSON.stringify(names))
}
export const recent = async () =>
  JSON.parse((await cache('index')) ?? '[]') as string[]
export async function open(source = 'open') {
  try {
    const file =
      source === 'initial'
        ? await window.desktop?.('initial')
        : source.startsWith('recent:') || source === 'backup'
          ? { data: await cache(source) }
          : window.desktop
            ? await window.desktop('open')
            : { data: await (await choose('.vortex'))[0]?.text() }
    if (!file?.data) return
    const p = readProject(file.data)
    if (!accept()) return
    reset(p, file.path, source === 'backup')
    if (source !== 'backup') void remember(file.data).catch(tell)
  } catch (e) {
    tell(e)
  }
}
export async function save(as = false) {
  try {
    const { p, path } = get(),
      data = serialize(),
      rev = currentRevision()
    const file = window.desktop
      ? await window.desktop('save', data, as ? '' : path)
      : (await download(p.name + '.vortex', data)) && p.name + '.vortex'
    if (!file) return
    markSaved(rev, file)
    void remember(data).catch(tell)
    if (!get().dirty) void discard()
    tell('Project saved')
  } catch (e) {
    tell(e)
  }
}
export function watch() {
  window.addEventListener('beforeunload', (e) => {
    if (get().dirty) {
      e.preventDefault()
      e.returnValue = true
    }
  })
  let timer: number
  useStore.subscribe((s, b) => {
    if (s.p === b.p) return
    clearTimeout(timer)
    if (!s.dirty) {
      void discard()
      return
    }
    timer = window.setTimeout(() => {
      if (get().dirty)
        void cache('backup', serialize()).catch(() =>
          tell('Recovery storage full. Save the project to disk.'),
        )
    }, 1500)
  })
  void cache('backup')
    .then((data) => {
      if (data) set({ dialog: 'Recovery' })
      else void open('initial')
    })
    .catch(tell)
}
