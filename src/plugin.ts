import streamDeck, { action, KeyAction, SingletonAction, WillAppearEvent, WillDisappearEvent, KeyDownEvent } from "@elgato/streamdeck";
import { fetchUsage, Usage } from "./usage";
import { renderMessage, renderUsage, toDataUrl } from "./render";

const REFRESH_MS = 5 * 60 * 1000;

const keys = new Map<string, KeyAction<any>>();
let timer: NodeJS.Timeout | undefined;
let inflight: Promise<void> | undefined;

/** Fetch once, then repaint every visible key. */
function refresh(): Promise<void> {
	inflight ??= doRefresh().finally(() => (inflight = undefined));
	return inflight;
}

async function doRefresh(): Promise<void> {
	let usage: Usage | undefined;
	let err = "";
	try {
		usage = await fetchUsage();
	} catch (e) {
		err = e instanceof Error ? e.message : String(e);
		streamDeck.logger.error(`fetch failed: ${err}`);
	}
	const svg = usage
		? renderUsage(usage)
		: err === "NOLOGIN"
			? renderMessage("No login", "Run claude /login")
			: err === "AUTH"
				? renderMessage("Re-login", "Open Claude Code")
				: renderMessage("Error", err.slice(0, 18));
	await Promise.all([...keys.values()].map((key) => key.setImage(toDataUrl(svg))));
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
		void refresh();
	}
}

streamDeck.actions.registerAction(new UsageKey());
streamDeck.connect();
