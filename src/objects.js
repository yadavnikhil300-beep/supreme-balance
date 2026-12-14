/* The things being balanced. A new one every OBJECT_EVERY levels.
   outline: one closed path (M L C Z, absolute) in a box of about 200 x 200. It is the real
            shape: the generator measures its mass from it, so the balance point is exact.
   paint:   [path, fill] or [path, stroke, width]. Decoration only, clipped to the outline. */
const OBJECT_EVERY = 3;
const disc = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;

const OBJECTS = [
  { id: 'stone', name: 'Stone' },            // made by makeOutline: different every level
  { id: 'apple', name: 'Apple', color: '#d8453b',
    outline: 'M96 46C70 26 28 34 22 85C16 135 55 185 82 184C92 184 94 178 100 178C106 178 108 184 118 184C145 185 184 135 178 85C172 34 130 28 106 46L108 36C125 42 145 32 152 12C130 8 114 16 110 28L112 18L101 14Z',
    paint: [['M106 46L108 36C125 42 145 32 152 12C130 8 108 14 110 28Z', '#6fae4a'], ['M101 48L101 14L112 18L106 48Z', '#6b4226'],
            ['M44 72C36 90 36 112 44 128', 'rgba(255,255,255,.55)', 9], ['M72 50C88 62 114 62 130 50', 'rgba(90,10,10,.35)', 6]] },
  { id: 'fish', name: 'Fish', color: '#f08a3c',
    outline: 'M12 104C22 76 46 62 70 58C80 40 105 34 122 40C114 52 114 62 118 72C126 76 134 82 140 90L184 50C174 80 174 124 184 156L140 116C132 124 122 132 110 138L104 160L84 144C50 144 22 130 12 104Z',
    paint: [['M66 40C82 70 82 120 66 160L88 160C104 120 104 70 88 40Z', '#fff3df'], ['M116 50C130 80 130 118 116 150L130 150C144 118 144 80 130 50Z', '#fff3df'],
            [disc(40, 94, 9), '#fff'], [disc(38, 94, 4.5), '#1b2530'], ['M150 92L178 70M150 104L180 104M150 114L178 138', 'rgba(120,50,10,.5)', 4]] },
  { id: 'car', name: 'Car', color: '#3f87c9',
    outline: 'M12 132L12 108C14 96 30 94 48 92L70 62C74 56 80 54 88 54L126 54C134 54 140 57 146 64L164 90C182 93 190 98 190 110L190 132L175 132C173 160 137 160 135 132L67 132C65 160 29 160 27 132Z',
    paint: [['M62 92L80 66L104 66L104 92ZM112 92L112 66L128 66L148 92Z', '#d8f0fb'], ['M12 114L190 114', 'rgba(255,255,255,.45)', 4],
            [disc(47, 133, 20), '#20262e'], [disc(155, 133, 20), '#20262e'], [disc(47, 133, 8), '#cfd6dd'], [disc(155, 133, 8), '#cfd6dd'], ['M178 100L190 100L190 110L178 110Z', '#ffe08a'], ['M108 92L108 128', 'rgba(10,30,60,.4)', 2.5]] },
  { id: 'star', name: 'Star', color: '#f2c037',
    outline: 'M100 12L130.600 61.900L187.500 75.600L149.500 120L154 178.400L100 156L46 178.400L50.500 120L12.500 75.600L69.400 61.900Z',
    paint: [['M100 12L100 104L130.600 61.900ZM187.500 75.600L100 104L149.500 120ZM154 178.400L100 104L100 156ZM46 178.400L100 104L50.500 120ZM12.500 75.600L100 104L69.400 61.900Z', 'rgba(255,255,255,.28)'],
            [disc(84, 96, 6), '#4a3208'], [disc(116, 96, 6), '#4a3208'], ['M84 114C92 124 108 124 116 114', '#4a3208', 5]] },
  { id: 'mushroom', name: 'Mushroom', color: '#cf4a44',
    outline: 'M14 96C18 40 60 14 100 14C140 14 182 40 186 96C186 108 160 112 132 112C134 140 140 160 146 178C130 190 70 190 54 178C60 160 66 140 68 112C40 112 14 108 14 96Z',
    paint: [['M68 108L132 108L150 194L50 194Z', '#f3e3c6'], ['M14 100C60 116 140 116 186 100', 'rgba(80,10,10,.35)', 7], [disc(64, 62, 15), '#fff4e2'], [disc(118, 44, 18), '#fff4e2'], [disc(152, 82, 11), '#fff4e2'], [disc(98, 86, 8), '#fff4e2']] },
  { id: 'rocket', name: 'Rocket', color: '#e6e9ee',
    outline: 'M100 8C130 35 138 70 136 110L164 142L162 174L130 158L126 172L74 172L70 158L38 174L36 142L64 110C62 70 70 35 100 8Z',
    paint: [['M60 52L60 0L140 0L140 52Z', '#e0503f'], ['M64 110L30 140L36 180L72 156ZM136 110L170 140L164 180L128 156Z', '#e0503f'],
            [disc(100, 82, 19), '#4a5566'], [disc(100, 82, 13), '#8fd3f0'], ['M66 128L134 128', '#9aa5b4', 5], ['M74 160L126 160L126 176L74 176Z', '#4a5566']] },
  { id: 'duck', name: 'Rubber duck', color: '#f5c83a',
    outline: 'M38 52C42 26 62 16 80 20C104 25 112 48 102 70C100 78 106 84 118 84C140 84 160 78 178 60C192 90 188 130 160 150C130 168 76 168 50 150C28 134 26 104 46 84C42 80 40 76 39 70L14 68C14 60 22 54 38 52Z',
    paint: [['M10 50L40 50L42 72L10 72Z', '#e8743b'], [disc(62, 46, 6), '#1b2530'], [disc(60, 44, 2), '#fff'], ['M92 108C110 132 146 130 160 104', 'rgba(150,90,0,.5)', 6]] },
  { id: 'house', name: 'House', color: '#eadbbd',
    outline: 'M100 14L136 45L136 24L156 24L156 62L186 88L166 88L166 180L34 180L34 88L14 88Z',
    paint: [['M100 8L192 92L166 88L100 38L34 88L8 92Z', '#b9503f'], ['M134 20L158 20L158 62L134 44Z', '#8c3b30'],
            ['M86 180L86 126L114 126L114 180Z', '#7a4c2e'], ['M48 104L74 104L74 130L48 130ZM126 104L152 104L152 130L126 130Z', '#8ecae6'], ['M61 104L61 130M48 117L74 117M139 104L139 130M126 117L152 117', '#fff', 2.5]] },
  { id: 'guitar', name: 'Guitar', color: '#c9833d',
    outline: 'M86 6L114 6L116 40L110 42L110 88C128 84 146 92 144 110C142 122 134 126 138 136C150 146 158 160 150 176C140 196 60 196 50 176C42 160 50 146 62 136C66 126 58 122 56 110C54 92 72 84 90 88L90 42L84 40Z',
    paint: [['M90 40L110 40L110 120L90 120Z', '#4a2c1a'], ['M80 0L120 0L120 42L80 42Z', '#5d3820'], [disc(100, 132, 15), '#2a1810'], ['M82 168L118 168', '#2a1810', 7],
            ['M95 30L95 168M100 30L100 168M105 30L105 168', 'rgba(255,245,220,.8)', 1.2]] },
  { id: 'whale', name: 'Whale', color: '#4f86b8',
    outline: 'M12 104C14 62 66 42 108 58C134 68 146 92 160 90C168 82 164 66 150 54C164 46 178 52 182 62C186 52 198 46 198 46C202 72 192 104 172 122C150 152 60 162 28 138C16 130 12 118 12 104Z',
    paint: [['M8 116C50 136 120 134 176 112L176 170L8 170Z', '#dcebf2'], [disc(48, 98, 5.5), '#12202c'], ['M14 116C26 122 36 122 46 116', 'rgba(10,30,50,.6)', 3.5],
            ['M50 134L60 146M68 136L78 150M88 136L98 150', 'rgba(60,100,130,.5)', 3], ['M92 112C104 132 122 138 132 130C126 122 116 112 112 106Z', '#3b6c99']] },
  { id: 'icecream', name: 'Ice cream', color: '#f3a8bd',
    outline: 'M100 192L52 96C36 94 32 78 44 70C36 40 70 12 102 14C136 14 166 40 156 70C168 78 164 94 148 96Z',
    paint: [['M50 94L150 94L100 196Z', '#d99a4e'], ['M62 96L118 170M88 96L130 150M138 96L82 170M112 96L70 150', 'rgba(110,60,10,.45)', 3],
            ['M40 96C60 110 76 88 92 98C108 108 126 88 160 94L160 80L40 80Z', '#fbd3de'], ['M70 46L80 38M104 34L114 42M128 56L136 66M92 62L104 60M62 70L70 78', '#7d4fb0', 5]] },
  { id: 'boat', name: 'Sailing boat', color: '#f5efe0',
    outline: 'M96 10C140 40 162 80 166 118L106 118L106 128L190 128C184 156 168 178 150 180L52 180C34 176 18 152 12 128L96 128Z',
    paint: [['M0 126L200 126L200 186L0 186Z', '#a8472f'], ['M0 140L200 140', '#f5efe0', 6], ['M101 0L101 128', '#6b4226', 9], ['M112 62L156 84M112 88L164 104', 'rgba(60,110,160,.75)', 7]] },
  { id: 'cactus', name: 'Cactus', color: '#4f9a5b',
    outline: 'M64 192L56 148L80 148L80 132L56 132C36 132 28 120 28 104L28 76C28 60 54 60 54 76L54 100C54 106 58 108 64 108L80 108L80 40C80 6 122 6 122 40L122 86L138 86C144 86 146 82 146 76L146 56C146 40 172 40 172 56L172 84C172 102 162 112 142 112L122 112L122 148L146 148L138 192Z',
    paint: [['M50 148L152 148L140 196L62 196Z', '#c76b3f'], ['M50 148L152 148L150 160L52 160Z', '#dd8554'], ['M94 24L94 146M108 24L108 146', 'rgba(20,70,35,.45)', 3],
            ['M38 74L44 80M42 100L48 106M156 56L162 62M84 60L90 66M112 90L118 96M98 40L104 46', '#eaf5dc', 2.5]] },
  { id: 'robot', name: 'Robot', color: '#8fa3b8',
    outline: 'M94 22L94 8L106 8L106 22L140 22C146 22 148 26 148 32L148 72L128 76L128 84L156 84L178 120L164 130L152 112L152 152L138 152L138 188L108 188L108 156L92 156L92 188L62 188L62 152L48 152L48 112L36 130L22 120L44 84L72 84L72 76L52 72L52 32C52 26 54 22 60 22Z',
    paint: [['M62 32L138 32L138 64L62 64Z', '#223041'], [disc(82, 48, 8), '#7cf0d0'], [disc(118, 48, 8), '#7cf0d0'], ['M66 96L134 96L134 136L66 136Z', '#6d8299'],
            [disc(84, 112, 7), '#e5533d'], [disc(104, 112, 7), '#f2c037'], ['M76 128L124 128', '#223041', 4], ['M90 0L110 0L110 14L90 14Z', '#e5533d']] }
];

