// input.js — keyboard and mouse, translated into game intentions.
// The mouse aims and sweeps; holding mouse or Space charges the weight
// and then works the brushes; Z/X choose the turn. This module only
// reports — main.js decides what an intention means in each phase.

export function attachInput(canvas, handlers) {
  const input = {
    mouseX: 640,
    mouseY: 232,
    mouseDown: false,
    spaceDown: false,
    keys: new Set(),
  };

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  canvas.addEventListener('mousemove', (event) => {
    const point = toCanvas(event);
    input.mouseX = point.x;
    input.mouseY = point.y;
    handlers.onAim(point.x, point.y);
  });

  canvas.addEventListener('mousedown', (event) => {
    const point = toCanvas(event);
    input.mouseDown = true;
    handlers.onPress(point.x, point.y);
  });

  window.addEventListener('mouseup', () => {
    if (input.mouseDown) handlers.onRelease();
    input.mouseDown = false;
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    input.keys.add(key);
    if (key === ' ') {
      event.preventDefault();
      input.spaceDown = true;
      handlers.onPress(input.mouseX, input.mouseY);
    } else if (key === 'z') handlers.onSpin(-1);
    else if (key === 'x') handlers.onSpin(1);
    else if (key === 'arrowleft') handlers.onNudgeAim(-1);
    else if (key === 'arrowright') handlers.onNudgeAim(1);
    else if (key === 'enter') handlers.onConfirm();
    else if (key === 'r') handlers.onRestart();
    else if (key === 'm') handlers.onMute();
    else if (key === 'h') handlers.onHelp();
  });

  window.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    input.keys.delete(key);
    if (key === ' ') {
      input.spaceDown = false;
      handlers.onRelease();
    }
  });

  // The sweepers work while either the mouse or Space is held.
  input.isHolding = () => input.mouseDown || input.spaceDown;
  return input;
}
