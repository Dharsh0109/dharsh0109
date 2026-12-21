import { mkdir, writeFile } from "node:fs/promises";

const USERNAME = "Dharsh0109";
const YEAR = new Date().getUTCFullYear();
const TODAY = new Date().toISOString().slice(0, 10);
const API = `https://github-contributions-api.jogruber.de/v4/${USERNAME}?y=${YEAR}`;

const response = await fetch(API, {
  headers: { "User-Agent": "Dharsh0109-GitHub-Profile-Stats" }
});
if (!response.ok) throw new Error(`Contribution API returned HTTP ${response.status}`);

const payload = await response.json();
const days = (payload.contributions ?? [])
  .filter((day) => day.date >= `${YEAR}-01-01` && day.date <= TODAY)
  .sort((a, b) => a.date.localeCompare(b.date));

if (!days.length) throw new Error("No contribution data returned; refusing to publish empty stats.");

const total = days.reduce((sum, day) => sum + Number(day.count || 0), 0);
const activeDays = days.filter((day) => day.count > 0).length;
let streak = 0;
let longestStreak = 0;
for (const day of days) {
  streak = day.count > 0 ? streak + 1 : 0;
  longestStreak = Math.max(longestStreak, streak);
}

const colors = ["#242936", "#253e61", "#315b91", "#477fbe", "#80b9ff"];
const pad = 2;
const cell = 13;
const gap = 4;
const step = cell + gap;
const firstDay = new Date(`${YEAR}-01-01T00:00:00Z`).getUTCDay();
const countDays = days.length;
const weeks = Math.ceil((firstDay + countDays) / 7);
const width = 1120;
const left = 48;
const top = 62;
const graphWidth = weeks * step;
const monthLabels = [];
let lastMonth = -1;
for (let i = 0; i < days.length; i++) {
  const date = new Date(`${days[i].date}T00:00:00Z`);
  const month = date.getUTCMonth();
  if (month !== lastMonth && date.getUTCDay() === 0 || (i === 0 && firstDay === 0)) {
    monthLabels.push({ x: left + Math.floor((firstDay + i) / 7) * step, label: date.toLocaleString("en", { month: "short", timeZone: "UTC" }) });
    lastMonth = month;
  }
}

const monthText = monthLabels.map(({ x, label }) =>
  `<text x="${x}" y="43" class="month">${label}</text>`
).join("");

const dayLabels = ["S", "M", "T", "W", "T", "F", "S"].map((label, i) =>
  i % 2 === 1 ? `<text x="24" y="${top + i * step + 10}" class="day">${label}</text>` : ""
).join("");

const cells = days.map((day, i) => {
  const date = new Date(`${day.date}T00:00:00Z`);
  const offset = firstDay + i;
  const x = left + Math.floor(offset / 7) * step;
  const y = top + (offset % 7) * step;
  const level = Math.max(0, Math.min(4, Number(day.level || 0)));
  return `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" fill="${colors[level]}"><title>${day.date}: ${day.count} contributions</title></rect>`;
}).join("");

const graphSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="190" viewBox="0 0 1120 190" role="img" aria-label="GitHub contributions in ${YEAR} through ${TODAY}">
<rect width="1120" height="190" rx="12" fill="#20232d"/>
<path d="M1 42H1119" stroke="#414858"/>
<text x="24" y="27" class="title">CONTRIBUTION ACTIVITY // ${YEAR}</text>
<text x="1096" y="27" text-anchor="end" class="meta">UPDATED ${TODAY}</text>
<style>
.title{font:700 13px monospace;fill:#e9eaf2;letter-spacing:1px}
.meta,.month,.day,.legend{font:10px monospace;fill:#929bad}
</style>
${monthText}${dayLabels}${cells}
<text x="24" y="178" class="legend">${total.toLocaleString("en-US")} CONTRIBUTIONS</text>
<text x="1096" y="178" text-anchor="end" class="legend">LESS  ▪ ▪ ▪ ▪  MORE</text>
<rect x="980" y="168" width="9" height="9" rx="2" fill="${colors[0]}"/>
<rect x="994" y="168" width="9" height="9" rx="2" fill="${colors[1]}"/>
<rect x="1008" y="168" width="9" height="9" rx="2" fill="${colors[2]}"/>
<rect x="1022" y="168" width="9" height="9" rx="2" fill="${colors[3]}"/>
<rect x="1036" y="168" width="9" height="9" rx="2" fill="${colors[4]}"/>
</svg>`;

const cardSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="165" viewBox="0 0 540 165" role="img" aria-label="GitHub contribution summary for ${YEAR}">
<rect width="540" height="165" rx="12" fill="#20232d"/>
<rect x="1" y="1" width="538" height="163" rx="11" fill="none" stroke="#596273"/>
<text x="24" y="29" font-family="monospace" font-size="12" font-weight="700" fill="#e9eaf2">YEAR-TO-DATE // ${YEAR}</text>
<text x="516" y="29" text-anchor="end" font-family="monospace" font-size="10" fill="#929bad">THROUGH ${TODAY}</text>
<path d="M24 42H516" stroke="#414858"/>
<text x="24" y="101" font-family="monospace" font-size="42" font-weight="700" fill="#80b9ff">${total.toLocaleString("en-US")}</text>
<text x="26" y="124" font-family="monospace" font-size="10" fill="#aeb6c5">TOTAL CONTRIBUTIONS</text>
<path d="M270 58V140" stroke="#414858"/>
<text x="294" y="88" font-family="monospace" font-size="23" font-weight="700" fill="#e9eaf2">${activeDays}</text>
<text x="294" y="106" font-family="monospace" font-size="10" fill="#aeb6c5">ACTIVE DAYS</text>
<text x="294" y="133" font-family="monospace" font-size="16" font-weight="700" fill="#d94dbd">${longestStreak}</text>
<text x="340" y="133" font-family="monospace" font-size="10" fill="#aeb6c5">BEST STREAK (DAYS)</text>
</svg>`;

await mkdir("assets", { recursive: true });
await writeFile("assets/contribution-2026.svg", graphSvg);
await writeFile("assets/contribution-stats-2026.svg", cardSvg);
console.log(`Published ${total} contributions across ${activeDays} active days through ${TODAY}.`);
