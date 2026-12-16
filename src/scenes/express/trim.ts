import type { Paint } from "../kit";

// Static artwork for native menus, dialog perches and the bottoms of phone screens.
export function expressTrim(p: Paint, w: number, h: number) {
  const metal = p.v("#c99853", "#48241a", h - 8, h);
  let s = `<rect y="${h - 7}" width="${w}" height="7" fill="${metal}"/>`;
  for (let x = 9; x < w; x += 42) s += `<circle cx="${x}" cy="${h - 4}" r="2" fill="#e2b875"/>`;
  const band = p.look.celebration ? p.look.accent : "#995032";
  return (
    s +
    `<g transform="translate(${w - 80} ${h - 35})"><path d="M20 10V3H40V10" stroke="#895433" stroke-width="4" fill="none"/>
    <rect y="8" width="60" height="22" rx="5" fill="${p.h("#915036", "#48241a", 0, 60)}"/>
    <path fill="${band}" d="M9 8h5v22H9zM46 8h5v22h-5z"/>
    <path fill="#efbb68" d="M8 16h7v5H8zM45 16h7v5h-7z"/>
    ${p.look.snow ? '<rect y="6" width="60" height="4" rx="2" fill="#efd"/>' : ""}
    ${p.look.rain ? '<path d="M-32 4q14 -14 28 0h-14v22q-5 6 -6 0" stroke="#9ab0bd" fill="#345665"/>' : ""}</g>`
  );
}

export function expressCorner(p: Paint) {
  let s = `<rect width="272" height="140" rx="15" fill="#44281d"/><rect x="7" y="7" width="258" height="107" rx="13" fill="${p.v(p.look.sky[0], p.look.sky[2], 0, 110)}" stroke="#ce9047" stroke-width="4"/>`;
  for (let i = 0; i < 22; i++) {
    const x = 9 + i * 11,
      y = 48 + ((i * 37) % 34);
    s += `<path fill="${p.c("#443537")}" d="M${x} 106V${y}h3v-9h3v9h6v${106 - y}z"/><path fill="${p.look.daylight < 0.5 ? "#ffbf68" : "#968579"}" d="M${x + 2} ${y + 4}h3v5h-3zm5 0h3v5h-3z"/>`;
  }
  s += '<path fill="#251c20" d="M10 96h97v-9h5v9h10v10H10zM175 94V47l8 -24 8 24v47z"/><circle cx="183" cy="52" r="6" fill="#ffd88a"/>';
  for (let i = 0; i < 10; i++) s += `<rect x="${14 + 9 * i}" y="98" width="5" height="4" fill="#e6ab5d"/>`;
  return s + expressTrim(p, 272, 140);
}
