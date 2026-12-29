const KEYS = {
  ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right', ShiftLeft: 'nitro', ShiftRight: 'nitro', Space: 'drift',
};
const held = new Set();

export function initInput(onAction) {
  addEventListener('keydown', e => {
    if (e.target.matches('input, select, button')) return;
    if (KEYS[e.code]) { held.add(KEYS[e.code]); e.preventDefault(); }
    else if (!e.repeat) onAction(e.code);
  });
  addEventListener('keyup', e => held.delete(KEYS[e.code]));
  addEventListener('blur', () => held.clear());
  for (const b of document.querySelectorAll('#touch button')) {
    b.addEventListener('pointerdown', e => { e.preventDefault(); held.add(b.dataset.key); });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(type, () => held.delete(b.dataset.key));
  }
}

export const readInput = () => ({
  gas: held.has('gas'), brake: held.has('brake'), nitro: held.has('nitro'), drift: held.has('drift'),
  steer: (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0),
});
