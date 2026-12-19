import streamDeck, { action, KeyAction, SingletonAction, WillAppearEvent, WillDisappearEvent, KeyDownEvent } from "@elgato/streamdeck";
import { fetchUsage, RateLimited, Usage } from "./usage";
import { renderMessage, renderUsage, toDataUrl } from "./render";

const REFRESH_MS = 5 * 60 * 1000; // periodic refresh
const MIN_GAP_MS = 60 * 1000; // never hit the API more often than this (appear / page switches)
const MIN_GAP_PRESS_MS = 10 * 1000; // ...except a key press, which may go a bit sooner
const BACKOFF_START_MS = 5 * 60 * 1000; // after a 429
const BACKOFF_MAX_MS = 30 * 60 * 1000;

const keys = new Map<string, KeyAction<any>>();
let timer: NodeJS.Timeout | undefined;
let inflight: Promise<void> | undefined;

let lastGood: Usage | undefined; // keep showing this when a fetch fails
let lastErr = "";
let lastAttempt = 0;
let blockedUntil = 0; // no requests before this time (rate limit backoff)
let backoffMs = 0;

function currentSvg(): string {
	// Login problems are actionable, so they replace the numbers. Anything else keeps the last good numbers.
	if (lastErr === "NOLOGIN") return renderMessage("No login", "Run claude /login");
	if (lastErr === "AUTH") return renderMessage("Re-login", "Open Claude Code");
	if (lastGood) return renderUsage(lastGood);
	if (lastErr === "HTTP 429") return renderMessage("Busy", "Rate limited");
	return renderMessage("Error", lastErr.slice(0, 18));
}

function paint(): Promise<unknown> {
	const url = toDataUrl(currentSvg());
	return Promise.all([...keys.values()].map((key) => key.setImage(url)));
}

/** Fetch at most once per MIN_GAP_MS (and not at all while backing off), then repaint every visible key. */
function refresh(pressed = false): Promise<void> {
	inflight ??= doRefresh(pressed).finally(() => (inflight = undefined));
	return inflight;
}

async function doRefresh(pressed: boolean): Promise<void> {
	const now = Date.now();
	const gap = pressed ? MIN_GAP_PRESS_MS : MIN_GAP_MS;
	if (now < blockedUntil || (lastAttempt && now - lastAttempt < gap)) {
		await paint();
		return;
	}
	lastAttempt = now;
	try {
		lastGood = await fetchUsage();
		lastErr = "";
		backoffMs = 0;
	} catch (e) {
		lastErr = e instanceof Error ? e.message : String(e);
		if (e instanceof RateLimited) {
			backoffMs = backoffMs ? Math.min(backoffMs * 2, BACKOFF_MAX_MS) : BACKOFF_START_MS;
			blockedUntil = Date.now() + Math.max(backoffMs, e.retryAfterMs);
			streamDeck.logger.warn(`rate limited; pausing for ${Math.round((blockedUntil - Date.now()) / 60000)} min`);
		} else {
			streamDeck.logger.error(`fetch failed: ${lastErr}`);
		}
	}
	await paint();
}

@action({ UUID: "io.github.mga-ueda.claude-usage.usage" })
class UsageKey extends SingletonAction {
	override onWillAppear(ev: WillAppearEvent): void {
		if (ev.action.isKey()) keys.set(ev.action.id, ev.action);
		timer ??= setInterval(() => void refresh(), REFRESH_MS);
		void refresh();
	}

	override onWillDisappear(ev: WillDisappearEvent): void {
		keys.delete(ev.action.id);
		if (keys.size === 0 && timer) {
			clearInterval(timer);
			timer = undefined;
		}
	}

	override onKeyDown(_ev: KeyDownEvent): void {
		void refresh(true);
	}
}

streamDeck.actions.registerAction(new UsageKey());
streamDeck.connect();
