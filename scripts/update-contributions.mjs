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
let lifetimeContributions = 0;
const allContributionDays = [];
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
  lifetimeContributions += collection.contributionCalendar.totalContributions;
  allContributionDays.push(...collection.contributionCalendar.weeks.flatMap(week => week.contributionDays));
  if (year === currentYear) currentYearCollection = collection;
}

if (!currentYearCollection) throw new Error("Current-year contribution data is missing.");

const calendar = currentYearCollection.contributionCalendar;
const days = calendar.weeks.flatMap(week => week.contributionDays)
  .filter(day => day.date >= `${currentYear}-01-01` && day.date <= todayISO);

if (!days.length) throw new Error("GitHub returned no contribution days for the current year.");

const uniqueDays = [...new Map(allContributionDays.map(day => [day.date, day])).values()]
  .sort((a,b) => a.date.localeCompare(b.date));
const activeDates = uniqueDays.filter(day => day.contributionCount > 0).map(day => day.date);
let longestStreak = { count: 0, from: null, to: null };
let run = null;
for (const date of activeDates) {
  const previous = run ? new Date(`${run.to}T00:00:00Z`) : null;
  const current = new Date(`${date}T00:00:00Z`);
  const consecutive = previous && (current - previous) === 86400000;
  if (!consecutive) run = { count: 1, from: date, to: date };
  else { run.count++; run.to = date; }
  if (run.count > longestStreak.count) longestStreak = { ...run };
}
const lastActiveDate = activeDates.at(-1) ?? null;
const todayDate = new Date(`${todayISO}T00:00:00Z`);
const lastActiveAge = lastActiveDate
  ? Math.floor((todayDate - new Date(`${lastActiveDate}T00:00:00Z`)) / 86400000)
  : Infinity;
