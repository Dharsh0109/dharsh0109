import { mkdir, writeFile } from "node:fs/promises";

const USERNAME = "Dharsh0109";
const TOKEN = process.env.GH_TOKEN;
if (!TOKEN) throw new Error("GH_TOKEN is missing. Check the workflow token setup.");

const now = new Date();
const currentYear = now.getUTCFullYear();
const todayISO = now.toISOString().slice(0, 10);

async function graphql(query, variables = {}) {
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      "Content-Type": "application/json",
      "User-Agent": "Dharsh0109-Profile-Analytics"
    },
    body: JSON.stringify({ query, variables })
  });
  const body = await response.json();
  if (!response.ok || body.errors?.length) {
    throw new Error(`GitHub GraphQL error: ${JSON.stringify(body.errors ?? body)}`);
  }
  return body.data;
}

const profile = await graphql(`
  query($login: String!) {
    user(login: $login) { createdAt }
  }
`, { login: USERNAME });

const user = profile.user;
if (!user) throw new Error(`GitHub user ${USERNAME} was not found.`);
const createdAt = new Date(user.createdAt);
const firstYear = createdAt.getUTCFullYear();

const yearlyQuery = `
  query($login: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $login) {
      contributionsCollection(from: $from, to: $to) {
        totalCommitContributions
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
            }
          }
        }
      }
    }
  }
`;

let lifetimeCommits = 0;
let currentYearCollection = null;

for (let year = firstYear; year <= currentYear; year++) {
  const fromDate = year === firstYear
    ? createdAt
    : new Date(Date.UTC(year, 0, 1));
  const toDate = year === currentYear
    ? now
    : new Date(Date.UTC(year, 11, 31, 23, 59, 59));

  const data = await graphql(yearlyQuery, {
    login: USERNAME,
    from: fromDate.toISOString(),
    to: toDate.toISOString()
  });
  const collection = data.user.contributionsCollection;
  lifetimeCommits += collection.totalCommitContributions;
  if (year === currentYear) currentYearCollection = collection;
}

if (!currentYearCollection) throw new Error("Current-year contribution data is missing.");

const calendar = currentYearCollection.contributionCalendar;
const days = calendar.weeks.flatMap(week => week.contributionDays)
  .filter(day => day.date >= `${currentYear}-01-01` && day.date <= todayISO);

if (!days.length) throw new Error("GitHub returned no contribution days for the current year.");

const ytdContributions = calendar.totalContributions;
const ytdCommits = currentYearCollection.totalCommitContributions;
const activeDays = days.filter(day => day.contributionCount > 0).length;
const maxCount = Math.max(1, ...days.map(day => day.contributionCount));
const colors = ["#242936", "#253e61", "#315b91", "#477fbe", "#80b9ff"];
const cell = 13, gap = 4, step = cell + gap;
const firstDay = new Date(`${currentYear}-01-01T00:00:00Z`).getUTCDay();
const left = 48, top = 62;
const yearStartMs = Date.parse(`${currentYear}-01-01T00:00:00Z`);

const monthLabels = [];
let previousMonth = -1;
for (const day of days) {
  const date = new Date(`${day.date}T00:00:00Z`);
  const month = date.getUTCMonth();
  if (month !== previousMonth) {
    const index = Math.round((Date.parse(`${day.date}T00:00:00Z`) - yearStartMs) / 86400000);
    monthLabels.push({
      x: left + Math.floor((firstDay + index) / 7) * step,
      label: date.toLocaleString("en", { month: "short", timeZone: "UTC" })
    });
    previousMonth = month;
  }
}
const monthText = monthLabels.map(({x,label}) =>
  `<text x="${x}" y="43" class="month">${label}</text>`
).join("");
const dayLabels = ["S","M","T","W","T","F","S"].map((label,i) =>
  i % 2 ? `<text x="24" y="${top + i * step + 10}" class="day">${label}</text>` : ""
).join("");