// Level 0 (the title screen) and the daily drop always use the stone.
const objectFor = level => level < 1 ? OBJECTS[0] : OBJECTS[Math.floor((level - 1) / OBJECT_EVERY) % OBJECTS.length];

// Turns an outline path into a clockwise polygon, once per object.
function outlinePoints(o) {
  if (o.points) return o.points;
  const p = [];
  for (const [, cmd, args] of o.outline.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
    const n = args.trim().split(/\s+/).map(Number);
    if (cmd === 'M' || cmd === 'L') p.push({ x: n[0], y: n[1] });
    else if (cmd === 'C') {
      const a = p[p.length - 1], long = Math.hypot(n[4] - a.x, n[5] - a.y), steps = Math.max(3, Math.min(8, Math.round(long / 12)));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps, u = 1 - t, A = u * u * u, B = 3 * u * u * t, C = 3 * u * t * t, D = t * t * t;
        p.push({ x: A * a.x + B * n[0] + C * n[2] + D * n[4], y: A * a.y + B * n[1] + C * n[3] + D * n[5] });
      }
    }
  }
  const first = p[0], last = p[p.length - 1];
  if (Math.hypot(first.x - last.x, first.y - last.y) < .5) p.pop();
  return o.points = p;
}

// One object, stretched, slanted, flipped and turned a little differently for each level.
// loose runs 0 to 1 as attempts are used up, and lets it turn further from upright.
// m is the same transform as a canvas matrix, so the paint lines up with the polygon.
function objectOutline(rnd, o, loose) {
  const src = outlinePoints(o), turn = (rnd() - .5) * (.7 + loose * 5.6), flip = rnd() < .5 ? -1 : 1;
  const sx = (.86 + rnd() * .28) * flip, sy = .86 + rnd() * .28, skew = (rnd() - .5) * .3;
  const c = Math.cos(turn), s = Math.sin(turn);
  let a = c * sx, b = s * sx, cc = c * skew - s * sy, d = s * skew + c * sy;
  const raw = src.map(v => ({ x: a * v.x + cc * v.y, y: b * v.x + d * v.y }));
  const xs = raw.map(v => v.x), ys = raw.map(v => v.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const k = (210 + rnd() * 30) / Math.max(x1 - x0, y1 - y0), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  const pts = raw.map(v => ({ x: (v.x - mx) * k, y: (v.y - my) * k }));
  let area = 0;
  pts.forEach((v, i) => { const w = pts[(i + 1) % pts.length]; area += v.x * w.y - w.x * v.y; });
  if (area < 0) pts.reverse();               // the generator expects one winding direction
  return { pts, m: [a * k, b * k, cc * k, d * k, -mx * k, -my * k] };
}
