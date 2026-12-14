/* Designs for the needle, bought with coins in the Tip Shop.
   help:  multiplies how far off centre a drop may be and still hold. 3 stars are always
          judged on the plain tolerance, and the daily drop ignores help altogether.
   price: coins. Prices and help can be changed freely; ids are stored in saves, so keep them. */
const TIPS = [
  { id: 'gold',    name: 'Golden',  price: 0,    help: 1 },
  { id: 'crystal', name: 'Crystal', price: 100,  help: 1.05 },
  { id: 'bamboo',  name: 'Bamboo',  price: 200,  help: 1.10 },
  { id: 'sword',   name: 'Sword',   price: 350,  help: 1.18 },
  { id: 'neon',    name: 'Neon',    price: 500,  help: 1.27 },
  { id: 'dragon',  name: 'Dragon',  price: 1000, help: 1.40 }
];
const MAX_HELP = 2;                          // limit for a design and the Wide Tip booster together
const tipById = id => TIPS.find(t => t.id === id) || TIPS[0];

// Draws a needle whose point is at (x, y) and whose foot is at y = foot. Better tips are visibly thicker.
function drawTip(g, tip, x, y, foot, clock) {
  const top = (tip.help - 1) * 22, quad = (pts, col) => {
    g.beginPath(); pts.forEach(([a, b], i) => i ? g.lineTo(x + a, b) : g.moveTo(x + a, b)); g.closePath(); g.fillStyle = col; g.fill();
  };
  // Left half lit, right half in shade. rows: [half width, y]
  const body = (rows, light, dark) => {
    quad([[0, y], ...rows.map(([w, v]) => [-w, v]), [0, foot + 4]], light);
    quad([[0, y], ...rows.map(([w, v]) => [w, v]), [0, foot + 4]], dark);
  };
  g.save(); g.lineJoin = 'round';

  if (tip.id === 'crystal') {
    body([[top, y], [10, y + 40], [13, y + 78], [8, y + 112], [24, foot]], 'rgba(214,246,255,.95)', 'rgba(104,178,214,.95)');
    quad([[0, y + 12], [-6, y + 42], [0, y + 100]], 'rgba(255,255,255,.85)');
    quad([[0, y + 40], [9, y + 76], [0, y + 108]], 'rgba(58,126,170,.55)');
    quad([[-24, foot], [-34, foot - 30], [-14, foot - 12]], '#a9dff0'); quad([[24, foot], [32, foot - 38], [12, foot - 12]], '#6fb7d2');
  } else if (tip.id === 'bamboo') {
    body([[top, y], [9, y + 26], [9, foot - 10], [22, foot]], '#a9c45f', '#6f8c36');
    for (let v = y + 46; v < foot - 20; v += 38) { g.fillStyle = '#dbe79a'; g.fillRect(x - 11, v, 22, 4); g.fillStyle = '#5c752b'; g.fillRect(x - 11, v + 4, 22, 2); }
    for (const [s, v] of [[1, y + 84], [-1, y + 122]]) {
      g.fillStyle = '#86a945'; g.beginPath(); g.moveTo(x + s * 9, v); g.quadraticCurveTo(x + s * 26, v - 22, x + s * 46, v - 14); g.quadraticCurveTo(x + s * 28, v, x + s * 9, v); g.fill();
    }
  } else if (tip.id === 'sword') {           // blade up, hilt in the water
    body([[top, y], [10, y + 24], [10, foot - 52]], '#f1f5f9', '#94a3b3');
    g.fillStyle = 'rgba(70,86,104,.6)'; g.fillRect(x - 1.5, y + 22, 3, foot - y - 78);
    quad([[-34, foot - 56], [34, foot - 56], [30, foot - 44], [-30, foot - 44]], '#e3b34a');
    quad([[-7, foot - 44], [7, foot - 44], [7, foot - 8], [-7, foot - 8]], '#6b2f2a');
    g.strokeStyle = '#c98d30'; g.lineWidth = 2.5;
    for (let v = foot - 38; v < foot - 10; v += 8) { g.beginPath(); g.moveTo(x - 7, v); g.lineTo(x + 7, v + 5); g.stroke(); }
    g.fillStyle = '#e3b34a'; g.beginPath(); g.arc(x, foot - 4, 10, 0, Math.PI * 2); g.fill();
  } else if (tip.id === 'neon') {
    body([[top, y], [11, y + 60], [11, y + 84], [24, foot]], '#1d1640', '#120d2b');
    const rim = [[-top, y], [-11, y + 60], [-11, y + 84], [-24, foot], [24, foot], [11, y + 84], [11, y + 60], [top, y]];
    const pulse = .75 + .25 * Math.sin(clock * 3);
    for (const [w, a] of [[9, .18], [5, .35], [2, 1]]) {
      g.globalAlpha = a * pulse; g.lineWidth = w; g.strokeStyle = w === 2 ? '#d9fbff' : '#2fe6ff';
      g.beginPath(); rim.forEach(([a2, b], i) => i ? g.lineTo(x + a2, b) : g.moveTo(x + a2, b)); g.closePath(); g.stroke();
      if (w < 9) { g.strokeStyle = '#ff4fd8'; g.beginPath(); for (const v of [y + 72, y + 110]) { g.moveTo(x - 12, v); g.lineTo(x + 12, v); } g.stroke(); }
    }
    g.globalAlpha = 1;
  } else if (tip.id === 'dragon') {          // a claw-topped pillar with a dragon wound round it
    body([[top, y], [12, y + 30], [10, y + 60], [14, foot - 14], [30, foot]], '#d9a637', '#8c5a16');
    g.lineCap = 'round';
    const coil = k => [x + Math.sin(k * Math.PI * 4) * 17, y + 46 + k * (foot - y - 66)];
    for (const [w, col] of [[13, '#5c1014'], [9, '#c8322c'], [3, '#f39a4a']]) {
      g.strokeStyle = col; g.lineWidth = w; g.beginPath();
      for (let i = 0; i <= 48; i++) { const [a, b] = coil(i / 48); i ? g.lineTo(a, b) : g.moveTo(a, b); }
      g.stroke();
    }
    const hy = y + 44;
    quad([[-4, hy - 12], [18, hy - 14], [32, hy - 2], [30, hy + 6], [2, hy + 10]], '#c8322c');
    quad([[0, hy - 10], [-12, hy - 26], [8, hy - 13]], '#f3d9a0'); quad([[8, hy - 12], [0, hy - 28], [15, hy - 13]], '#f3d9a0');
    g.fillStyle = '#ffe95c'; g.beginPath(); g.arc(x + 16, hy - 5, 2.8, 0, Math.PI * 2); g.fill();
  } else {
    body([[7, y + 62], [14, y + 70], [14, y + 80], [9, y + 88], [25, foot]], '#f5cf74', '#ae7622');
    g.fillStyle = '#ffeab4'; g.fillRect(x - 14, y + 70, 14, 10);
    g.fillStyle = '#c98d30'; g.fillRect(x, y + 70, 14, 10);
  }
  if (top) { g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(x - top, y, top * 2, 2); }
  g.restore();
}
