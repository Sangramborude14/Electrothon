import assert from "node:assert/strict";
import { test } from "node:test";
import { getHandOrigin, getThrowProgress, getThrowPose, getTimelinePose, attachTimelineMotion } from "./motion.mjs";

test("launch point follows the cover crop of the artwork", () => {
  const p = getHandOrigin({ left: 0, top: 0, width: 1774, height: 887 });
  assert.equal(p.x, 662);
  assert.equal(p.y, 354);
  const mobile = getHandOrigin({ left: 10, top: 80, width: 390, height: 840 }, 210);
  assert(Math.abs(mobile.x - (10 + 420 * 662 / 1774)) < 0.001);
  assert(Math.abs(mobile.y - (80 + 210 * 354 / 887)) < 0.001);
});

test("only one card flies at a time, in order, and all land by 82% of the track", () => {
  for (const runway of [400, 900, 1600]) {
    let previous = [0, 0, 0, 0];
    for (let n = 0; n <= 1000; n++) {
      const progress = previous.map((_, i) => getThrowProgress(-runway * n / 1000, runway, i));
      assert(progress.filter(t => t > 0 && t < 1).length <= 1);
      progress.forEach((t, i) => {
        assert(t >= previous[i]);
        if (i > 0 && t > 0) assert.equal(progress[i - 1], 1);
      });
      previous = progress;
    }
    assert([0, 1, 2, 3].every(i => getThrowProgress(-runway * 0.82, runway, i) === 1));
    assert.equal(getThrowProgress(0, runway, 0), 0);
  }
});

test("the flight begins at the hand, arcs upward, flips and lands without offset", () => {
  const rect = { left: 700, top: 300, width: 180, height: 280 };
  const origin = { x: 450, y: 300 };
  const start = getThrowPose(origin, rect, 0);
  assert.equal(start.x + rect.left + rect.width / 2, origin.x);
  assert.equal(start.y + rect.top + rect.height / 2, origin.y);
  assert.equal(start.flip, -180);
  assert.equal(start.opacity, 0);
  const halfway = getThrowPose(origin, rect, 0.5);
  assert(halfway.y < start.y / 2);
  assert(halfway.scale > start.scale && halfway.scale < 1);
  assert.equal(halfway.opacity, 1);
  assert.deepEqual(getThrowPose(origin, rect, 1),
    { x: 0, y: 0, scale: 1, rotation: 0, flip: 0, opacity: 1 });
  assert.equal(getTimelinePose({ top: 200, bottom: 500 }, 800).opacity, 1);
});

test("scrolling, jumping, reversing, reduced motion and cleanup", () => {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  const handlers = new Map();
  let callback;
  let scroll = 0;
  const element = (rect) => {
    const values = new Map();
    const attributes = new Map();
    return {
      values, attributes, offsetLeft: rect.left,
      getBoundingClientRect: () => rect,
      setAttribute: (key, value) => attributes.set(key, value),
      removeAttribute: (key) => attributes.delete(key),
      style: {
        setProperty: (key, value) => values.set(key, value),
        removeProperty: (key) => values.delete(key),
      },
    };
  };
  const heading = element({ left: 600, top: 100, bottom: 180, width: 400, height: 80 });
  const stage = element({ left: 0, top: 0, bottom: 800, width: 1600, height: 800 });
  const cards = Array.from({ length: 4 }, (_, i) =>
    element({ left: 620 + 230 * i, top: 250, bottom: 550, width: 210, height: 300 }));
  const root = element({});
  root.firstElementChild = stage;
  root.querySelector = () => heading;
  root.querySelectorAll = () => cards;
  root.getBoundingClientRect = () => ({ top: -scroll, bottom: 2320 - scroll, height: 2320 });
  const media = {
    matches: false,
    addEventListener: (event, fn) => handlers.set(event, fn),
    removeEventListener: (event) => handlers.delete(event),
  };
  globalThis.window = {
    innerHeight: 800,
    matchMedia: () => media,
    getComputedStyle: () => ({ position: "sticky", getPropertyValue: () => "" }),
    requestAnimationFrame: (fn) => { callback = fn; return 1; },
    cancelAnimationFrame: () => { callback = null; },
    addEventListener: (event, fn) => handlers.set(event, fn),
    removeEventListener: (event) => handlers.delete(event),
  };
  globalThis.document = { body: {} };
  const flush = () => { const fn = callback; callback = null; fn(); };
  const opacity = () => cards.map(c => parseFloat(c.values.get("--timeline-opacity")));
  try {
    const dispose = attachTimelineMotion(root);
    flush();
    assert.deepEqual(opacity(), [0, 0, 0, 0]);
    scroll = 1520 * 0.1;
    handlers.get("scroll")(); flush();
    assert.deepEqual(opacity(), [1, 0, 0, 0]);
    assert.equal(cards[0].attributes.get("data-flight"), "true");
    scroll = 1520 * 0.9;
    handlers.get("scroll")(); flush();
    assert.deepEqual(opacity(), [1, 1, 1, 1]);
    assert(cards.every(c => c.attributes.get("data-flight") === "false"));
    scroll = 1520 * 0.28;
    handlers.get("scroll")(); flush();
    assert.deepEqual(opacity(), [1, 1, 0, 0]);
    media.matches = true;
    handlers.get("change")();
    assert(cards.every(c => c.values.size === 0));
    assert.equal(root.attributes.size, 0);
    media.matches = false;
    handlers.get("change")(); flush();
    assert.deepEqual(opacity(), [1, 1, 0, 0]);
    dispose();
    assert.equal(handlers.size, 0);
    assert.equal(stage.values.size, 0);
    assert(cards.every(c => c.values.size === 0 && c.attributes.size === 0));
  } finally {
    globalThis.window = originalWindow;
    globalThis.document = originalDocument;
  }
});
