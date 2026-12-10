// Unit tests for the onboarding tour's preview data, empty-board detection, and in-memory sandbox actions.
//   node --test test/tour.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyDoc, normalize } from "../core/schema.mjs";
import { isEmptyBoard, tourSampleDoc, applyTourCall, TOUR_STEPS } from "../web/lib/tour.js";
import { repeatState, agentActive } from "../web/lib/repeat.js";

test("empty-board detection", () => {
  const empty = emptyDoc();
  assert.equal(isEmptyBoard(empty), true);
  assert.equal(isEmptyBoard({ ...empty, sections: [{ id: "s1", title: "A" }] }), false);
});

test("tour steps each define non-empty caption beats", () => {
  assert.ok(TOUR_STEPS.length >= 8);
  for (const s of TOUR_STEPS) {
    assert.ok(s.title && Array.isArray(s.beats) && s.beats.length >= 2, `${s.id} has beats`);
    for (const b of s.beats) assert.ok(b.text?.trim(), `${s.id} beat has text`);
  }
});

test("tour preview data is valid, compact, and preserves base theme preferences", () => {
  const base = emptyDoc();
  base.theme.mode = "dark";
  base.theme.title = "My Board";
  const now = new Date(2026, 10, 12, 14, 30);
  const doc = tourSampleDoc(base, now);
  const norm = normalize(structuredClone(doc));
  assert.equal(norm.theme.mode, "dark");
  assert.equal(norm.theme.title, "My Board");
  assert.ok(doc.sections.length >= 2);
  assert.ok(doc.groups.length >= 2);
  assert.ok(doc.items.filter((i) => agentActive(i, now)).length >= 2, "shows agent cards");
  assert.ok(doc.items.filter((i) => i.repeat && !repeatState(i, now).done).length >= 2, "shows recurring items");
  assert.ok(doc.items.some((i) => i.due && i.status !== "done"), "shows due dates for calendar");
  assert.ok(doc.items.filter((i) => i.status === "done").length >= 5, "shows recently done bars");
});

test("applyTourCall handles in-memory sandbox edits without mutating the input", () => {
  const d0 = tourSampleDoc(emptyDoc(), new Date(2026, 10, 12, 14, 30));
  const d1 = applyTourCall(d0, "PATCH", "/api/items/tour-i1", { seen: true });
  assert.notEqual(d1.items.find((i) => i.id === "tour-i1").agent.lastSeen, d0.items.find((i) => i.id === "tour-i1").agent.lastSeen);
  const d2 = applyTourCall(d1, "POST", "/api/items", { group: "tour-g-main", title: "新示例" });
  assert.ok(d2.items.some((i) => i.title === "新示例"));
  assert.ok(!d0.items.some((i) => i.title === "新示例"));
  const d3 = applyTourCall(d2, "POST", "/api/sections", { title: "学习计划" });
  assert.ok(d3.sections.some((s) => s.title === "学习计划"));
  const d4 = applyTourCall(d3, "PATCH", "/api/theme", { heroStyle: "relay" });
  assert.equal(d4.theme.heroStyle, "relay");
});
