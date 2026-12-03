// Sketch pad: draw a new screen, or draw over a screenshot of an existing one, and send the drawing to the agent.
// gallery.js opens it through window.__framenvDraw and does the sending.
(() => {
  "use strict";

  const ICONS = {
    pen: '<path d="M3 13l1-3.5L11 2.5l2.5 2.5-7 7L3 13Z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>',
    rect: '<rect x="2.5" y="3.5" width="11" height="9" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/>',
    ellipse: '<ellipse cx="8" cy="8" rx="5.5" ry="4.5" fill="none" stroke="currentColor" stroke-width="1.4"/>',
    arrow: '<path d="M3 13 13 3m0 0H7.5M13 3v5.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
    text: '<path d="M3.5 4V3h9v1M8 3v10m-2 0h4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
    eraser: '<path d="m6 13.5-3.2-3.2a1 1 0 0 1 0-1.4l6-6a1 1 0 0 1 1.4 0l3.2 3.2a1 1 0 0 1 0 1.4L8 13.5H6Zm0 0h7.5M5 7.5 9 11.5" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"/>',
    undo: '<path d="M5.5 4 2.5 7l3 3M3 7h6.5a4 4 0 0 1 0 8H7" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
    redo: '<path d="M10.5 4l3 3-3 3M13 7H6.5a4 4 0 0 0 0 8H9" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
    clear: '<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 8.6a1 1 0 0 0 1 .9h3.6a1 1 0 0 0 1-.9l.7-8.6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
    close: '<path d="m4 4 8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  };
  const TOOLS = [
    { id: "pen", label: "Pen", key: "p" },
    { id: "rect", label: "Rectangle", key: "r" },
    { id: "ellipse", label: "Ellipse", key: "o" },
    { id: "arrow", label: "Arrow", key: "a" },
    { id: "text", label: "Text", key: "t" },
    { id: "eraser", label: "Eraser", key: "e" },
  ];
  const COLORS = [
    { id: "#18181b", label: "Black" },
    { id: "#e11d48", label: "Red" },
    { id: "#2563eb", label: "Blue" },
    { id: "#16a34a", label: "Green" },
    { id: "#9ca3af", label: "Gray" },
  ];
  const SIZES = [
    { id: 2, label: "Thin" },
    { id: 4, label: "Medium" },
    { id: 8, label: "Thick" },
  ];
  /** Longest side of the drawing in pixels; keeps the image sharp but its token cost low. */
  const MAX_SIDE = 2000;

  const svg = (name, size = 16) => `<svg viewBox="0 0 16 16" width="${size}" height="${size}" aria-hidden="true">${ICONS[name]}</svg>`;
  const h = (tag, cls, attrs) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  };

  let dlg = null;
  let ui = null; // element references
  let opts = null; // what open() was called with
  let device = null; // { id, name, w, h }
  let k = 1; // canvas pixels per device CSS pixel
  let shapes = [];
  let redo = [];
  let draft = null; // shape being drawn
  let tool = "pen";
  let color = COLORS[0].id;
  let size = SIZES[1].id;
  let bgImage = null; // HTMLImageElement of the screenshot in "over" mode
  let sending = false;

  // ---------- drawing ----------
  function lineWidth(s) {
    // Sizes are in screen pixels at the current display scale, so a thin line looks thin at any zoom.
    return s * (ui.canvas.width / Math.max(1, ui.canvas.getBoundingClientRect().width));
  }

  function paintShape(ctx, s) {
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = s.color;
    ctx.lineWidth = s.width;
    ctx.lineCap = ctx.lineJoin = "round";
    if (s.tool === "eraser") ctx.globalCompositeOperation = "destination-out";
    switch (s.tool) {
      case "pen":
      case "eraser": {
        const p = s.points;
        ctx.beginPath();
        ctx.moveTo(p[0], p[1]);
        if (p.length === 2) ctx.lineTo(p[0] + 0.01, p[1]);
        for (let i = 2; i < p.length; i += 2) {
          // Smooth through midpoints.
          const mx = (p[i - 2] + p[i]) / 2;
          const my = (p[i - 1] + p[i + 1]) / 2;
          ctx.quadraticCurveTo(p[i - 2], p[i - 1], mx, my);
        }
        if (p.length > 2) ctx.lineTo(p[p.length - 2], p[p.length - 1]);
        ctx.stroke();
        break;
      }
      case "rect": {
        const [x0, y0, x1, y1] = s.points;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0), s.width) : ctx.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
        ctx.stroke();
        break;
      }
      case "ellipse": {
        const [x0, y0, x1, y1] = s.points;
        ctx.beginPath();
        ctx.ellipse((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, 0, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case "arrow": {
        const [x0, y0, x1, y1] = s.points;
        const a = Math.atan2(y1 - y0, x1 - x0);
        const head = Math.max(10, s.width * 4);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.moveTo(x1 - head * Math.cos(a - 0.45), y1 - head * Math.sin(a - 0.45));
        ctx.lineTo(x1, y1);
        ctx.lineTo(x1 - head * Math.cos(a + 0.45), y1 - head * Math.sin(a + 0.45));
        ctx.stroke();
        break;
      }
      case "text": {
        ctx.font = `500 ${s.font}px "Inter Variable", system-ui, sans-serif`;
        ctx.textBaseline = "top";
        s.text.split("\n").forEach((line, i) => ctx.fillText(line, s.points[0], s.points[1] + i * s.font * 1.25));
        break;
      }
    }
    ctx.restore();
  }

  function repaint() {
    const c = ui.canvas;
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, c.width, c.height);
    for (const s of shapes) paintShape(ctx, s);
    if (draft) paintShape(ctx, draft);
    ui.undo.disabled = !shapes.length;
    ui.redo.disabled = !redo.length;
    ui.clear.disabled = !shapes.length;
    updateSend();
  }

  function point(e) {
    const r = ui.canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * ui.canvas.width, ((e.clientY - r.top) / r.height) * ui.canvas.height];
  }

  function commit(s) {
    shapes.push(s);
    redo = [];
    repaint();
  }

  function onPointerDown(e) {
    if (e.button !== 0 || sending) return;
    if (ui.textInput) return finishText();
    e.preventDefault();
    const [x, y] = point(e);
    if (tool === "text") return startText(e, x, y);
    ui.canvas.setPointerCapture(e.pointerId);
    const width = lineWidth(tool === "eraser" ? size * 4 : size);
    draft = { tool, color, width, points: tool === "pen" || tool === "eraser" ? [x, y] : [x, y, x, y] };
    repaint();
  }

  function onPointerMove(e) {
    if (!draft) return;
    const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of events.length ? events : [e]) {
      const [x, y] = point(ev);
      if (draft.tool === "pen" || draft.tool === "eraser") draft.points.push(x, y);
      else {
        draft.points[2] = x;
        draft.points[3] = y;
        if (ev.shiftKey && (draft.tool === "rect" || draft.tool === "ellipse")) {
          // Shift keeps squares and circles.
          const d = Math.max(Math.abs(x - draft.points[0]), Math.abs(y - draft.points[1]));
          draft.points[2] = draft.points[0] + Math.sign(x - draft.points[0] || 1) * d;
          draft.points[3] = draft.points[1] + Math.sign(y - draft.points[1] || 1) * d;
        }
      }
    }
    repaint();
  }

  function onPointerUp() {
    if (!draft) return;
    const s = draft;
    draft = null;
    const [x0, y0, x1, y1] = s.points;
    // A click with a shape tool makes nothing.
    if (s.tool !== "pen" && s.tool !== "eraser" && Math.hypot(x1 - x0, y1 - y0) < 3) return repaint();
    commit(s);
  }

  // ---------- text ----------
  function startText(e, x, y) {
    const r = ui.canvas.getBoundingClientRect();
    const scale = r.width / ui.canvas.width;
    const font = lineWidth(size * 3 + 10);
    const input = h("textarea", "sketch-text", { rows: "1", "aria-label": "Text", spellcheck: "false" });
    const wrapR = ui.paper.getBoundingClientRect();
    input.style.left = e.clientX - wrapR.left + "px";
    input.style.top = e.clientY - wrapR.top + "px";
    input.style.color = color;
    input.style.fontSize = font * scale + "px";
    ui.paper.appendChild(input);
    ui.textInput = { input, x, y, font, color };
    const grow = () => {
      input.style.height = "auto";
      input.style.height = input.scrollHeight + "px";
      input.style.width = "auto";
      input.style.width = Math.max(40, input.scrollWidth + 4) + "px";
    };
    input.addEventListener("input", grow);
    input.addEventListener("keydown", (ev) => {
      ev.stopPropagation();
      if (ev.key === "Escape") {
        ev.preventDefault();
        cancelText();
      } else if (ev.key === "Enter" && !ev.shiftKey) {
        ev.preventDefault();
        finishText();
      }
    });
    input.addEventListener("blur", () => setTimeout(finishText, 0));
    grow();
    setTimeout(() => input.focus(), 0);
  }

  function finishText() {
    const t = ui.textInput;
    if (!t) return;
    ui.textInput = null;
    t.input.remove();
    const text = t.input.value.replace(/\s+$/, "");
    if (text) commit({ tool: "text", color: t.color, font: t.font, text, points: [t.x, t.y] });
  }

  function cancelText() {
    if (!ui.textInput) return;
    ui.textInput.input.remove();
    ui.textInput = null;
  }

  // ---------- canvas size ----------
  function setDevice(d, keepShapes) {
    const old = device ? { w: ui.canvas.width, h: ui.canvas.height } : null;
    device = d;
    k = Math.min(2, MAX_SIDE / Math.max(d.w, d.h));
    const w = Math.round(d.w * k);
    const hh = Math.round(d.h * k);
    if (keepShapes && old && (old.w !== w || old.h !== hh)) {
      // Stretch what was drawn so it keeps its place on the new size.
      const sx = w / old.w;
      const sy = hh / old.h;
      const sm = Math.min(sx, sy);
      for (const s of [...shapes, ...redo]) {
        s.points = s.points.map((v, i) => v * (i % 2 ? sy : sx));
        s.width *= sm;
        if (s.font) s.font *= sm;
      }
    }
    ui.canvas.width = w;
    ui.canvas.height = hh;
    ui.paper.style.aspectRatio = `${d.w} / ${d.h}`;
    ui.size.textContent = `${d.w}×${d.h}`;
    fit();
    repaint();
  }

  /** Fits the paper inside the stage, keeping the device's aspect ratio. */
  function fit() {
    if (!device) return;
    const r = ui.stage.getBoundingClientRect();
    const pad = 24;
    const s = Math.min((r.width - pad * 2) / device.w, (r.height - pad * 2) / device.h, 1.5);
    ui.paper.style.width = Math.max(80, device.w * s) + "px";
    ui.paper.style.height = Math.max(80, device.h * s) + "px";
  }

  // ---------- output ----------
  async function toPng() {
    const out = document.createElement("canvas");
    out.width = ui.canvas.width;
    out.height = ui.canvas.height;
    const ctx = out.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, out.width, out.height);
    if (bgImage) ctx.drawImage(bgImage, 0, 0, out.width, out.height);
    ctx.drawImage(ui.canvas, 0, 0);
    return out.toDataURL("image/png");
  }

  const ROUTE_PART = /^[a-z0-9][\w-]{0,62}$/;
  function normalizeRoute(v) {
    const parts = v.trim().toLowerCase().replace(/\\/g, "/").split("/").filter(Boolean);
    if (!parts.length || parts.length > 4 || !parts.every((p) => ROUTE_PART.test(p)) || parts[0] === "components" || parts[0] === "node_modules") return "";
    return parts.join("/") + "/";
  }

  function routeProblem() {
    if (opts.mode !== "new") return "";
    const raw = ui.route.value;
    if (!raw.trim()) return "Name the route for the new screen";
    const r = normalizeRoute(raw);
    if (!r) return "Use letters, numbers, - and _ (and / for nested routes)";
    if (opts.screens.some((s) => s.path === r)) return `/${r} already exists`;
    return "";
  }

  function updateSend() {
    if (!ui) return;
    const problem = routeProblem();
    ui.hint.textContent = problem || (shapes.length ? "" : opts.mode === "new" ? "Draw the layout: boxes, scribbles, labels" : "Draw the changes on top of the screen");
    ui.hint.classList.toggle("err", !!problem && !!ui.route.value.trim());
    ui.send.disabled = sending || !!problem || (!shapes.length && !ui.note.value.trim()) || !!opts.isBusy();
    if (opts.isBusy() && !sending) ui.hint.textContent = "The agent is still working. Wait for it to finish.";
  }

  async function submit() {
    finishText();
    if (ui.send.disabled) return;
    sending = true;
    ui.error.hidden = true;
    updateSend();
    ui.send.textContent = "Sending…";
    try {
      const image = await toPng();
      await opts.submit({ image, route: opts.mode === "new" ? normalizeRoute(ui.route.value) : undefined, device, message: ui.note.value.trim() });
      dlg.close();
    } catch (e) {
      ui.error.textContent = e && e.message ? e.message : String(e);
      ui.error.hidden = false;
    } finally {
      sending = false;
      ui.send.textContent = opts.mode === "new" ? "Create screen" : "Send changes";
      updateSend();
    }
  }

  // ---------- dialog ----------
  function build() {
    dlg = h("dialog", "modal sketch-modal", { "aria-labelledby": "sketchTitle" });
    dlg.innerHTML = `
      <div class="sketch-head">
        <h2 id="sketchTitle"></h2>
        <div class="sketch-tools" role="toolbar" aria-label="Drawing tools">
          <div class="seg" data-group="tool"></div>
          <div class="seg seg-colors" data-group="color"></div>
          <div class="seg" data-group="size"></div>
          <div class="seg">
            <button type="button" class="icon-btn icon-sm" data-act="undo" title="Undo (⌘Z)" aria-label="Undo">${svg("undo", 14)}</button>
            <button type="button" class="icon-btn icon-sm" data-act="redo" title="Redo (⇧⌘Z)" aria-label="Redo">${svg("redo", 14)}</button>
            <button type="button" class="icon-btn icon-sm" data-act="clear" title="Clear drawing" aria-label="Clear drawing">${svg("clear", 14)}</button>
          </div>
        </div>
        <button type="button" class="icon-btn icon-sm" data-act="close" aria-label="Close">${svg("close", 14)}</button>
      </div>
      <div class="sketch-stage">
        <div class="sketch-paper">
          <img class="sketch-bg" alt="" hidden>
          <canvas class="sketch-canvas" aria-label="Drawing area"></canvas>
          <p class="sketch-loading" hidden>Capturing the screen…</p>
        </div>
      </div>
      <div class="sketch-foot">
        <label class="sketch-field sketch-device"><span>Device</span><select></select><span class="muted sketch-size"></span></label>
        <label class="sketch-field sketch-route"><span>Route</span><span class="prefix">/</span><input type="text" placeholder="settings" autocomplete="off" spellcheck="false"></label>
        <textarea class="sketch-note" rows="1" placeholder="Anything to add? (optional)"></textarea>
        <span class="sketch-model"></span>
        <span class="summary sketch-hint"></span>
        <span class="summary err sketch-error" hidden></span>
        <button type="button" class="btn" data-act="close">Cancel</button>
        <button type="button" class="btn primary" data-act="send"></button>
      </div>`;
    document.body.appendChild(dlg);
    const q = (s) => dlg.querySelector(s);
    ui = {
      title: q("#sketchTitle"),
      stage: q(".sketch-stage"),
      paper: q(".sketch-paper"),
      canvas: q(".sketch-canvas"),
      bg: q(".sketch-bg"),
      loading: q(".sketch-loading"),
      deviceRow: q(".sketch-device"),
      device: q(".sketch-device select"),
      size: q(".sketch-size"),
      routeRow: q(".sketch-route"),
      route: q(".sketch-route input"),
      note: q(".sketch-note"),
      model: q(".sketch-model"),
      hint: q(".sketch-hint"),
      error: q(".sketch-error"),
      send: q('[data-act="send"]'),
      undo: q('[data-act="undo"]'),
      redo: q('[data-act="redo"]'),
      clear: q('[data-act="clear"]'),
      textInput: null,
    };

    const group = (name, items, render, get, set) => {
      const box = q(`[data-group="${name}"]`);
      for (const it of items) {
        const b = h("button", "icon-btn icon-sm", { type: "button", "aria-pressed": "false", title: it.title || it.label, "aria-label": it.label });
        b.dataset.value = String(it.id);
        b.innerHTML = render(it);
        b.addEventListener("click", () => {
          set(it.id);
          paintGroups();
        });
        box.appendChild(b);
      }
    };
    group("tool", TOOLS.map((t) => ({ ...t, title: `${t.label} (${t.key.toUpperCase()})` })), (t) => svg(t.id, 15), () => tool, (v) => {
      finishText();
      tool = v;
    });
    group("color", COLORS, (c) => `<span class="swatch" style="background:${c.id}"></span>`, () => color, (v) => (color = v));
    group("size", SIZES, (s) => `<span class="dot" style="width:${s.id + 2}px;height:${s.id + 2}px"></span>`, () => size, (v) => (size = v));

    dlg.addEventListener("click", (e) => {
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (act === "close") dlg.close();
      else if (act === "send") submit();
      else if (act === "undo") undoLast();
      else if (act === "redo") redoLast();
      else if (act === "clear" && shapes.length) {
        redo = shapes.reverse();
        shapes = [];
        repaint();
      }
    });
    ui.canvas.addEventListener("pointerdown", onPointerDown);
    ui.canvas.addEventListener("pointermove", onPointerMove);
    ui.canvas.addEventListener("pointerup", onPointerUp);
    ui.canvas.addEventListener("pointercancel", onPointerUp);
    ui.device.addEventListener("change", () => {
      const d = opts.devices.find((x) => x.id === ui.device.value);
      if (d) setDevice(d, true);
    });
    ui.route.addEventListener("input", updateSend);
    ui.note.addEventListener("input", () => {
      fitNote();
      updateSend();
    });
    ui.note.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
    });
    ui.route.addEventListener("keydown", (e) => {
      if (e.key === "Enter") e.preventDefault();
    });
    // Keep the gallery's shortcuts (pan, zoom, picker) out of the dialog.
    dlg.addEventListener("keydown", (e) => {
      // Escape closes the model menu first, not the whole pad.
      if (e.key === "Escape" && opts.closeMenu && opts.closeMenu()) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      // The model menu has its own keys (search, arrows, numbers).
      if (e.target.closest(".model-menu")) return;
      e.stopPropagation();
      const typing = e.target.closest("input, textarea, select");
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z" && !typing) {
        e.preventDefault();
        e.shiftKey ? redoLast() : undoLast();
      } else if (!mod && !e.altKey && !typing) {
        const t = TOOLS.find((x) => x.key === e.key.toLowerCase());
        if (t) {
          tool = t.id;
          paintGroups();
        }
      }
    });
    dlg.addEventListener("cancel", (e) => {
      if (ui.textInput) {
        e.preventDefault();
        cancelText();
      } else if (sending) e.preventDefault();
    });
    dlg.addEventListener("close", () => {
      cancelText();
      opts && opts.onClose && opts.onClose();
    });
    window.addEventListener("resize", () => dlg.open && fit());
  }

  /** Grows the note with its text; it only scrolls past the maximum height. */
  function fitNote() {
    const max = 96;
    ui.note.style.height = "auto";
    ui.note.style.height = Math.min(ui.note.scrollHeight + 2, max) + "px";
    ui.note.style.overflowY = ui.note.scrollHeight + 2 > max ? "auto" : "hidden";
  }

  function paintGroups() {
    const cur = { tool, color, size };
    for (const box of dlg.querySelectorAll("[data-group]"))
      for (const b of box.children) b.setAttribute("aria-pressed", String(b.dataset.value === String(cur[box.dataset.group])));
    ui.canvas.dataset.tool = tool;
  }

  function undoLast() {
    if (ui.textInput) return cancelText();
    if (!shapes.length) return;
    redo.push(shapes.pop());
    repaint();
  }

  function redoLast() {
    if (!redo.length) return;
    shapes.push(redo.pop());
    repaint();
  }

  /**
   * opts: {
   *   mode: "new" | "over",
   *   devices: [{ id, name, w, h }], device: { id, name, w, h },
   *   screens: [{ path, title }], screen?: { path, title }, frame?: HTMLIFrameElement (mode "over"),
   *   isBusy(): boolean, submit({ image, route, device, message }): Promise, onClose?(),
 *   mountModel?(slot, dialog): moves the chat bar's model picker into the pad; onClose puts it back,
 *   closeMenu?(): closes that picker's menu if it is open and returns true
   * }
   */
  function open(o) {
    if (!dlg) build();
    if (dlg.open) dlg.close();
    opts = o;
    shapes = [];
    redo = [];
    draft = null;
    device = null;
    bgImage = null;
    sending = false;
    tool = "pen";
    color = o.mode === "over" ? "#e11d48" : COLORS[0].id;
    ui.error.hidden = true;
    ui.note.value = "";
    ui.note.style.height = "";
    ui.note.style.overflowY = "hidden";
    ui.bg.hidden = true;
    ui.bg.removeAttribute("src");
    ui.loading.hidden = true;
    ui.title.textContent = o.mode === "new" ? "Draw a new screen" : `Draw over ${o.screen.title}`;
    ui.send.textContent = o.mode === "new" ? "Create screen" : "Send changes";
    ui.routeRow.hidden = o.mode !== "new";
    ui.deviceRow.hidden = false;
    ui.device.textContent = "";
    for (const d of o.mode === "new" ? o.devices : [o.device]) ui.device.appendChild(Object.assign(h("option"), { value: d.id, textContent: d.name }));
    ui.device.value = o.device.id;
    ui.device.disabled = o.mode !== "new";
    if (o.mode === "new") ui.route.value = suggestRoute(o.screens);
    paintGroups();
    if (o.mountModel) o.mountModel(ui.model, dlg);
    dlg.showModal();
    setDevice(o.device, false);
    if (o.mode === "new") {
      ui.route.focus();
      ui.route.select();
    } else captureBackground(o);
  }

  function suggestRoute(screens) {
    const taken = new Set(screens.map((s) => s.path));
    for (let i = 1; ; i++) {
      const r = i === 1 ? "sketch" : `sketch-${i}`;
      if (!taken.has(r + "/")) return r;
    }
  }

  async function captureBackground(o) {
    ui.loading.hidden = false;
    try {
      const png = await window.__framenvExport.snapshot(o.frame, o.device.w, o.device.h);
      if (opts !== o) return;
      const url = URL.createObjectURL(new Blob([png], { type: "image/png" }));
      const img = new Image();
      await new Promise((res, rej) => {
        img.onload = res;
        img.onerror = () => rej(new Error("Could not read the screenshot"));
        img.src = url;
      });
      if (opts !== o) return;
      bgImage = img;
      ui.bg.src = url;
      ui.bg.hidden = false;
    } catch (e) {
      if (opts !== o) return;
      ui.error.textContent = `Could not capture the screen (${e && e.message ? e.message : e}). You can still draw and describe the change.`;
      ui.error.hidden = false;
    } finally {
      if (opts === o) ui.loading.hidden = true;
    }
  }

  window.__framenvDraw = { open, refresh: () => dlg && dlg.open && updateSend() };
})();