const cells = days.map(day => {
  const index = Math.round((Date.parse(`${day.date}T00:00:00Z`) - yearStartMs) / 86400000);
  const offset = firstDay + index;
  const x = left + Math.floor(offset / 7) * step;
  const y = top + (offset % 7) * step;
  const count = day.contributionCount;
  const level = count === 0 ? 0 : Math.min(4, Math.ceil(count / maxCount * 4));
  return `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" fill="${colors[level]}"><title>${day.date}: ${count} contributions</title></rect>`;
}).join("");

const graph = `<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="190" viewBox="0 0 1120 190">
<rect width="1120" height="190" rx="12" fill="#20232d"/>
<path d="M1 42H1119" stroke="#414858"/>
<text x="24" y="27" class="title">CONTRIBUTION ACTIVITY // ${currentYear}</text>
<text x="1096" y="27" text-anchor="end" class="meta">UPDATED ${todayISO}</text>
<style>.title{font:700 13px monospace;fill:#e9eaf2;letter-spacing:1px}.meta,.month,.day,.legend{font:10px monospace;fill:#929bad}</style>
${monthText}${dayLabels}${cells}
<text x="24" y="178" class="legend">${ytdContributions.toLocaleString("en-US")} CONTRIBUTIONS IN ${currentYear}</text>
<text x="1096" y="178" text-anchor="end" class="legend">LESS  ▪ ▪ ▪ ▪  MORE</text>
<rect x="980" y="168" width="9" height="9" rx="2" fill="${colors[0]}"/><rect x="994" y="168" width="9" height="9" rx="2" fill="${colors[1]}"/><rect x="1008" y="168" width="9" height="9" rx="2" fill="${colors[2]}"/><rect x="1022" y="168" width="9" height="9" rx="2" fill="${colors[3]}"/><rect x="1036" y="168" width="9" height="9" rx="2" fill="${colors[4]}"/>
</svg>`;

const card = `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="165" viewBox="0 0 540 165">
<rect width="540" height="165" rx="12" fill="#20232d"/><rect x="1" y="1" width="538" height="163" rx="11" fill="none" stroke="#596273"/>
<text x="24" y="29" font-family="monospace" font-size="12" font-weight="700" fill="#e9eaf2">ACCOUNT TOTALS // SINCE JOINING</text>
<text x="516" y="29" text-anchor="end" font-family="monospace" font-size="10" fill="#929bad">SINCE ${user.createdAt.slice(0,10)}</text>
<path d="M24 42H516" stroke="#414858"/>
<text x="24" y="92" font-family="monospace" font-size="35" font-weight="700" fill="#80b9ff">${lifetimeCommits.toLocaleString("en-US")}</text>
<text x="26" y="113" font-family="monospace" font-size="10" fill="#aeb6c5">LIFETIME PUBLIC COMMITS</text>
<text x="294" y="83" font-family="monospace" font-size="25" font-weight="700" fill="#d94dbd">${ytdContributions.toLocaleString("en-US")}</text>
<text x="294" y="101" font-family="monospace" font-size="10" fill="#aeb6c5">${currentYear} CONTRIBUTIONS</text>
<text x="294" y="132" font-family="monospace" font-size="15" font-weight="700" fill="#e9eaf2">${ytdCommits.toLocaleString("en-US")}</text>
<text x="350" y="132" font-family="monospace" font-size="10" fill="#aeb6c5">COMMITS IN ${currentYear}</text>
</svg>`;

await mkdir("assets", { recursive: true });
await writeFile("assets/contribution-2026.svg", graph);
await writeFile("assets/contribution-stats-2026.svg", card);
console.log(JSON.stringify({
  accountCreatedAt: user.createdAt,
  lifetimePublicCommits: lifetimeCommits,
  year: currentYear,
  ytdContributions,
  ytdCommits,
  activeDays,
  updated: todayISO
}));

// Refresh uses one GitHub contribution query per calendar year for lifetime accuracy.
