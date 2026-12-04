// Generates the pixel-style profile cards into dist/.
// Edit CONFIG to change the text and the projects shown.
import { writeFileSync, mkdirSync } from "node:fs";

const CONFIG = {
  name: "Falah Rauf Alvaro Waradana",
  role: "Software & Game Developer",
  bio: [
    "I like building things people can use and play: full-stack web apps,",
    "pixel-art games and desktop tools. Clean design, code that just works.",
  ],
  tags: ["FULL-STACK WEB", "GAME DESIGN", "UI/UX", "DESKTOP TOOLS"],
  links: [
    { file: "link-portfolio.svg", label: "PORTFOLIO", icon: "globe" },
    { file: "link-instagram.svg", label: "INSTAGRAM", icon: "camera" },
  ],
  // owner defaults to your own account
  projects: [
    { repo: "detective-cipher", desc: "Pixel-art detective game for learning function composition and inverses" },
    { owner: "Niawra", repo: "WebFasTanggap", desc: "School facility damage reporting system with a Laravel backoffice and AI assistant" },
    { owner: "KiandrAHD", repo: "AsetKita", desc: "AI-powered asset portfolio tracker with realtime market charts" },
    { repo: "custom-dock", desc: "Custom desktop dock written in Rust" },
  ],
};

const USER = process.env.GH_USER;
const TOKEN = process.env.GH_TOKEN;

// ---------- palette ----------
const BG = "#0d1117";
const CARD = "#111820";
const BORDER = "#263040";
const GREEN = "#3fb950";
const WHITE = "#f0f6fc";
const MUTED = "#8b949e";
const LEVELS = ["#161b22", "#0e4429", "#006d32", "#26a641", "#39d353"];
const SANS = "font-family=\"'Segoe UI', Ubuntu, Helvetica, Arial, sans-serif\"";
const MONO = "font-family=\"ui-monospace, 'SFMono-Regular', Consolas, 'Liberation Mono', monospace\"";

// ---------- data ----------
async function gql(query, variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data;
}

const { user: u } = await gql(
  `query($login: String!) {
    user(login: $login) {
      login name avatarUrl
      followers { totalCount }
      pullRequests { totalCount }
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount contributionLevel } }
        }
      }
      all: repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
        totalCount
        nodes {
          name description stargazerCount
          primaryLanguage { name color }
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name color } } }
        }
      }
      recent: repositories(first: 6, ownerAffiliations: OWNER, privacy: PUBLIC, orderBy: { field: PUSHED_AT, direction: DESC }) {
        nodes {
          name
          defaultBranchRef { target { ... on Commit {
            history(first: 5) { nodes { abbreviatedOid messageHeadline committedDate author { user { login } } } }
          } } }
        }
      }
    }
  }`,
  { login: USER }
);

const repos = u.all.nodes;
const stars = repos.reduce((n, r) => n + r.stargazerCount, 0);

const langMap = {};
for (const r of repos)
  for (const e of r.languages.edges) {
    const l = (langMap[e.node.name] ||= { name: e.node.name, color: e.node.color || "#8b949e", size: 0 });
    l.size += e.size;
  }
const langs = Object.values(langMap).sort((a, b) => b.size - a.size);

const days = u.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
const levelOf = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
const yearTotal = u.contributionsCollection.contributionCalendar.totalContributions;
let best = 0, run = 0;
for (const d of days) { run = d.contributionCount > 0 ? run + 1 : 0; best = Math.max(best, run); }
let current = 0;
{
  let i = days.length - 1;
  if (days[i] && days[i].contributionCount === 0) i--; // today may still be empty
  for (; i >= 0 && days[i].contributionCount > 0; i--) current++;
}

const commits = u.recent.nodes
  .flatMap((r) =>
    (r.defaultBranchRef?.target?.history?.nodes || [])
      .filter((c) => c.author?.user?.login?.toLowerCase() === USER.toLowerCase())
      .map((c) => ({ ...c, repo: r.name }))
  )
  .sort((a, b) => b.committedDate.localeCompare(a.committedDate))
  .slice(0, 5);

