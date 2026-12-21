const clamp = (value) => Math.min(1, Math.max(0, value));
const smoothstep = (value) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

// Exact 1774 × 887 image coordinates: the extended fingertips (662, 354).
// Both backgrounds use left center / cover.
export function getHandOrigin(stage, sceneHeight = 0) {
  const height = sceneHeight || stage.height;
  const width = Math.max(stage.width, height * 2);
  const renderedHeight = width / 2;
  return {
    x: stage.left + width * (662 / 1774),
    y: stage.top + (height - renderedHeight) / 2 + renderedHeight * (354 / 887),
  };
}

// Nonoverlapping throws and a reading interval after the last landing.
export function getThrowProgress(trackTop, runway, index) {
  return clamp((-trackTop / Math.max(1, runway) - index * 0.205) / 0.195);
}

export function getThrowPose(origin, rect, progress, index = 0) {
  const t = clamp(progress);
  if (t === 1) return { x: 0, y: 0, scale: 1, rotation: 0, flip: 0, opacity: 1 };
  const travel = smoothstep(t);
  const dx = origin.x - (rect.left + rect.width / 2);
  const dy = origin.y - (rect.top + rect.height / 2);
  const arc = Math.min(155, Math.max(55, Math.hypot(dx, dy) * 0.25));
  const lift = 4 * t * (1 - t);
  const spin = index % 2 ? -1 : 1;
  return {
    x: dx * (1 - travel),
    y: dy * (1 - travel) - arc * lift,
    scale: 0.20 + 0.80 * travel,
    rotation: -48 * (1 - travel) + spin * 24 * lift,
    flip: -180 * (1 - travel),
    opacity: smoothstep(t / 0.12),
  };
}

export function getTimelinePose(rect, viewportHeight) {
  const height = Math.max(1, viewportHeight);
  const enter = smoothstep((height - rect.top) / (height * 0.30));
  const leave = smoothstep(rect.bottom / (height * 0.25));
  return { opacity: 0.45 + 0.55 * Math.min(enter, leave), y: 55 * (1 - enter) - 36 * (1 - leave) };
}

const properties = ["--timeline-x", "--timeline-y", "--timeline-scale",
  "--timeline-opacity", "--timeline-rotation", "--timeline-flip", "--timeline-z"];
const sceneProperties = ["--timeline-hand-x", "--timeline-hand-y", "--timeline-flick"];

export function attachTimelineMotion(root) {
  const stage = root?.firstElementChild;
  if (!stage) return undefined;
  const heading = root.querySelector("[data-timeline-motion]");
  const cards = Array.from(root.querySelectorAll("[data-timeline-card]"));
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  let first = true;
  const set = (el, prop, value, suffix = "") =>
    el.style.setProperty(prop, value.toFixed(4) + suffix);

  function reset() {
    root.removeAttribute("data-timeline-ready");
    for (const el of [heading, ...cards].filter(Boolean)) {
      properties.forEach((key) => el.style.removeProperty(key));
      el.removeAttribute("data-flight");
    }
    sceneProperties.forEach((key) => stage.style.removeProperty(key));
    first = true;
  }

  function update() {
    frame = 0;
    if (media.matches) return;
    root.setAttribute("data-timeline-ready", "");
    const viewport = window.innerHeight;
    const bounds = root.getBoundingClientRect();
    if (!first && (bounds.bottom < -viewport || bounds.top > viewport * 2)) return;
    first = false;

    const stageRect = stage.getBoundingClientRect();
    const computed = window.getComputedStyle(stage);
    const runway = bounds.height - stageRect.height;
    const sticky = computed.position === "sticky" && runway > 1;
    const held = sticky && Math.abs(stageRect.top) <= 1 && bounds.top <= 0;
    const sceneHeight = parseFloat(computed.getPropertyValue("--timeline-scene-height")) || 0;
    const origin = getHandOrigin(stageRect, sceneHeight);
    const titlePose = heading ? getTimelinePose(heading.getBoundingClientRect(), viewport) : null;
    const positions = cards.map((el, index) => {
      const rect = el.getBoundingClientRect();
      // For compact viewports without a sticky scene, scroll each row into
      // view in order, and send each second card a little later.
      const column = index > 0 && el.offsetLeft > cards[index - 1].offsetLeft ? 1 : 0;
      const progress = sticky
        ? getThrowProgress(bounds.top, runway, index)
        : clamp((viewport * (1.03 - column * 0.12) - rect.top) / (viewport * 0.28));
      const launch = sticky ? origin : { x: origin.x, y: Math.max(-60, origin.y) };
      const pose = getThrowPose(launch, rect, progress, index);
      // A landed card stays still and readable until the whole stage leaves.
      return { progress, pose };
    });

    if (titlePose) {
      set(heading, "--timeline-y", held ? 0 : titlePose.y, "px");
      set(heading, "--timeline-opacity", held ? 1 : titlePose.opacity);
    }
    set(stage, "--timeline-hand-x", origin.x - stageRect.left, "px");
    set(stage, "--timeline-hand-y", origin.y - stageRect.top, "px");
    // A short glint at the fingertips emphasizes release.
    const flick = Math.max(0, ...positions.map(({ progress }) =>
      progress > 0 && progress < 0.28 ? Math.sin(progress / 0.28 * Math.PI) : 0));
    set(stage, "--timeline-flick", flick);

    cards.forEach((el, index) => {
      const { pose, progress } = positions[index];
      set(el, "--timeline-x", pose.x, "px");
      set(el, "--timeline-y", pose.y, "px");
      set(el, "--timeline-scale", pose.scale);
      set(el, "--timeline-opacity", pose.opacity);
      set(el, "--timeline-rotation", pose.rotation, "deg");
      set(el, "--timeline-flip", pose.flip, "deg");
      set(el, "--timeline-z", progress > 0 && progress < 1 ? 5 : 1);
      el.setAttribute("data-flight", progress < 1 ? "true" : "false");
    });
  }

  function schedule() {
    if (!media.matches && !frame) frame = window.requestAnimationFrame(update);
  }

  function onPreferenceChange() {
    if (media.matches) {
      if (frame) window.cancelAnimationFrame(frame);
      frame = 0;
      reset();
    } else {
      schedule();
    }
  }

  window.addEventListener("scroll", schedule, { passive: true, capture: true });
  window.addEventListener("resize", schedule, { passive: true });
  window.addEventListener("pageshow", schedule);
  if (media.addEventListener) media.addEventListener("change", onPreferenceChange);
  else media.addListener?.(onPreferenceChange);

  const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null;
  observer?.observe(root);
  observer?.observe(stage);
  observer?.observe(document.body);
  const intersection = typeof IntersectionObserver !== "undefined"
    ? new IntersectionObserver(schedule, { threshold: [0, 0.25, 0.5, 0.75, 1] }) : null;
  cards.forEach((el) => intersection?.observe(el));
  schedule();

  return () => {
    if (frame) window.cancelAnimationFrame(frame);
    window.removeEventListener("scroll", schedule, true);
    window.removeEventListener("resize", schedule);
    window.removeEventListener("pageshow", schedule);
    if (media.removeEventListener) media.removeEventListener("change", onPreferenceChange);
    else media.removeListener?.(onPreferenceChange);
    observer?.disconnect();
    intersection?.disconnect();
    reset();
  };
}
