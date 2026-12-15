// Turns the photo into a 40x40 grid of brightness levels.
// -1 = background (drawn as an empty square), 0..6 = dark -> light.

import sharp from 'sharp';

export const GRID = 40;

export async function photoLevels(file, crop) {
  let img = sharp(file).removeAlpha();
  if (crop) img = img.extract({ left: crop.left, top: crop.top, width: crop.size, height: crop.size });
  const { data } = await img
    .resize(GRID, GRID, { fit: 'cover', position: sharp.strategy.attention, kernel: 'lanczos3' })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const px = (i) => [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
  const lum = (p) => 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];

  // Background colour = median of the border pixels.
  const border = [];
  for (let i = 0; i < GRID; i++) border.push(i, (GRID - 1) * GRID + i, i * GRID, i * GRID + GRID - 1);
  const med = [0, 1, 2].map((ch) => border.map((i) => px(i)[ch]).sort((a, b) => a - b)[border.length >> 1]);
  const near = (p) => Math.hypot(p[0] - med[0], p[1] - med[1], p[2] - med[2]) < 26;

  // Flood-fill from the edges so only the connected plain background is empty
  // (light parts of the face stay filled even if they match the colour).
  const bg = new Uint8Array(GRID * GRID);
  const stack = border.filter((i) => near(px(i)));
  for (const i of stack) bg[i] = 1;
  while (stack.length) {
    const i = stack.pop();
    const x = i % GRID;
    const y = (i / GRID) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
      const j = ny * GRID + nx;
      if (!bg[j] && near(px(j))) {
        bg[j] = 1;
        stack.push(j);
      }
    }
  }

  // 7 levels by quantile (histogram equalisation) over the foreground only,
  // so the face uses the full range of shades whatever the lighting.
  const fg = [];
  for (let i = 0; i < GRID * GRID; i++) if (!bg[i]) fg.push(lum(px(i)));
  const sorted = [...fg].sort((a, b) => a - b);
  const cuts = [1, 2, 3, 4, 5, 6].map((k) => sorted[Math.floor((k / 7) * sorted.length)] ?? 255);
  const levels = new Array(GRID * GRID);
  for (let i = 0; i < GRID * GRID; i++) {
    if (bg[i]) levels[i] = -1;
    else {
      const l = lum(px(i));
      levels[i] = cuts.filter((c) => l > c).length;
    }
  }
  return levels;
}