// project repos (can live on other accounts)
const projectRepos = await Promise.all(
  CONFIG.projects.map(async (p) => {
    try {
      const d = await gql(
        `query($o: String!, $n: String!) { repository(owner: $o, name: $n) { name description stargazerCount primaryLanguage { name color } } }`,
        { o: p.owner || USER, n: p.repo }
      );
      return d.repository;
    } catch {
      return null;
    }
  })
);

let avatar = "";
try {
  const url = new URL(u.avatarUrl);
  url.searchParams.set("s", "40");
  const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
  avatar = `data:image/png;base64,${buf.toString("base64")}`;
} catch {}

// ---------- helpers ----------
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const svg = (w, h, body, extra = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" ${extra}>\n${body}\n</svg>\n`;
const card = (w, h) => `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="12" fill="${CARD}" stroke="${BORDER}" stroke-width="1.5"/>`;
const r = (x, y, w, h, fill, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;

// 5x7 pixel font
const GLYPHS = {
  A: ".###.|#...#|#...#|#####|#...#|#...#|#...#", B: "####.|#...#|#...#|####.|#...#|#...#|####.",
  C: ".####|#....|#....|#....|#....|#....|.####", D: "####.|#...#|#...#|#...#|#...#|#...#|####.",
  E: "#####|#....|#....|####.|#....|#....|#####", F: "#####|#....|#....|####.|#....|#....|#....",
  G: ".####|#....|#....|#.###|#...#|#...#|.###.", H: "#...#|#...#|#...#|#####|#...#|#...#|#...#",
  I: "#####|..#..|..#..|..#..|..#..|..#..|#####", J: "..###|...#.|...#.|...#.|...#.|#..#.|.##..",
  K: "#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#", L: "#....|#....|#....|#....|#....|#....|#####",
  M: "#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#", N: "#...#|##..#|#.#.#|#..##|#...#|#...#|#...#",
  O: ".###.|#...#|#...#|#...#|#...#|#...#|.###.", P: "####.|#...#|#...#|####.|#....|#....|#....",
  Q: ".###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#", R: "####.|#...#|#...#|####.|#.#..|#..#.|#...#",
  S: ".####|#....|#....|.###.|....#|....#|####.", T: "#####|..#..|..#..|..#..|..#..|..#..|..#..",
  U: "#...#|#...#|#...#|#...#|#...#|#...#|.###.", V: "#...#|#...#|#...#|#...#|#...#|.#.#.|..#..",
  W: "#...#|#...#|#...#|#.#.#|#.#.#|##.##|#...#", X: "#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#",
  Y: "#...#|#...#|.#.#.|..#..|..#..|..#..|..#..", Z: "#####|....#|...#.|..#..|.#...|#....|#####",
  0: ".###.|#...#|#..##|#.#.#|##..#|#...#|.###.", 1: "..#..|.##..|..#..|..#..|..#..|..#..|.###.",
  2: ".###.|#...#|....#|...#.|..#..|.#...|#####", 3: "####.|....#|....#|.###.|....#|....#|####.",
  4: "...#.|..##.|.#.#.|#..#.|#####|...#.|...#.", 5: "#####|#....|####.|....#|....#|#...#|.###.",
  6: ".###.|#....|#....|####.|#...#|#...#|.###.", 7: "#####|....#|...#.|..#..|.#...|.#...|.#...",
  8: ".###.|#...#|#...#|.###.|#...#|#...#|.###.", 9: ".###.|#...#|#...#|.####|....#|....#|.###.",
  ">": "#....|.#...|..#..|...#.|..#..|.#...|#....", "-": ".....|.....|.....|#####|.....|.....|.....",
  ".": ".....|.....|.....|.....|.....|.##..|.##..", "*": ".....|..#..|#.#.#|.###.|#.#.#|..#..|.....",
  " ": ".....|.....|.....|.....|.....|.....|.....", "/": "....#|....#|...#.|..#..|.#...|#....|#....",
};
const pxWidth = (text, px) => text.length * 6 * px - px;
function pixelText(text, x, y, px, fill) {
  let d = "";
  [...text.toUpperCase()].forEach((ch, i) => {
    const rows = (GLYPHS[ch] || GLYPHS[" "]).split("|");
    rows.forEach((row, ry) =>
      [...row].forEach((c, rx) => {
        if (c === "#") d += `M${x + (i * 6 + rx) * px} ${y + ry * px}h${px}v${px}h-${px}z`;
      })
    );
  });
  return `<path d="${d}" fill="${fill}" shape-rendering="crispEdges"/>`;
}
const header = (text, x = 32, y = 30) => pixelText("> " + text, x, y, 2, GREEN);

function wrap(text, max) {
  const lines = [];
  let line = "";
  for (const w of String(text).split(/\s+/)) {
    if ((line + " " + w).trim().length > max) { lines.push(line.trim()); line = w; }
    else line += " " + w;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

function hash(str) {
  let h = 2166136261;
  for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function mix(hex, other, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const a = p(hex), b = p(other);
  return "#" + a.map((v, i) => Math.round(v * (1 - t) + b[i] * t).toString(16).padStart(2, "0")).join("");
}

mkdirSync("dist", { recursive: true });
const out = (name, content) => writeFileSync(`dist/${name}`, content);

// The output branch only holds these images: tell Vercel not to deploy it,
// so every refresh stops showing up as a failed deployment.
out("vercel.json", JSON.stringify({ git: { deploymentEnabled: { output: false } } }, null, 2) + "\n");

// ---------- room ----------
{
  const W = 800, H = 360;
  let b = "";
  b += `<defs><clipPath id="win"><rect x="68" y="58" width="144" height="114"/></clipPath>
<clipPath id="scr"><rect x="308" y="104" width="220" height="96"/></clipPath>
<clipPath id="room"><rect width="${W}" height="${H}" rx="14"/></clipPath>
<style>
.cloud{animation:cloud 26s linear infinite}
@keyframes cloud{from{transform:translateX(-90px)}to{transform:translateX(170px)}}
.min{transform-origin:680px 72px;animation:spin 20s linear infinite}
.hour{transform-origin:680px 72px;animation:spin 240s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.z{animation:z 3s ease-in-out infinite;opacity:0}
.z2{animation-delay:1.5s}
@keyframes z{0%{opacity:0;transform:translate(0,0)}30%{opacity:1}100%{opacity:0;transform:translate(10px,-24px)}}
.cur{animation:blink 1s steps(1) infinite}
@keyframes blink{50%{opacity:0}}
.tail{transform-origin:618px 276px;animation:tail 2.4s ease-in-out infinite}
@keyframes tail{50%{transform:rotate(-8deg)}}
</style></defs>
<g clip-path="url(#room)" shape-rendering="crispEdges">`;
  // wall + stripes
  b += r(0, 0, W, H, "#1f2438");
  for (let x = 0; x < W; x += 40) b += r(x + 20, 0, 20, 280, "#1b2033");
  // floor
  b += r(0, 276, W, 6, "#2e2018") + r(0, 282, W, 78, "#4a3426");
  for (let y = 300, k = 0; y < H; y += 20, k++) {
    b += r(0, y, W, 2, "#3a281d");
    for (let x = (k % 2) * 60; x < W; x += 120) b += r(x, y - 18, 2, 18, "#3a281d");
  }
  // window
  b += r(60, 50, 160, 130, "#10131f");
  b += `<g clip-path="url(#win)">${r(68, 58, 144, 114, "#7cc0f2")}`;
  b += r(150, 76, 24, 16, "#f6d55c") + r(146, 80, 32, 8, "#f6d55c");
  b += `<g class="cloud">${r(90, 70, 40, 10, "#ffffff")}${r(98, 62, 22, 8, "#ffffff")}${r(60, 110, 30, 8, "#ffffff")}${r(66, 104, 16, 6, "#ffffff")}</g></g>`;
  b += r(136, 58, 8, 114, "#10131f") + r(68, 111, 144, 8, "#10131f");
  b += r(50, 180, 180, 8, "#6b4a2f");
  // name sign
  const name = (u.login || USER).toUpperCase();
  const px = 4, tw = pxWidth(name, px), sw = tw + 36;
  const sx = 415 - sw / 2;
  b += r(sx, 34, sw, 50, "#10131f") + r(sx + 4, 38, sw - 8, 42, "#f3ead7");
  b += pixelText(name, sx + 18, 45, px, "#10131f");
  // lamp
  b += `<polygon points="262,124 294,124 316,210 240,210" fill="#f6d55c" opacity="0.08"/>`;
  b += r(275, 122, 6, 88, "#3a4152") + r(264, 204, 28, 6, "#3a4152");
  b += `<polygon points="264,108 292,108 298,124 258,124" fill="#f2c94c"/>`;
  // desk
  b += r(250, 210, 320, 12, "#6b4a2f") + r(250, 222, 320, 4, "#553a24");
  b += r(266, 226, 10, 50, "#553a24") + r(544, 226, 10, 50, "#553a24");
  // monitor
  b += r(300, 96, 236, 112, "#3a4152") + r(308, 104, 220, 96, "#0b1530");
  b += r(408, 206, 20, 4, "#3a4152");
  // fit a commit message into the screen without cutting a word in half
  const fit = (text, max) => {
    if (text.length <= max) return text;
    const cut = text.slice(0, max - 3);
    const sp = cut.lastIndexOf(" ");
    return (sp > max / 2 ? cut.slice(0, sp) : cut).replace(/[\s,.:;-]+$/, "") + "...";
  };
  const MAXC = 38;
  b += `<g clip-path="url(#scr)">`;
  b += `<text x="314" y="117" ${MONO} font-size="8.5" fill="#e6edf3">$ git log --oneline</text>`;
  const shown = commits.length ? commits : [{ abbreviatedOid: "", messageHeadline: "no recent public commits" }];
  shown.forEach((c, i) => {
    const y = 130 + i * 13;
    const oid = c.abbreviatedOid ? c.abbreviatedOid.slice(0, 7) : "";
    b += `<text x="314" y="${y}" ${MONO} font-size="8.5" fill="#7ee787">`;
    if (oid) b += `<tspan fill="#e3b341">${oid}</tspan> `;
    b += `${esc(fit(c.messageHeadline, MAXC - (oid ? 8 : 0)))}</text>`;
  });
  b += `<rect class="cur" x="314" y="${123 + shown.length * 13}" width="5" height="9" fill="#7ee787"/></g>`;
  // mug
  b += r(546, 194, 14, 16, "#e6e6e6") + r(560, 198, 4, 8, "#e6e6e6");
  // chair
  b += r(383, 232, 70, 7, "#2b3142") + r(414, 239, 8, 37, "#2b3142") + r(397, 272, 42, 4, "#2b3142");
  // plant
  b += r(176, 190, 4, 56, "#2ea043");
  b += r(160, 200, 16, 6, "#2ea043") + r(180, 214, 18, 6, "#2ea043") + r(162, 226, 14, 6, "#2ea043") + r(180, 186, 14, 6, "#2ea043");
  b += r(156, 246, 44, 6, "#9c5525") + r(160, 252, 36, 26, "#b5652b");
  // clock
  b += `<circle cx="680" cy="72" r="26" fill="#10131f"/><circle cx="680" cy="72" r="22" fill="#f3ead7"/>`;
  b += `<g class="hour">${r(678, 58, 4, 16, "#10131f")}</g><g class="min">${r(679, 52, 2, 22, "#10131f")}</g>`;
  b += r(677, 69, 6, 6, "#10131f");
  // shelves + books (one per language)
  b += r(600, 150, 160, 8, "#6b4a2f") + r(600, 230, 160, 8, "#6b4a2f");
  let bx = 612, shelfY = 150;
  langs.slice(0, 14).forEach((l, i) => {
    const h = 22 + (hash(l.name) % 14), w = 14 + (hash(l.name + "w") % 4);
    if (bx + w > 752) { bx = 612; shelfY = 230; }
    b += r(bx, shelfY - h, w, h, l.color) + r(bx, shelfY - h + 4, w, 2, mix(l.color, "#000000", 0.35));
    bx += w + 3;
  });
  // cat
  b += `<g class="tail">${r(596, 270, 24, 5, "#e8964a")}</g>`;
  b += r(618, 260, 52, 18, "#e8964a") + r(626, 266, 36, 3, "#c97a35");
  b += r(664, 252, 20, 22, "#e8964a") + r(664, 246, 5, 6, "#e8964a") + r(679, 246, 5, 6, "#e8964a");
  b += r(668, 262, 4, 2, "#3a2414") + r(676, 262, 4, 2, "#3a2414");
  b += `<g class="z">${pixelText("Z", 690, 226, 2, "#9aa4b8")}</g><g class="z z2">${pixelText("Z", 700, 214, 2, "#9aa4b8")}</g>`;
  b += `</g>`;
  out("room.svg", svg(W, H, b));
}

// ---------- about ----------
{
  const W = 800, H = 250;
  let b = card(W, H) + header("ABOUT", 32, 30);
  b += `<text x="32" y="92" ${SANS} font-size="28" font-weight="700" fill="${WHITE}">${esc(CONFIG.name)}</text>`;
  b += `<text x="32" y="118" ${MONO} font-size="13" fill="${GREEN}">${esc(CONFIG.role)}</text>`;
  CONFIG.bio.forEach((l, i) => (b += `<text x="32" y="${150 + i * 21}" ${SANS} font-size="14.5" fill="#c9d1d9">${esc(l)}</text>`));
  let tx = 32;
  CONFIG.tags.forEach((t) => {
    const w = pxWidth(t, 1.5) + 20;
    b += `<rect x="${tx}" y="200" width="${w}" height="24" rx="4" fill="${BG}" stroke="${BORDER}"/>`;
    b += pixelText(t, tx + 10, 207, 1.5, MUTED);
    tx += w + 8;
  });
  if (avatar) {
    b += r(650, 48, 120, 120, WHITE);
    b += `<image href="${avatar}" x="656" y="54" width="108" height="108" preserveAspectRatio="xMidYMid slice" style="image-rendering:pixelated" image-rendering="optimizeSpeed"/>`;
    b += `<text x="710" y="196" ${MONO} font-size="11" fill="${MUTED}" text-anchor="middle">@${esc(u.login)}</text>`;
  }
  out("about.svg", svg(W, H, b));
}

// ---------- link buttons ----------
{
  const ICONS = {
    globe: ["..###..", ".#.#.#.", "#..#..#", "#######", "#..#..#", ".#.#.#.", "..###.."],
    camera: [".#####.", "#....##", "#.###.#", "#.#.#.#", "#.###.#", "#.....#", ".#####."],
  };
  CONFIG.links.forEach((l) => {
    const W = 300, H = 56, px = 3;
    let b = `<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="10" fill="${CARD}" stroke="${BORDER}" stroke-width="1.5"/>`;
    let d = "";
    ICONS[l.icon].forEach((row, y) => [...row].forEach((c, x) => { if (c === "#") d += `M${22 + x * 3} ${18 + y * 3}h3v3h-3z`; }));
    b += `<path d="${d}" fill="${GREEN}" shape-rendering="crispEdges"/>`;
    b += pixelText(l.label, 58, 18, px, WHITE);
    b += pixelText(">", W - 34, 18, px, GREEN);
    out(l.file, svg(W, H, b));
  });
}

// ---------- stats ----------
{
  const W = 800, H = 110;
  const items = [
    [yearTotal, "CONTRIBUTIONS"],
    [u.pullRequests.totalCount, "PULL REQS"],
    [stars, "STARS"],
    [best + "D", "BEST STREAK"],
  ];
  let b = card(W, H);
  items.forEach(([v, label], i) => {
    const x = 32 + i * 190;
    b += pixelText(String(v), x, 26, 5, WHITE);
    b += pixelText(label, x, 74, 2, MUTED);
  });
  out("stats.svg", svg(W, H, b));
}

// ---------- projects ----------
{
  out(
    "projects-header.svg",
    svg(800, 44, header("PROJECTS", 2, 14) + `<line x1="${pxWidth("> PROJECTS", 2) + 18}" y1="21" x2="798" y2="21" stroke="${BORDER}" stroke-width="2" stroke-dasharray="6 6"/>`)
  );
  CONFIG.projects.forEach((p, idx) => {
    const repo = projectRepos[idx] || { name: p.repo, stargazerCount: 0 };
    const lang = repo.primaryLanguage || p.lang || { name: "", color: "#8b949e" };
    const color = lang.color || "#8b949e";
    const W = 400, H = 150;
    let b = card(W, H);
    // identicon: 7x7, mirrored
    const s = 80, n = 7, cs = s / n, ox = 20, oy = 35;
    let h = hash(repo.name);
    b += `<rect x="${ox}" y="${oy}" width="${s}" height="${s}" rx="8" fill="${mix(color, BG, 0.55)}"/>`;
    b += `<g shape-rendering="crispEdges">`;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < Math.ceil(n / 2); x++) {
        h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
        if (h % 100 < 52) {
          const fill = h % 7 === 0 ? mix(color, "#ffffff", 0.35) : color;
          b += r((ox + x * cs).toFixed(2), (oy + y * cs).toFixed(2), cs.toFixed(2), cs.toFixed(2), fill);
          if (x !== n - 1 - x) b += r((ox + (n - 1 - x) * cs).toFixed(2), (oy + y * cs).toFixed(2), cs.toFixed(2), cs.toFixed(2), fill);
        }
      }
    b += `</g>`;
    b += `<text x="118" y="44" ${MONO} font-size="14" font-weight="700" fill="${WHITE}">${esc(repo.name)}</text>`;
    wrap(p.desc || repo.description || "A project in progress.", 36)
      .slice(0, 3)
      .forEach((l, i) => (b += `<text x="118" y="${68 + i * 18}" ${SANS} font-size="12.5" fill="${MUTED}">${esc(l)}</text>`));
    b += pixelText("*", 118, 120, 2, GREEN) + pixelText(String(repo.stargazerCount), 134, 120, 2, GREEN);
    if (lang.name) {
      b += `<text x="${W - 20}" y="133" ${MONO} font-size="11" fill="${MUTED}" text-anchor="end">${esc(lang.name)}</text>`;
      b += `<rect x="${W - 34 - lang.name.length * 6.7}" y="124" width="10" height="10" rx="2" fill="${color}"/>`;
    }
    out(`project-${idx + 1}.svg`, svg(W, H, b));
  });
}

// ---------- activity (with space shooter) ----------
{
  const W = 800, H = 260, CELL = 12, GAP = 3, STEP = CELL + GAP;
  const weeks = u.contributionsCollection.contributionCalendar.weeks.slice(-26);
  const gx = 32, gy = 64;
  const gridW = weeks.length * STEP - GAP;
  const CX = gx + gridW / 2; // ship rest position
  const SHIP_Y = 196;

  const cells = [];
  weeks.forEach((w, x) =>
    w.contributionDays.forEach((d) => {
      const y = new Date(d.date + "T00:00:00Z").getUTCDay();
      cells.push({ x: gx + x * STEP, y: gy + y * STEP, level: levelOf[d.contributionLevel], count: d.contributionCount, date: d.date });
    })
  );
  let targets = cells.filter((c) => c.level > 0);
  if (targets.length > 110) targets = targets.sort((a, b) => b.count - a.count).slice(0, 110);
  targets.sort((a, b) => a.x - b.x || b.y - a.y);

  const START = 1, SLOT = 0.32, FLY = 0.2;
  const T = START + targets.length * SLOT + 3;
  const pct = (t) => ((t / T) * 100).toFixed(3) + "%";
  const shipX = (c) => c.x + CELL / 2 - CX;

  let css = `.ship{animation:ship ${T}s linear infinite}\n@keyframes ship{0%{transform:translateX(0)}`;
  targets.forEach((c, i) => (css += `${pct(START + i * SLOT)}{transform:translateX(${shipX(c)}px)}`));
  css += `${pct(T - 1)}{transform:translateX(0)}100%{transform:translateX(0)}}\n`;
  css += `.flame{animation:flame .15s steps(1) infinite}@keyframes flame{50%{opacity:.4}}\n`;
  css += `.tw{animation:tw 3s ease-in-out infinite}@keyframes tw{50%{opacity:.15}}\n`;
  let bullets = "", hits = "";
  targets.forEach((c, i) => {
    const a = START + i * SLOT, h = a + FLY, dy = c.y + CELL - SHIP_Y;
    css += `.b${i}{animation:b${i} ${T}s linear infinite;opacity:0}@keyframes b${i}{0%,${pct(a)}{opacity:0;transform:translateY(0)}${pct(a + 0.01)}{opacity:1;transform:translateY(0)}${pct(h)}{opacity:1;transform:translateY(${dy}px)}${pct(h + 0.01)},100%{opacity:0;transform:translateY(${dy}px)}}\n`;
    css += `.c${i}{animation:c${i} ${T}s linear infinite}@keyframes c${i}{0%,${pct(h)}{opacity:1;fill:${LEVELS[c.level]}}${pct(h + 0.05)}{opacity:1;fill:#ffffff}${pct(h + 0.3)},${pct(T - 0.6)}{opacity:0;fill:#ffffff}100%{opacity:1;fill:${LEVELS[c.level]}}}\n`;
    bullets += `<rect class="b${i}" x="${c.x + CELL / 2 - 1.5}" y="${SHIP_Y}" width="3" height="8" rx="1" fill="#7ee787"/>`;
    hits += `<rect class="c${i}" x="${c.x}" y="${c.y}" width="${CELL}" height="${CELL}" rx="2" fill="${LEVELS[c.level]}"/>`;
  });

  let b = `<defs><style>${css}</style><clipPath id="area"><rect x="16" y="50" width="${gridW + 32}" height="${H - 66}" rx="8"/></clipPath></defs>`;
  b += card(W, H) + header("ACTIVITY", 32, 30);
  b += `<g clip-path="url(#area)">`;
  for (let i = 0; i < 18; i++) {
    const hh = hash("star" + i);
    b += `<rect class="tw" x="${20 + (hh % (gridW + 24))}" y="${56 + ((hh >>> 10) % (H - 76))}" width="2" height="2" fill="#6e7681" style="animation-delay:${(hh % 30) / 10}s"/>`;
  }
  b += `<g shape-rendering="crispEdges">`;
  cells.forEach((c) => (b += `<rect x="${c.x}" y="${c.y}" width="${CELL}" height="${CELL}" rx="2" fill="${LEVELS[0]}"/>`));
  const hitSet = new Set(targets);
  cells.filter((c) => c.level > 0 && !hitSet.has(c)).forEach((c) => (b += `<rect x="${c.x}" y="${c.y}" width="${CELL}" height="${CELL}" rx="2" fill="${LEVELS[c.level]}"/>`));
  b += hits + `</g>` + bullets;
  const s = 3, sx = CX - 6.5 * s, sy = SHIP_Y;
  const SHIP = [
    "......#......",
    ".....###.....",
    ".....#w#.....",
    "....##w##....",
    "....#####....",
    "...#######...",
    "..##.###.##..",
    ".##..###..##.",
    "##...###...##",
  ];
  let ship = "";
  SHIP.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === "#") ship += r(sx + x * s, sy + y * s, s, s, "#58a6ff");
      if (ch === "w") ship += r(sx + x * s, sy + y * s, s, s, "#cae8ff");
    })
  );
  ship += `<g class="flame">${r(sx + 5 * s, sy + 9 * s, 3 * s, s, "#f0883e")}${r(sx + 6 * s, sy + 10 * s, s, s * 2, "#f0883e")}</g>`;
  b += `<g class="ship" shape-rendering="crispEdges">${ship}</g></g>`;

  [["CURRENT STREAK", `${current} days`], ["BEST STREAK", `${best} days`], ["THIS YEAR", `${yearTotal}`]].forEach(([k, v], i) => {
    const y = 80 + i * 52;
    b += `<text x="480" y="${y}" ${MONO} font-size="10" letter-spacing="1" fill="${MUTED}">${k}</text>`;
    b += `<text x="480" y="${y + 26}" ${SANS} font-size="22" font-weight="700" fill="${WHITE}">${v}</text>`;
  });
  out("activity.svg", svg(W, H, b));
}

console.log({ commits: commits.length, langs: langs.map((l) => l.name), yearTotal, best, current, });
