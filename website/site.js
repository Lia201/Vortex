const one = (s) => document.querySelector(s)
function group(selector, callback) {
  const buttons = document.querySelectorAll(selector)
  buttons.forEach((b) =>
    b.addEventListener('click', () => {
      buttons.forEach((el) => el.setAttribute('aria-pressed', String(el === b)))
      callback(b)
    }),
  )
}
group('[data-mode]', (b) =>
  one('.art').classList.toggle('wired', b.dataset.mode === 'wire'),
)
const demos = {
  editor:
    'Start from a character template or an empty scene. Edit each part, choose a palette and preview the result in the viewport.',
  references:
    'Trace a drawing with the pen tool. Line up the front and side views, lock each reference and turn your points into editable faces.',
  edit: 'Switch between vertices, edges and faces. Extrude a selection, inset details and mirror changes across an axis.',
  rig: 'Build a skeleton from your character parts, adjust the joints and paint how much influence each bone has.',
  animate:
    'Pose the character, key the movement and scrub through the clip. Start from a walk cycle or make your own.',
}
group('[data-demo]', (b) => {
  const id = b.dataset.demo
  one('#screen').src = './assets/' + id + '.jpg'
  one('#screen').alt =
    'Fox Ranger in the Vortex ' + b.textContent + ' workspace'
  one('#description').textContent = demos[id]
})
const menu = one('#menu')
function toggle(open) {
  menu.setAttribute('aria-expanded', String(open))
  one('#links').classList.toggle('open', open)
}
menu?.addEventListener('click', () =>
  toggle(menu.getAttribute('aria-expanded') !== 'true'),
)
one('#links')?.addEventListener('click', () => toggle(false))
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && menu) toggle(false)
})
