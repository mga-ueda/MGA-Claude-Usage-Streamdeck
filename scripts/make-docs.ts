// Renders the sample key images used in README.md (numbers are samples).
import { writeFileSync } from "node:fs";
import { renderUsage } from "../src/render";

const out = (name: string, svg: string) => writeFileSync(`docs/images/${name}.svg`, svg);
out("usage", renderUsage({ sessionPct: 42, weeklyPct: 76, sessionResetMin: 90 }));
out("usage-low", renderUsage({ sessionPct: 8, weeklyPct: 21, sessionResetMin: 250 }));
out("usage-high", renderUsage({ sessionPct: 93, weeklyPct: 88, sessionResetMin: 20 }));
