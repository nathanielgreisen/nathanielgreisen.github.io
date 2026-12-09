import { useEffect, useRef } from 'react';

const squareSize = 13;
const pointerReach = 53;
const foldDuration = 260;
const maxDepthVariation = 1.2;

function distanceToEdge(x, y, width, height) {
  return Math.min(x, y, width - x, height - y);
}

function makeSquares(width, height, depth) {
  const columns = Math.ceil(width / squareSize);
  const rows = Math.ceil(height / squareSize);
  const firstX = (width - (columns - 1) * squareSize) / 2;
  const firstY = (height - (rows - 1) * squareSize) / 2;
  const squares = new Map();
  const tileKey = (column, row) => `${column},${row}`;

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const x = firstX + column * squareSize;
      const y = firstY + row * squareSize;
      const distance = distanceToEdge(x, y, width, height);
      // Broad, overlapping waves vary the fade without moving the straight grid lines.
      const fadeDepth = depth * (1 + 0.12 * Math.sin(x / 110 + y / 160) + 0.08 * Math.cos(x / 76 - y / 136));
      if (distance >= fadeDepth) continue;
      const fade = (1 - distance / fadeDepth) ** 1.7;
      squares.set(tileKey(column, row), {
        x, y, column, row, fade,
        amount: 0, hinge: null,
      });
    }
  }

  return [...squares.values()].map(square => {
    const { column, row } = square;
    const neighbors = [[column - 1, row], [column + 1, row], [column, row - 1], [column, row + 1]];
    square.neighbors = neighbors.map(([x, y]) => squares.get(tileKey(x, y))).filter(Boolean);
    return square;
  });
}

function foldAwayFrom(square, pointer) {
  // All candidates are one grid step away. Choose the nearest hinge that folds away from the cursor.
  let hinge = null;
  let farthest = -1;
  for (const neighbor of square.neighbors) {
    const distance = (neighbor.x - pointer.x) ** 2 + (neighbor.y - pointer.y) ** 2;
    if (distance > farthest) {
      farthest = distance;
      hinge = neighbor;
    }
  }
  return hinge;
}

export function EdgeGrid() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');
    if (!context) return;

    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let width, height, depth;
    let squares = [];
    let pointer = null;
    let frame = null;
    let lastFrame = null;

    function schedule() {
      if (frame === null) frame = requestAnimationFrame(draw);
    }

    function draw(time) {
      frame = null;
      const step = reducedMotion.matches ? 1 : Math.min(35, time - (lastFrame ?? time - 16)) / foldDuration;
      lastFrame = time;
      let moving = false;
      context.clearRect(0, 0, width, height);
      context.strokeStyle = '#a6a8a7';
      context.fillStyle = '#a6a8a7';
      context.lineWidth = 1;

      for (const square of squares) {
        const distance = pointer ? Math.hypot(square.x - pointer.x, square.y - pointer.y) : Infinity;
        const aim = Math.max(0, Math.min(1, (pointerReach - distance) / 24));
        if (aim > 0 && !square.hinge) square.hinge = foldAwayFrom(square, pointer);

        const target = square.hinge ? aim : 0;
        const difference = target - square.amount;
        square.amount = Math.abs(difference) <= step ? target : square.amount + Math.sign(difference) * step;
        moving ||= square.amount !== target;
        if (square.amount === 0) square.hinge = null;

        const { x, y, hinge, fade, amount } = square;
        const eased = amount * amount * (3 - 2 * amount);
        const angle = eased * Math.PI;
        const projection = Math.cos(angle);
        const slide = (1 - projection) / 2;
        const shiftX = hinge ? hinge.x - x : 0;
        const shiftY = hinge ? hinge.y - y : 0;
        const drawnWidth = shiftX ? Math.max(0.5, squareSize * Math.abs(projection)) : squareSize;
        const drawnHeight = shiftY ? Math.max(0.5, squareSize * Math.abs(projection)) : squareSize;
        const left = x + shiftX * slide - drawnWidth / 2;
        const top = y + shiftY * slide - drawnHeight / 2;
        const lift = Math.sin(angle);
        if (amount > 0 && amount < 1) {
          context.globalAlpha = fade * 0.12 * lift;
          context.fillRect(left, top, drawnWidth, drawnHeight);
        }
        context.globalAlpha = fade * (0.19 * (1 - 0.84 * eased) + 0.16 * lift);
        context.strokeRect(left, top, drawnWidth, drawnHeight);
      }

      context.globalAlpha = 1;
      if (moving) schedule();
      else lastFrame = null;
    }

    function resize() {
      const bounds = canvas.getBoundingClientRect();
      width = bounds.width;
      height = bounds.height;
      depth = Math.min(106, 0.18 * Math.min(width, height));
      const scale = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      context.setTransform(scale, 0, 0, scale, 0, 0);
      squares = makeSquares(width, height, depth);
      schedule();
    }

    function clearPointer() {
      if (!pointer) return;
      pointer = null;
      schedule();
    }

    function move(event) {
      if (reducedMotion.matches || event.pointerType === 'touch') return;
      const { clientX: x, clientY: y } = event;
      if (distanceToEdge(x, y, width, height) >= depth * maxDepthVariation + pointerReach) {
        clearPointer();
        return;
      }
      pointer = { x, y };
      schedule();
    }

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('blur', clearPointer);
    document.documentElement.addEventListener('pointerleave', clearPointer);
    reducedMotion.addEventListener('change', clearPointer);
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('blur', clearPointer);
      document.documentElement.removeEventListener('pointerleave', clearPointer);
      reducedMotion.removeEventListener('change', clearPointer);
    };
  }, []);

  return <canvas className="edge-grid" ref={canvasRef} aria-hidden="true" />;
}