let currentStreak = 0;
if (lastActiveAge <= 1) {
  let expected = new Date(`${lastActiveDate}T00:00:00Z`);
  for (let i = activeDates.length - 1; i >= 0; i--) {
    const date = new Date(`${activeDates[i]}T00:00:00Z`);
    if (date.getTime() !== expected.getTime()) break;
    currentStreak++;
    expected = new Date(expected.getTime() - 86400000);
  }
}
const formatDate = date => date
  ? new Date(`${date}T00:00:00Z`).toLocaleDateString("en", {day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"})
  : "NOT YET";
const streakCard = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="220" viewBox="0 0 1080 220">
<rect width="1080" height="220" rx="12" fill="#20232d"/><rect x="1" y="1" width="1078" height="218" rx="11" fill="none" stroke="#596273"/>
<text x="26" y="30" font-family="monospace" font-size="15" font-weight="700" fill="#e9eaf2">GITHUB STREAK TRACKER // SINCE JOINING</text>
<text x="1054" y="30" text-anchor="end" font-family="monospace" font-size="13" fill="#929bad">UPDATED ${todayISO}</text>
<path d="M26 44H1054" stroke="#414858"/>
<text x="28" y="91" font-family="monospace" font-size="38" font-weight="700" fill="#d94dbd">${currentStreak}</text>
<text x="30" y="111" font-family="monospace" font-size="14" fill="#aeb6c5">CURRENT STREAK · DAYS</text>
<path d="M350 61V190M710 61V190" stroke="#414858"/>
<text x="380" y="91" font-family="monospace" font-size="38" font-weight="700" fill="#80b9ff">${longestStreak.count}</text>
<text x="382" y="111" font-family="monospace" font-size="14" fill="#aeb6c5">LONGEST STREAK · DAYS</text>
<text x="382" y="143" font-family="monospace" font-size="14" fill="#e9eaf2">FROM  ${formatDate(longestStreak.from)}</text>
<text x="382" y="164" font-family="monospace" font-size="14" fill="#e9eaf2">TO    ${formatDate(longestStreak.to)}</text>
<text x="744" y="91" font-family="monospace" font-size="30" font-weight="700" fill="#f0c36a">${activeDates.length.toLocaleString("en-US")}</text>
<text x="746" y="111" font-family="monospace" font-size="14" fill="#aeb6c5">ACTIVE DAYS · LIFETIME</text>
<text x="744" y="151" font-family="monospace" font-size="23" font-weight="700" fill="#78c9a5">${lifetimeContributions.toLocaleString("en-US")}</text>
<text x="746" y="171" font-family="monospace" font-size="14" fill="#aeb6c5">TOTAL CONTRIBUTIONS · LIFETIME</text>
<text x="28" y="190" font-family="monospace" font-size="12" fill="#929bad">STREAKS COUNT CONSECUTIVE DAYS WITH AT LEAST ONE GITHUB CONTRIBUTION</text>
</svg>`;
const ytdContributions = calendar.totalContributions;
const ytdCommits = currentYearCollection.totalCommitContributions;
const activeDays = days.filter(day => day.contributionCount > 0).length;
const yearStartMs = Date.parse(`${currentYear}-01-01T00:00:00Z`);
const weekMap = new Map();
for (const day of days) {
  const index = Math.floor((Date.parse(`${day.date}T00:00:00Z`) - yearStartMs) / 86400000);
  const week = Math.floor(index / 7);
  const current = weekMap.get(week) ?? { total: 0, first: day.date, last: day.date };
  current.total += day.contributionCount;
  current.last = day.date;
  weekMap.set(week, current);
}
const weeklyTotals = [...weekMap.entries()].sort((a,b)=>a[0]-b[0]).map(([week,value]) => ({
  week, total: value.total, label: `${value.first} – ${value.last}`
}));
const maxWeekly = Math.max(1, ...weeklyTotals.map(item => item.total));
const chart = { left: 70, right: 1080, top: 58, bottom: 145 };
const plotWidth = chart.right - chart.left;
const plotHeight = chart.bottom - chart.top;
const points = weeklyTotals.map((item, index) => ({
  x: chart.left + (index / Math.max(1, weeklyTotals.length - 1)) * plotWidth,
  y: chart.bottom - (item.total / maxWeekly) * plotHeight,
  ...item
}));
const linePath = points.map((point, index) =>
  `${index === 0 ? "M" : "L"} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`
).join(" ");
const areaPath = `${linePath} L ${chart.right} ${chart.bottom} L ${chart.left} ${chart.bottom} Z`;
const grid = [0, 0.25, 0.5, 0.75, 1].map(fraction => {
  const y = chart.bottom - fraction * plotHeight;
  const value = Math.round(maxWeekly * fraction);
  return `<line x1="${chart.left}" y1="${y}" x2="${chart.right}" y2="${y}" stroke="#343b4a" stroke-dasharray="3 5"/><text x="56" y="${y + 3}" text-anchor="end" class="axis">${value}</text>`;
}).join("");
const monthTicks = [];
for (let month = 0; month < 12; month++) {
  const date = new Date(Date.UTC(currentYear, month, 1));
  if (date > now) break;
  const dayIndex = Math.floor((date.getTime() - yearStartMs) / 86400000);
  const weekIndex = Math.floor(dayIndex / 7);
  const x = chart.left + (weekIndex / Math.max(1, weeklyTotals.length - 1)) * plotWidth;
  monthTicks.push(`<text x="${x}" y="164" text-anchor="middle" class="axis">${date.toLocaleString("en", {month:"short",timeZone:"UTC"})}</text>`);
}
const circles = points.map(point =>
  `<circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="3" fill="#d94dbd"><title>${point.label}: ${point.total} contributions</title></circle>`
).join("");
const graph = `<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="190" viewBox="0 0 1120 190">
<rect width="1120" height="190" rx="12" fill="#20232d"/>
<path d="M1 42H1119" stroke="#414858"/>
<text x="24" y="27" class="title">WEEKLY CONTRIBUTION TREND // ${currentYear}</text>
<text x="1096" y="27" text-anchor="end" class="meta">UPDATED ${todayISO}</text>
<style>.title{font:700 15px monospace;fill:#e9eaf2;letter-spacing:1px}.meta,.axis,.legend{font:13px monospace;fill:#929bad}</style>
${grid}
<path d="${areaPath}" fill="#477fbe" opacity="0.16"/>
<path d="${linePath}" fill="none" stroke="#80b9ff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
${circles}
${monthTicks.join("")}
<text x="24" y="183" class="legend">${ytdContributions.toLocaleString("en-US")} TOTAL CONTRIBUTIONS · ${weeklyTotals.length} WEEKS TRACKED</text>
<text x="1096" y="183" text-anchor="end" class="legend">WEEKLY CONTRIBUTIONS</text>
</svg>`;

const card = `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="165" viewBox="0 0 540 165">
<rect width="540" height="165" rx="12" fill="#20232d"/><rect x="1" y="1" width="538" height="163" rx="11" fill="none" stroke="#596273"/>
<text x="24" y="29" font-family="monospace" font-size="15" font-weight="700" fill="#e9eaf2">ACCOUNT TOTALS // SINCE JOINING</text>
<text x="516" y="29" text-anchor="end" font-family="monospace" font-size="11" fill="#929bad">SINCE ${user.createdAt.slice(0,10)}</text>
<path d="M24 42H516" stroke="#414858"/>
<text x="24" y="92" font-family="monospace" font-size="39" font-weight="700" fill="#80b9ff">${lifetimeCommits.toLocaleString("en-US")}</text>
<text x="26" y="113" font-family="monospace" font-size="13" fill="#aeb6c5">LIFETIME PUBLIC COMMITS</text>
<text x="294" y="83" font-family="monospace" font-size="29" font-weight="700" fill="#d94dbd">${ytdContributions.toLocaleString("en-US")}</text>
<text x="294" y="101" font-family="monospace" font-size="13" fill="#aeb6c5">${currentYear} CONTRIBUTIONS</text>
<text x="294" y="132" font-family="monospace" font-size="18" font-weight="700" fill="#e9eaf2">${ytdCommits.toLocaleString("en-US")}</text>
<text x="350" y="132" font-family="monospace" font-size="13" fill="#aeb6c5">COMMITS IN ${currentYear}</text>
</svg>`;

async function githubRest(url) {
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "Dharsh0109-Profile-Analytics"
    }
  });
  if (!response.ok) throw new Error(`GitHub REST error ${response.status}: ${url}`);
  return response.json();
}

const repositories = await githubRest(`https://api.github.com/users/${USERNAME}/repos?per_page=100&type=owner`);
const languageTotals = new Map();
for (const repository of repositories.filter(item => !item.fork)) {
  const languages = await githubRest(`https://api.github.com/repos/${USERNAME}/${repository.name}/languages`);
  for (const [language, bytes] of Object.entries(languages)) {
    languageTotals.set(language, (languageTotals.get(language) ?? 0) + bytes);
  }
}
const languageRows = [...languageTotals.entries()]
  .sort((a,b) => b[1]-a[1])
  .slice(0,6);
const languageBytes = languageRows.reduce((sum,item)=>sum+item[1],0) || 1;
const languagePalette = ["#80b9ff","#d94dbd","#f0c36a","#78c9a5","#a78bfa","#e58b63"];
let languageX = 24;
const languageBar = languageRows.map(([name,bytes],index) => {
  const width = 492 * bytes / languageBytes;
  const segment = `<rect x="${languageX.toFixed(2)}" y="59" width="${width.toFixed(2)}" height="12" rx="3" fill="${languagePalette[index]}"/>`;
  languageX += width;
  return segment;
}).join("");
const languageLegend = languageRows.map(([name,bytes],index) => {
  const x = index % 2 === 0 ? 24 : 282;
  const y = 98 + Math.floor(index/2)*23;
  const percent = (bytes/languageBytes*100).toFixed(1);
  return `<circle cx="${x}" cy="${y-3}" r="4" fill="${languagePalette[index]}"/><text x="${x+12}" y="${y}" class="language">${name}</text><text x="${x+238}" y="${y}" text-anchor="end" class="percent">${percent}%</text>`;
}).join("");
const languageCard = `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="165" viewBox="0 0 540 165">
<rect width="540" height="165" rx="12" fill="#20232d"/><rect x="1" y="1" width="538" height="163" rx="11" fill="none" stroke="#596273"/>
<text x="24" y="29" font-family="monospace" font-size="15" font-weight="700" fill="#e9eaf2">LANGUAGE DISTRIBUTION // PUBLIC REPOS</text>
<text x="516" y="29" text-anchor="end" font-family="monospace" font-size="11" fill="#929bad">TOP ${languageRows.length}</text>
<path d="M24 42H516" stroke="#414858"/>
<rect x="24" y="59" width="492" height="12" rx="3" fill="#343b4a"/>
${languageBar}
<style>.language{font:14px monospace;fill:#e9eaf2}.percent{font:13px monospace;fill:#aeb6c5}</style>
${languageLegend}
</svg>`;

await mkdir("assets", { recursive: true });
await writeFile("assets/contribution-2026.svg", graph);
await writeFile("assets/contribution-stats-2026.svg", card);
await writeFile("assets/language-stats.svg", languageCard);
await writeFile("assets/streak-stats.svg", streakCard);
console.log(JSON.stringify({
  accountCreatedAt: user.createdAt,
  lifetimePublicCommits: lifetimeCommits,
  lifetimeContributions,
  currentStreak,
  longestStreak,
  activeDaysLifetime: activeDates.length,
  year: currentYear,
  ytdContributions,
  ytdCommits,
  activeDays,
  languageBreakdown: languageRows.map(([name,bytes]) => ({name, percentage: Number((bytes/languageBytes*100).toFixed(1))})),
  updated: todayISO
}));

// Refresh uses one GitHub contribution query per calendar year for lifetime accuracy.
