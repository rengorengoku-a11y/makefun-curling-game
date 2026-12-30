// input.js — keyboard and mouse, mapped to game intents. The brush follows
// the mouse; holding SPACE or the mouse button charges weight while aiming
// and sweeps while a stone slides.

export function createInput(canvas, handlers) {
  const input = {
    mouseX: 700, mouseY: 383, mouseDown: false,
    spaceDown: false, keys: new Set(),
  };

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / rect.width * canvas.width,
      y: (event.clientY - rect.top) / rect.height * canvas.height,
    };
  }

  canvas.addEventListener('mousemove', (event) => {
    const point = toCanvas(event);
    input.mouseX = point.x;
    input.mouseY = point.y;
  });

  canvas.addEventListener('mousedown', (event) => {
    const point = toCanvas(event);
    input.mouseX = point.x;
    input.mouseY = point.y;
    input.mouseDown = true;
    handlers.onPress();
  });

  window.addEventListener('mouseup', () => {
    if (input.mouseDown) handlers.onRelease();
    input.mouseDown = false;
  });

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    input.keys.add(key);
    if (key === ' ') {
      input.spaceDown = true;
      handlers.onPress();
    } else {
      handlers.onKey(key);
    }
  });

  window.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    input.keys.delete(key);
    if (key === ' ') {
      input.spaceDown = false;
      handlers.onRelease();
    }
  });

  input.isPressing = () => input.mouseDown || input.spaceDown;
  input.aimAdjust = () => {
    let adjust = 0;
    if (input.keys.has('arrowup') || input.keys.has('w')) adjust -= 1;
    if (input.keys.has('arrowdown') || input.keys.has('s')) adjust += 1;
    return adjust;
  };
  return input;
}
