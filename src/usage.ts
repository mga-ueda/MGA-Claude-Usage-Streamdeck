import { execFileSync } from "node:child_process";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import { join } from "node:path";

export type Usage = {
	sessionPct: number; // 5-hour window, percent used
	weeklyPct: number; // 7-day window, percent used
	sessionResetMin: number; // minutes until the 5-hour window resets (-1 = unknown)
};

const URL_USAGE = "https://api.anthropic.com/api/oauth/usage";
const URL_TOKEN = "https://platform.claude.com/v1/oauth/token";
// Claude Code's public OAuth client id (same one other usage tools use).
const CLIENT_ID = "9d1c250a-e61b-44d9-88ed-5944d1962f5e";
// The usage endpoint serves a heavily rate-limited bucket unless it sees a claude-code User-Agent.
const UA = "claude-code/2.0.31";
const REFRESH_COOLDOWN_MS = 5 * 60_000;

/** Thrown on HTTP 429; retryAfterMs is 0 when the server gave no usable Retry-After. */
export class RateLimited extends Error {
	constructor(public retryAfterMs: number) {
		super("HTTP 429");
	}
}

type Cred = { token?: string; expired: boolean };
let lastRefreshFail = 0;
let refreshing: Promise<Cred | null> | undefined;

/** Claude Code stores its OAuth login here (Windows / Linux; also macOS when no Keychain item exists). */
const credPath = () => join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"), ".credentials.json");

function credFrom(o: any): Cred | null {
	if (!o?.accessToken) return null;
	return { token: o.accessToken, expired: typeof o.expiresAt === "number" && o.expiresAt < Date.now() };
}

/** macOS: Claude Code keeps its login in the login Keychain ("Claude Code-credentials"). */
function readKeychain(): Cred | null {
	if (process.platform !== "darwin") return null;
	try {
		const out = execFileSync("security", ["find-generic-password", "-s", "Claude Code-credentials", "-a", userInfo().username, "-w"], {
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
			timeout: 5000,
		});
		return credFrom(JSON.parse(out.trim())?.claudeAiOauth);
	} catch {
		return null;
	}
}

function readCred(): Cred {
	let file: Cred | null = null;
	try {
		file = credFrom(JSON.parse(readFileSync(credPath(), "utf8"))?.claudeAiOauth);
	} catch {}
	// A usable file token first, Keychain second, an expired token last.
	if (file && !file.expired) return file;
	const kc = readKeychain();
	if (kc && !kc.expired) return kc;
	const any = file ?? kc;
	if (!any) throw new Error("NOLOGIN");
	return any;
}

/**
 * Refresh the access token ourselves instead of waiting for Claude Code.
 * Refresh tokens are single-use and rotate, so the new pair MUST be written back
 * to .credentials.json, otherwise Claude Code's next refresh fails and it logs out.
 */
function refreshCred(badToken?: string): Promise<Cred | null> {
	refreshing ??= doRefresh(badToken).finally(() => (refreshing = undefined));
	return refreshing;
}

async function doRefresh(badToken?: string): Promise<Cred | null> {
	if (Date.now() - lastRefreshFail < REFRESH_COOLDOWN_MS) return null;
	const path = credPath();
	let j: any;
	try {
		j = JSON.parse(readFileSync(path, "utf8"));
	} catch {
		return null;
	}
	const o = j?.claudeAiOauth;
	if (!o?.refreshToken) return null; // Keychain-only setups (macOS) are left to Claude Code to refresh
	// Claude Code may have refreshed meanwhile: its token supersedes ours.
	if (o.accessToken && o.accessToken !== badToken && !(o.expiresAt < Date.now())) return { token: o.accessToken, expired: false };
	if (o.refreshTokenExpiresAt && o.refreshTokenExpiresAt < Date.now()) return null;

	let body: any;
	try {
		const res = await fetch(URL_TOKEN, {
			method: "POST",
			headers: { "Content-Type": "application/json", "User-Agent": UA },
			body: JSON.stringify({ grant_type: "refresh_token", refresh_token: o.refreshToken, client_id: CLIENT_ID }),
		});
		if (!res.ok) {
			// invalid_grant usually means Claude Code consumed the token first and wrote new credentials.
			lastRefreshFail = Date.now();
			try {
				const again = readCred();
				return again.expired ? null : again;
			} catch {
				return null;
			}
		}
		body = await res.json();
	} catch {
		lastRefreshFail = Date.now();
		return null;
	}
	if (!body?.access_token) return null;

	// Merge into a fresh read so fields we don't know about survive the rewrite.
	let fresh = j;
	try {
		fresh = JSON.parse(readFileSync(path, "utf8"));
	} catch {}
	const t = (fresh.claudeAiOauth ??= {});
	t.accessToken = body.access_token;
	t.refreshToken = body.refresh_token || o.refreshToken;
	t.expiresAt = Date.now() + (Number(body.expires_in) || 28800) * 1000;
	try {
		writeFileSync(path + ".tmp", JSON.stringify(fresh), { mode: 0o600 });
		renameSync(path + ".tmp", path);
	} catch {
		// The rotation is already spent server-side; a non-atomic write beats losing it.
		try {
			writeFileSync(path, JSON.stringify(fresh), { mode: 0o600 });
		} catch {}
	}
	return { token: body.access_token, expired: false };
}

export async function fetchUsage(): Promise<Usage> {
	let cred = readCred();
	if (cred.expired) cred = (await refreshCred()) ?? cred;
	if (!cred.token || cred.expired) throw new Error("AUTH");

	const get = (t: string) =>
		fetch(URL_USAGE, {
			headers: { Authorization: `Bearer ${t}`, "anthropic-beta": "oauth-2025-04-20", "User-Agent": UA, Accept: "application/json" },
		});
	let res = await get(cred.token);
	if (res.status === 401 || res.status === 403) {
		const r = await refreshCred(cred.token);
		if (r?.token && r.token !== cred.token) res = await get(r.token);
	}
	if (res.status === 401 || res.status === 403) throw new Error("AUTH");
	if (res.status === 429) throw new RateLimited((Number(res.headers.get("retry-after")) || 0) * 1000);
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	const j: any = await res.json();
	const reset = Date.parse(j?.five_hour?.resets_at ?? "");
	return {
		sessionPct: Number(j?.five_hour?.utilization ?? 0),
		weeklyPct: Number(j?.seven_day?.utilization ?? 0),
		sessionResetMin: Number.isFinite(reset) ? Math.max(0, Math.round((reset - Date.now()) / 60_000)) : -1,
	};
}
