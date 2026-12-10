// Browser checks for the choreographed onboarding tour on a freshly deployed empty board:
//   node dev/test-tour.mjs               screenshots go to SHOTS (default /tmp/axi-tour-shots)
// Checks: auto-start on an empty board with in-memory preview data (DB untouched), synchronized sub-element callouts,
// live agent double-click seen + slide done effects, live status popover / inline add / date picker, check-in increment,
// calendar-to-card locate echo, domino egg, header-bar spotlight alignment after scrolling back to top, hero switch,
// adding a section, settings drawer scroll, finishing cleanly back to empty board in edit mode, replay, Esc, dark & phone.
import fs from "node:fs";
import path from "node:path";
import { startBoard, sleep } from "./harness.mjs";
import { emptyDoc } from "../core/schema.mjs";

let failed = 0;
const check = (name, ok, detail = "") => { if (!ok) failed++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`); };
const SHOTS = process.env.SHOTS ?? "/tmp/axi-tour-shots";
fs.mkdirSync(SHOTS, { recursive: true });

const board = await startBoard({ data: (d) => Object.assign(d, emptyDoc()) });
const page = await board.tab();
const { ev, click, errors } = page;
const waitFor = async (expr, ms = 6000) => { for (let t = 0; t < ms; t += 100) { if (await ev(expr)) return true; await sleep(100); } return false; };
const shoot = (name) => page.screenshot(path.join(SHOTS, `${name}.png`));
const nextBtn = `document.querySelector('.tour-actions .btn.dark')`;
const beatBtn = (k) => `document.querySelector('.tour-beat[data-beat="${k}"]')`;

const boxCheck = () => ev(`(() => {
  const s = document.querySelector('.tour-spot')?.getBoundingClientRect();
  const c = document.querySelector('.tour-card')?.getBoundingClientRect();
  if (!s || !c) return { ok: false, reason: 'missing spot or card' };
  const inView = c.left >= 0 && c.top >= 0 && c.right <= innerWidth + 1 && c.bottom <= innerHeight + 1;
  return { ok: s.width > 20 && s.height > 20 && inView, spot: [Math.round(s.width), Math.round(s.height)], card: [Math.round(c.left), Math.round(c.top), Math.round(c.right), Math.round(c.bottom)] };
})()`);

// 1. Welcome
check("empty board: tour opens automatically", await waitFor(`!!document.querySelector('.tour-card')`, 3000));
check("empty board: shows sample items without preview badge clutter", await ev(`!document.querySelector('.tour-badge') && document.querySelectorAll('[data-agent-card]').length === 2`));
await sleep(500);
await shoot("01-welcome");

// 2. Overview
await click(nextBtn);
await sleep(550);
check("step 2 (顶部概览): fits viewport", (await boxCheck()).ok);

// 3. Agent choreography: stale sub-highlight → double-click seen reorder → slide done shatter
await click(nextBtn);
await sleep(600);
check("step 3 beat 1: sub-highlights stale badge", await waitFor(`!!document.querySelector('.tour-sub') && !!document.querySelector('[data-agent-card="tour-i1"] .stale')`, 2000));
await shoot("03a-agent-stale");

await click(beatBtn(1));
check("step 3 beat 2: double-click demo clears stale badge and moves tour-i1 to back",
  await waitFor(`!document.querySelector('[data-agent-card="tour-i1"] .stale') && document.querySelector('[data-agent-card]')?.dataset.agentCard === "tour-i2"`, 4000));
await sleep(450);
await shoot("03b-agent-seen");

await click(beatBtn(2));
check("step 3 beat 3: slide demo completes tour-i2 and leaves 1 agent card",
  await waitFor(`document.querySelectorAll('[data-agent-card]').length === 1`, 5000));

// 4. Items: verify card does not flip sides mid-scroll between step 3 and step 4, then check status popover / add / picker
await click(nextBtn);
await ev(`window.__sides = []; window.__sideTimer = setInterval(() => {
  const c = document.querySelector('.tour-card');
  if (c) window.__sides.push([...c.classList].find((x) => x.startsWith('side-')) ?? '');
}, 25); true`);
await sleep(750);
const step34Sides = await ev(`clearInterval(window.__sideTimer); [...new Set(window.__sides)]`);
check("step 3 → 4: guide card glides directly to its resting side without flipping mid-scroll", step34Sides.length === 1 && step34Sides[0] === "side-left", JSON.stringify(step34Sides));
check("step 4 beat 1: opens live status menu popover above mask", await waitFor(`!!document.querySelector('.pop .opt')`, 3000));
await sleep(300);
await shoot("04a-status-menu");

await click(beatBtn(1));
check("step 4 beat 2: types and adds a new item into the preview card",
  await waitFor(`[...document.querySelectorAll('.items .item .t')].some((n) => n.textContent.includes("补充接口边界用例"))`, 4500));

await click(beatBtn(2));
check("step 4 beat 3: opens live date picker popover", await waitFor(`!!document.querySelector('.pop .pk')`, 3000));
await sleep(250);
await shoot("04c-date-picker");

// 5. Repeat check-in
await click(nextBtn);
await sleep(450);
const beforeSum = await ev(`document.querySelector('#b-repeat .cal-head .sum')?.textContent ?? ""`);
await click(beatBtn(1));
check("step 5 beat 2: live check-in increments weekly count",
  await waitFor(`(document.querySelector('#b-repeat .cal-head .sum')?.textContent ?? "") !== ${JSON.stringify(beforeSum)}`, 3500));

// 6. Calendar ↔ card locate echo
await click(nextBtn);
await sleep(550);
check("step 6 beat 1: sub-highlights matching calendar chip", await waitFor(`!!document.querySelector('.tour-sub')`, 2000));
await shoot("06a-calendar-chip");
await click(beatBtn(1));
check("step 6 beat 2: echoes back to the item row with locate highlight",
  await waitFor(`!!document.querySelector('.item[data-id="tour-i3"].located, .item[data-id="tour-i3"].located2')`, 3000));
await sleep(450);
await shoot("06b-calendar-locate");

// 7. Recently done + domino egg
await click(nextBtn);
await sleep(550);
await click(beatBtn(1));
check("step 7 beat 2: triggers domino animation on the done chart",
  await waitFor(`!!document.querySelector('#b-done .dn-bars.playing')`, 3000));

// 8. Edit mode: verify header bar expand tracking after scrolling back to top from bottom of page!
await click(nextBtn);
await sleep(950);
const hdrAlign = await ev(`(() => {
  const b = document.querySelector('header .tbtn.edit-btn')?.getBoundingClientRect();
  const s = document.querySelector('.tour-spot')?.getBoundingClientRect();
  if (!b || !s) return { ok: false };
  const dx = Math.abs((s.left + 6) - b.left), dy = Math.abs((s.top + 6) - b.top);
  const dw = Math.abs((s.width - 12) - b.width), dh = Math.abs((s.height - 12) - b.height);
  return { ok: dx <= 2 && dy <= 2 && dw <= 2 && dh <= 2, dx, dy, dw, dh, scrollY };
})()`);
check("step 8 beat 1: spotlight stays aligned to edit-btn after header expands at top", hdrAlign.ok, JSON.stringify(hdrAlign));
await shoot("08a-edit-header");

await click(beatBtn(1));
await sleep(1100);
check("step 8 beat 2: hero slider switches hero style",
  await waitFor(`document.querySelector('.hero-picker .hp-item.center')?.textContent !== "损失地形"`, 3000));
await shoot("08b-edit-hero");

await click(beatBtn(2));
check("step 8 beat 3: live add-section creates a new preview section",
  await waitFor(`[...document.querySelectorAll('main h2')].some((h) => h.textContent === "学习计划")`, 4500));

// 9. Settings drawer
await click(nextBtn);
await sleep(750);
check("step 9 beat 1: opens settings drawer", await ev(`!!document.querySelector('.drawer.on')`));
await shoot("09a-settings");
await click(beatBtn(1));
check("step 9 beat 2: scrolls settings drawer to bottom and highlights replay button",
  await waitFor(`(document.querySelector('.drawer')?.scrollTop ?? 0) > 100 && !!document.querySelector('.tour-sub')`, 3000));
await sleep(450);
await shoot("09b-settings-bottom");

// Finish on last step → restores clean empty board and opens edit mode; DB completely untouched
await click(nextBtn);
check("finishing closes the tour", await waitFor(`!document.querySelector('.tour-card')`, 2000));
check("restores clean empty board and opens edit mode",
  await waitFor(`document.querySelectorAll('[data-agent-card]').length === 0 && document.documentElement.dataset.editing === "1" && !!document.querySelector('.addblock')`, 2000));
const dbAfter = await board.api("GET", "/api/todo");
check("database is completely untouched (rev 0, 0 items, 0 sections)", dbAfter.rev === 0 && dbAfter.items.length === 0 && dbAfter.sections.length === 0);

// Reload stays dismissed
await page.reload();
await sleep(400);
check("reload: tour stays dismissed", !(await ev(`!!document.querySelector('.tour-card')`)));

// Replay from settings in dark mode + Esc closes
await page.media([{ name: "prefers-color-scheme", value: "dark" }]);
await sleep(200);
await click(`[...document.querySelectorAll('header .tbtn')].find((b) => b.textContent === "设置")`);
await sleep(500);
await click(`[...document.querySelectorAll('.drawer button')].find((b) => b.textContent.includes("重新查看新手引导"))`);
check("replay from settings opens tour again", await waitFor(`!!document.querySelector('.tour-card')`, 2000));
await click(nextBtn); await sleep(200); await click(nextBtn); // step 3 (agent) in dark mode
await sleep(600);
await shoot("10-dark-agent");
await page.esc();
check("Esc closes the tour cleanly", await waitFor(`!document.querySelector('.tour-card')`, 1500));

// Phone layout
await page.device({ width: 390, height: 844, scale: 3, phone: true });
await page.media([{ name: "prefers-color-scheme", value: "light" }]);
await ev(`localStorage.clear(), true`);
await page.reload();
check("phone: tour opens on fresh visit", await waitFor(`!!document.querySelector('.tour-card')`, 3000));
await sleep(600);
const p1 = await boxCheck();
check("phone step 1: fits viewport with no horizontal overflow", p1.ok && (await ev(`document.documentElement.scrollWidth <= innerWidth`)), JSON.stringify(p1));
await click(nextBtn); await sleep(250); await click(nextBtn); await sleep(650);
await shoot("11-phone-agent");
await click(`document.querySelector('.tour-skip:last-child')`);
await waitFor(`!document.querySelector('.tour-card')`, 1500);

check("no errors at any point", errors.length === 0, errors.slice(0, 4).join(" | "));
await page.close();
board.close();
console.log(failed ? `\n${failed} failed` : `\nall passed (screenshots in ${SHOTS})`);
process.exit(failed ? 1 : 0);
