import type { Usage } from "./usage";

const OUTER = "#ef6638"; // Claude orange
const INNER = "#ef6638"; // lighter orange

function wrap(body: string): string {
	return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144" font-family="Segoe UI, -apple-system, Helvetica Neue, Arial, sans-serif"><rect width="144" height="144" fill="#1c1613"/>${body}</svg>`;
}

/** One ring centred at (72, 72). */
function ring(r: number, pct: number, col: string): string {
	const p = Math.max(0, Math.min(100, pct));
	const c = 2 * Math.PI * r;
	return `
<circle cx="72" cy="72" r="${r}" fill="none" stroke="#42332b" stroke-width="12"/>
<circle cx="72" cy="72" r="${r}" fill="none" stroke="${col}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${((c * p) / 100).toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 72 72)"/>`;
}

const pctText = (y: number, pct: number, col: string) =>
	`<text x="72" y="${y}" font-size="26" font-weight="800" text-anchor="middle" fill="${col}">${Math.round(pct)}</text>`;

/** Concentric donut. Outer ring = 5-hour session, inner ring = weekly. */
export function renderUsage(u: Usage): string {
	return wrap(
		`${ring(58, u.sessionPct, OUTER)}${ring(40, u.weeklyPct, INNER)}${pctText(67, u.sessionPct, OUTER)}${pctText(92, u.weeklyPct, INNER)}`,
	);
}

export function renderMessage(line1: string, line2 = ""): string {
	return wrap(
		`<text x="72" y="64" font-size="20" font-weight="800" text-anchor="middle" fill="#ef6638">${line1}</text><text x="72" y="92" font-size="15" text-anchor="middle" fill="#a89a90">${line2}</text>`,
	);
}

export const toDataUrl = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`;
