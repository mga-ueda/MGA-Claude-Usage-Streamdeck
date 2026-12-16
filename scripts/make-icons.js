// Generates PNG icons (no dependencies): concentric donut rings, matching the key design.
const zlib = require("zlib"), fs = require("fs"), path = require("path");
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

// Geometry in a 144-unit design space (same as the key image).
const RINGS = [
	{ r: 58, pct: 75, color: "#ef6638" }, // outer: 5-hour
	{ r: 40, pct: 20, color: "#ef6638" }, // inner: weekly
];
const W = 12;

/** style: "tile" = dark rounded tile with colour rings, "glyph" = white rings on transparent. */
function sample(x, y, style) {
	// x,y in 0..144. Returns [r,g,b,a] with a in 0..1.
	let out = [0, 0, 0, 0];
	const over = (c, a) => { // composite colour c with alpha a over out
		const oa = out[3], na = a + oa * (1 - a);
		if (na === 0) return;
		out = [0, 1, 2].map((i) => (c[i] * a + out[i] * oa * (1 - a)) / na).concat(na);
	};
	if (style === "tile") {
		const rr = 28, dx = Math.max(Math.abs(x - 72) - (72 - rr), 0), dy = Math.max(Math.abs(y - 72) - (72 - rr), 0);
		if (dx * dx + dy * dy <= rr * rr) over(hex("#1c1613"), 1);
		else return out;
	}
	const d = Math.hypot(x - 72, y - 72);
	let ang = Math.atan2(x - 72, -(y - 72)); // 0 at 12 o'clock, clockwise
	if (ang < 0) ang += 2 * Math.PI;
	for (const { r, pct, color } of RINGS) {
		if (Math.abs(d - r) > W / 2) continue;
		const track = style === "tile" ? [hex("#42332b"), 1] : [[255, 255, 255], 0.28];
		over(track[0], track[1]);
		const end = (pct / 100) * 2 * Math.PI;
		const inArc = ang <= end;
		// round caps
		const cap = (a) => { const cx = 72 + r * Math.sin(a), cy = 72 - r * Math.cos(a); return Math.hypot(x - cx, y - cy) <= W / 2; };
		if (inArc || cap(0) || cap(end)) over(style === "tile" ? hex(color) : [255, 255, 255], 1);
	}
	return out;
}

function png(size, style) {
	const SS = 4;
	const raw = Buffer.alloc((size * 4 + 1) * size);
	for (let py = 0; py < size; py++) {
		raw[py * (size * 4 + 1)] = 0;
		for (let px = 0; px < size; px++) {
			let r = 0, g = 0, b = 0, a = 0;
			for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
				const s = sample(((px + (sx + 0.5) / SS) / size) * 144, ((py + (sy + 0.5) / SS) / size) * 144, style);
				r += s[0] * s[3]; g += s[1] * s[3]; b += s[2] * s[3]; a += s[3];
			}
			const o = py * (size * 4 + 1) + 1 + px * 4;
			if (a > 0) { raw[o] = Math.round(r / a); raw[o + 1] = Math.round(g / a); raw[o + 2] = Math.round(b / a); }
			raw[o + 3] = Math.round((a / (SS * SS)) * 255);
		}
	}
	const ih = Buffer.alloc(13); ih.writeUInt32BE(size, 0); ih.writeUInt32BE(size, 4); ih[8] = 8; ih[9] = 6;
	return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ih), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

const dir = path.join(__dirname, "..", "io.github.mga-ueda.claude-usage.sdPlugin", "imgs");
for (const [name, s, style] of [["action-icon", 20, "glyph"], ["key", 72, "tile"]]) {
	fs.writeFileSync(path.join(dir, name + ".png"), png(s, style));
	fs.writeFileSync(path.join(dir, name + "@2x.png"), png(s * 2, style));
}
