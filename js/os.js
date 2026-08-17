import {
  CalcError, evaluate, formatValue, evalY, toFrac,
  stats1, linReg, polyReg, normalCdf, invNorm,
} from "./engine.js";
import { KEYS } from "./keys.js";

const Y_COLORS = ["#2a9d8f", "#c45c26", "#6c5ce7", "#2d6a4f", "#e9c46a", "#3d5a80", "#7b2d26", "#00b4d8", "#9b5de5", "#6d6875"];
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const WIN_FIELDS = [
  { key: "Xmin", label: "x left" },
  { key: "Xmax", label: "x right" },
  { key: "Xscl", label: "x ticks" },
  { key: "Ymin", label: "y bottom" },
  { key: "Ymax", label: "y top" },
  { key: "Yscl", label: "y ticks" },
  { key: "Xres", label: "detail" },
];
const MODE_ROWS = [
  { key: "numeric", values: ["NORMAL", "SCI", "ENG"], labels: ["Standard", "Sci", "Eng"] },
  { key: "float", values: ["FLOAT", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9"], labels: ["Auto", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9"] },
  { key: "angle", values: ["RADIAN", "DEGREE"], labels: ["Radians", "Degrees"] },
  { key: "graph", values: ["FUNC", "PAR", "POL", "SEQ"], labels: ["Function", "Param", "Polar", "Seq"] },
  { key: "connect", values: ["CONNECTED", "DOT"], labels: ["Line", "Dots"] },
  { key: "complex", values: ["REAL", "a+bi"], labels: ["Real", "Complex"] },
  { key: "split", values: ["FULL", "HORIZ", "G-T"], labels: ["Full", "Split", "G+T"] },
];
const VIEW_ITEMS = ["Standard", "In", "Out", "Fit", "Decimal", "Trig"];
const ERR_TITLES = {
  SYNTAX: "Syntax", DOMAIN: "Domain", STAT: "Data", "NONREAL ANS": "Nonreal",
  "DIVIDE BY 0": "Divide by 0", OVERFLOW: "Overflow", "DATA TYPE": "Type",
  UNDEFINED: "Undefined", SINGULAR: "Singular", "NO SIGN CHNG": "No sign change",
};
function plotName(i) { return `f${i + 1}`; }

function letters() {
  const v = { X: 0, Y: 0, T: 0, θ: 0, n: 0, Ans: 0 };
  for (const ch of LETTERS) v[ch] = 0;
  return v;
}

function freshState() {
  return {
    on: true,
    brightness: 4,
    second: false,
    alpha: false,
    insert: false,
    screen: "home",
    mode: {
      numeric: "NORMAL", float: "FLOAT", angle: "RADIAN", graph: "FUNC",
      connect: "CONNECTED", complex: "REAL", split: "FULL", mp: true,
    },
    format: { grid: false, axes: true, label: false, coord: true, expr: true },
    win: { Xmin: -10, Xmax: 10, Xscl: 1, Ymin: -10, Ymax: 10, Yscl: 1, Xres: 1 },
    table: { start: 0, delta: 1 },
    y: Array(10).fill(""),
    yOn: Array(10).fill(true),
    plots: [false, false, false],
    vars: letters(),
    lists: { L1: [], L2: [], L3: [], L4: [], L5: [], L6: [] },
    home: { history: [{ boot: true }], entry: "", cursor: 0, recall: -1, entries: [] },
    menu: null,
    error: null,
    trace: { on: false, i: 0, x: 0, yi: 0 },
    yEdit: { row: 0, text: "" },
    winEdit: { row: 0 },
    tbl: { row: 0, col: 0 },
    listEdit: { col: 0, row: 0 },
    catalog: { i: 0, filter: "" },
    prompt: null,
    programs: [],
    prgm: { i: 0, editing: null, lines: [], row: 0 },
  };
}

const CATALOG = [
  "abs(", "and", "angle(", "Ans", "cos(", "cos⁻¹(", "conj(", "e", "fPart(", "gcd(",
  "iPart(", "int(", "lcm(", "ln(", "log(", "logBASE(", "max(", "mean(", "median(",
  "min(", "nCr(", "nDeriv(", "nPr(", "not(", "or", "π", "rand", "randInt(", "real(",
  "remainder(", "round(", "sin(", "sin⁻¹(", "solve(", "sqrt(", "stdDev(", "sum(",
  "tan(", "tan⁻¹(", "variance(", "xor", "³√(",
];

export function createOS({ statusEl, bodyEl, canvas, calcEl }) {
  let state = freshState();
  const ctx2d = canvas.getContext("2d");

  function ctx() {
    return {
      mode: state.mode,
      vars: state.vars,
      lists: state.lists,
      yFns: state.y,
      ans: state.vars.Ans,
      rand: Math.random,
    };
  }

  function render() {
    calcEl.classList.toggle("is-off", !state.on);
    calcEl.style.filter = `brightness(${0.55 + state.brightness * 0.12})`;
    if (!state.on) {
      statusEl.innerHTML = "";
      bodyEl.innerHTML = "";
      canvas.hidden = true;
      return;
    }
    const ind = state.second ? "⇧" : state.alpha === "lock" ? "A" : state.alpha ? "A" : "";
    const num = { NORMAL: "STD", SCI: "SCI", ENG: "ENG" }[state.mode.numeric];
    const flt = state.mode.float === "FLOAT" ? "AUTO" : state.mode.float;
    const ang = state.mode.angle === "DEGREE" ? "DEG" : "RAD";
    const cpx = state.mode.complex === "REAL" ? "REAL" : "CPLX";
    statusEl.innerHTML = `
      <span class="st-ind">${ind}</span>
      <span class="st-modes">${num} ${flt} ${cpx} ${ang}</span>
      <span class="battery" aria-hidden="true"></span>
    `;
    canvas.hidden = state.screen !== "graph";
    bodyEl.hidden = state.screen === "graph";
    if (state.screen === "graph") drawGraph();
    else bodyEl.innerHTML = renderScreen();
    paintCursor();
  }

  function paintCursor() {
    const cur = bodyEl.querySelector(".cur");
    if (cur) cur.classList.toggle("ins", state.insert);
  }

  function esc(s) {
    return String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  }

  function curText(text, cursor) {
    const t = text || "";
    const c = Math.max(0, Math.min(cursor ?? t.length, t.length));
    return `${esc(t.slice(0, c))}<span class="cur"></span>${esc(t.slice(c))}`;
  }

  function renderScreen() {
    if (state.error) return renderError();
    if (state.prompt) return renderPrompt();
    switch (state.screen) {
      case "home": return renderHome();
      case "mode": return renderMode();
      case "menu": return renderMenu();
      case "yequals": return renderY();
      case "window": return renderWindow();
      case "zoom": return renderZoom();
      case "table": return renderTable();
      case "catalog": return renderCatalog();
      case "list": return renderLists();
      case "prgm": return renderPrgm();
      case "prgm-edit": return renderPrgmEdit();
      default: return renderHome();
    }
  }

  function renderHome() {
    const bits = [];
    for (const h of state.home.history) {
      if (h.boot) {
        bits.push(`<div class="boot">Locus GX<br>1.0.0<br><br><span class="ram">Memory cleared</span></div>`);
      } else {
        bits.push(`<div class="expr">${esc(h.expr)}</div><div class="dots"></div><div class="ans">${esc(h.result)}</div>`);
      }
    }
    bits.push(`<div class="entry">${curText(state.home.entry, state.home.cursor)}</div>`);
    return `<div class="home">${bits.join("")}</div>`;
  }

  function renderError() {
    const title = ERR_TITLES[state.error.code] || state.error.code;
    return `<div class="err"><div class="err-title">${esc(title)}</div>
      <div class="${state.error.sel === 0 ? "sel" : ""}">1  Dismiss</div>
      <div class="${state.error.sel === 1 ? "sel" : ""}">2  Edit</div></div>`;
  }

  function renderPrompt() {
    const p = state.prompt;
    return `<div class="menu"><div class="mt">${esc(p.title)}</div><div class="entry">${esc(p.label)}${curText(p.value, p.cursor)}</div></div>`;
  }

  function renderMode() {
    const m = state.mode;
    return `<div class="mode">${MODE_ROWS.map((r, y) => `<div>${r.labels.map((lab, x) =>
      `<span class="${m[r.key] === r.values[x] ? "picked" : ""} ${state.modeRow === y && state.modeCol === x ? "sel" : ""}">${lab}</span>`
    ).join(" ")}</div>`).join("")}
      <div class="hint-line">Diagnostics off</div></div>`;
  }

  function renderMenu() {
    const menu = state.menu;
    const tab = menu.tabs[menu.tab];
    const tabs = menu.tabs.map((t, i) => `<span class="${i === menu.tab ? "tab-on" : ""}">${esc(t.name)}</span>`).join("");
    const items = tab.items.map((it, i) => `<div class="${i === menu.index ? "sel" : ""}">${esc(it.label)}</div>`).join("");
    return `<div class="menu"><div class="tabs">${tabs}</div>${items}</div>`;
  }

  function renderY() {
    const plots = ["Scatter", "Fit", "Trend"].map((p, i) =>
      `<span class="${state.plots[i] ? "picked" : ""}">${p}</span>`
    ).join(" ");
    const rows = state.y.map((fn, i) => {
      const on = state.yOn[i];
      const text = state.yEdit.row === i ? curText(state.yEdit.text, state.yEdit.cursor) : esc(fn);
      return `<div class="${state.yEdit.row === i ? "sel-line" : ""}"><span style="color:${Y_COLORS[i]}">${on ? "●" : "○"}</span> ${plotName(i)}=${text}</div>`;
    }).join("");
    return `<div class="editor"><div class="plots">${plots}</div>${rows}</div>`;
  }

  function renderWindow() {
    return `<div class="editor"><div class="mt">Range</div>${WIN_FIELDS.map((f, i) =>
      `<div class="${state.winEdit.row === i ? "sel-line" : ""}">${f.label}=${state.winEdit.row === i ? curText(state.winEdit.text, state.winEdit.cursor) : state.win[f.key]}</div>`
    ).join("")}</div>`;
  }

  function renderZoom() {
    return `<div class="menu"><div class="mt">View</div>${VIEW_ITEMS.map((it, i) =>
      `<div class="${state.zoomI === i ? "sel" : ""}">${i + 1}  ${it}</div>`
    ).join("")}</div>`;
  }

  function renderTable() {
    let html = `<div class="table"><div class="th"><span>x</span><span>f1</span><span>f2</span></div>`;
    for (let r = 0; r < 7; r++) {
      const x = state.table.start + (state.tbl.row + r) * state.table.delta;
      const y1 = evalY(state.y[0], x, ctx());
      const y2 = evalY(state.y[1], x, ctx());
      const fmt = (v) => (v == null ? "" : formatValue(v, state.mode));
      html += `<div class="${r === 0 ? "sel-line" : ""}"><span>${formatValue(x, state.mode)}</span><span>${fmt(y1)}</span><span>${fmt(y2)}</span></div>`;
    }
    return html + `</div>`;
  }

  function renderCatalog() {
    const items = CATALOG.filter((s) => s.toLowerCase().startsWith(state.catalog.filter.toLowerCase()));
    const i = Math.min(state.catalog.i, items.length - 1);
    const view = items.slice(Math.max(0, i - 3), Math.max(0, i - 3) + 8);
    return `<div class="menu"><div class="mt">Library</div>${view.map((s) =>
      `<div class="${s === items[i] ? "sel" : ""}">${esc(s)}</div>`
    ).join("")}</div>`;
  }

  function renderLists() {
    const names = ["L1", "L2", "L3"];
    const max = Math.max(7, ...names.map((n) => state.lists[n].length + 1));
    const start = Math.max(0, state.listEdit.row - 5);
    let html = `<div class="table"><div class="th">${names.map((n) => `<span>${n}</span>`).join("")}</div>`;
    for (let r = start; r < start + 7; r++) {
      html += `<div class="tr">`;
      names.forEach((n, c) => {
        const v = state.lists[n][r];
        const on = state.listEdit.row === r && state.listEdit.col === c;
        const text = on ? curText(state.listEdit.text ?? (v == null ? "" : String(v)), state.listEdit.cursor ?? 0) : (v == null ? "" : formatValue(v, state.mode));
        html += `<span class="${on ? "sel" : ""}">${text}</span>`;
      });
      html += `</div>`;
    }
    return html + `</div>`;
  }

  function renderPrgm() {
    const items = ["NEW", ...state.programs.map((p) => p.name), "EXEC"];
    return `<div class="menu"><div class="tabs"><span class="tab-on">Run</span><span>Edit</span><span>New</span></div>
      ${state.programs.map((p, i) => `<div class="${state.prgm.i === i ? "sel" : ""}">${esc(p.name)}</div>`).join("") || "<div>No scripts</div>"}
      <div class="${state.prgm.i === -1 ? "sel" : ""}">New…</div></div>`;
  }

  function renderPrgmEdit() {
    const lines = state.prgm.lines;
    return `<div class="editor"><div class="mt">Script: ${esc(state.prgm.editing)}</div>${
      lines.map((ln, i) => `<div class="${state.prgm.row === i ? "sel-line" : ""}">:${state.prgm.row === i ? curText(ln, state.prgm.cursor) : esc(ln)}</div>`).join("")
    }</div>`;
  }

  function drawGraph() {
    const w = canvas.width, h = canvas.height;
    const { Xmin: x0, Xmax: x1, Ymin: y0, Ymax: y1, Xscl, Yscl } = state.win;
    const xMap = (x) => ((x - x0) / (x1 - x0)) * w;
    const yMap = (y) => h - ((y - y0) / (y1 - y0)) * h;
    ctx2d.fillStyle = "#e4eee3";
    ctx2d.fillRect(0, 0, w, h);
    if (state.format.grid) {
      ctx2d.strokeStyle = "#cfd6cc";
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      for (let x = Math.ceil(x0 / Xscl) * Xscl; x < x1; x += Xscl) { ctx2d.moveTo(xMap(x), 0); ctx2d.lineTo(xMap(x), h); }
      for (let y = Math.ceil(y0 / Yscl) * Yscl; y < y1; y += Yscl) { ctx2d.moveTo(0, yMap(y)); ctx2d.lineTo(w, yMap(y)); }
      ctx2d.stroke();
    }
    if (state.format.axes) {
      ctx2d.strokeStyle = "#111";
      ctx2d.beginPath();
      ctx2d.moveTo(xMap(0), 0); ctx2d.lineTo(xMap(0), h);
      ctx2d.moveTo(0, yMap(0)); ctx2d.lineTo(w, yMap(0));
      ctx2d.stroke();
    }
    const step = (x1 - x0) / (w * (state.win.Xres || 1));
    state.y.forEach((expr, i) => {
      if (!expr || !state.yOn[i]) return;
      ctx2d.strokeStyle = Y_COLORS[i];
      ctx2d.lineWidth = 1.5;
      ctx2d.beginPath();
      let pen = false;
      for (let px = 0; px < w; px++) {
        const x = x0 + (px / w) * (x1 - x0);
        const y = evalY(expr, x, ctx());
        if (y == null || y < y0 - 50 || y > y1 + 50) { pen = false; continue; }
        const X = px, Y = yMap(y);
        if (!pen) ctx2d.moveTo(X, Y); else ctx2d.lineTo(X, Y);
        pen = true;
      }
      ctx2d.stroke();
    });
    if (state.plots[0] && state.lists.L1.length) {
      ctx2d.fillStyle = "#2a9d8f";
      const n = Math.min(state.lists.L1.length, state.lists.L2.length);
      for (let i = 0; i < n; i++) {
        ctx2d.beginPath();
        ctx2d.arc(xMap(state.lists.L1[i]), yMap(state.lists.L2[i]), 3, 0, Math.PI * 2);
        ctx2d.fill();
      }
    }
    if (state.trace.on) {
      const expr = state.y[state.trace.yi];
      const y = evalY(expr, state.trace.x, ctx());
      if (y != null) {
        ctx2d.fillStyle = "#111";
        ctx2d.fillRect(xMap(state.trace.x) - 3, yMap(y) - 3, 6, 6);
        ctx2d.font = "11px Tahoma, sans-serif";
        ctx2d.fillText(`${plotName(state.trace.yi)}=${formatValue(y, state.mode)}`, 6, 14);
        ctx2d.fillText(`x=${formatValue(state.trace.x, state.mode)}`, 6, 28);
      }
    }
    void step;
  }

  function insert(text) {
    const target = editTarget();
    if (!target) return;
    const { get, set } = target;
    const { text: t, cursor } = get();
    if (state.insert) set(t.slice(0, cursor) + text + t.slice(cursor + 1), cursor + text.length);
    else set(t.slice(0, cursor) + text + t.slice(cursor), cursor + text.length);
    if (state.alpha === "once") state.alpha = false;
    state.second = false;
  }

  function editTarget() {
    if (state.prompt) {
      return {
        get: () => ({ text: state.prompt.value, cursor: state.prompt.cursor }),
        set: (t, c) => { state.prompt.value = t; state.prompt.cursor = c; },
      };
    }
    if (state.screen === "home") {
      return {
        get: () => ({ text: state.home.entry, cursor: state.home.cursor }),
        set: (t, c) => { state.home.entry = t; state.home.cursor = c; },
      };
    }
    if (state.screen === "yequals") {
      return {
        get: () => ({ text: state.yEdit.text, cursor: state.yEdit.cursor }),
        set: (t, c) => { state.yEdit.text = t; state.yEdit.cursor = c; },
      };
    }
    if (state.screen === "window") {
      return {
        get: () => ({ text: state.winEdit.text, cursor: state.winEdit.cursor }),
        set: (t, c) => { state.winEdit.text = t; state.winEdit.cursor = c; },
      };
    }
    if (state.screen === "list") {
      return {
        get: () => ({ text: state.listEdit.text ?? "", cursor: state.listEdit.cursor ?? 0 }),
        set: (t, c) => { state.listEdit.text = t; state.listEdit.cursor = c; },
      };
    }
    if (state.screen === "prgm-edit") {
      return {
        get: () => ({ text: state.prgm.lines[state.prgm.row] || "", cursor: state.prgm.cursor }),
        set: (t, c) => { state.prgm.lines[state.prgm.row] = t; state.prgm.cursor = c; },
      };
    }
    return null;
  }

  function delChar() {
    const target = editTarget();
    if (!target) return;
    const { text, cursor } = target.get();
    if (state.insert) target.set(text.slice(0, cursor) + text.slice(cursor + 1), cursor);
    else if (cursor < text.length) target.set(text.slice(0, cursor) + text.slice(cursor + 1), cursor);
    else if (cursor > 0) target.set(text.slice(0, cursor - 1) + text.slice(cursor), cursor - 1);
  }

  function moveCursor(dir) {
    const target = editTarget();
    if (target && (dir === "left" || dir === "right")) {
      const { text, cursor } = target.get();
      target.set(text, Math.max(0, Math.min(text.length, cursor + (dir === "right" ? 1 : -1))));
      return true;
    }
    return false;
  }

  function goHome() {
    commitEditors();
    state.screen = "home";
    state.menu = null;
    state.error = null;
    state.prompt = null;
    state.trace.on = false;
  }

  function commitEditors() {
    if (state.screen === "yequals") state.y[state.yEdit.row] = state.yEdit.text;
    if (state.screen === "window") commitWinRow();
    if (state.screen === "list") commitListCell();
  }

  function commitWinRow() {
    const k = WIN_FIELDS[state.winEdit.row].key;
    try { state.win[k] = Number(evaluate(state.winEdit.text || "0", ctx())); }
    catch { /* keep */ }
  }

  function commitListCell() {
    const names = ["L1", "L2", "L3"];
    const n = names[state.listEdit.col];
    const r = state.listEdit.row;
    const raw = state.listEdit.text;
    if (raw == null) return;
    if (raw.trim() === "") {
      if (r < state.lists[n].length) state.lists[n].splice(r, 1);
    } else {
      try {
        const v = evaluate(raw, ctx());
        state.lists[n][r] = Number(v);
      } catch { /* keep */ }
    }
    state.listEdit.text = null;
  }

  function showError(err) {
    state.error = { code: err.code || "SYNTAX", sel: 0, entry: state.home.entry };
    state.screen = "home";
  }

  function doEnter() {
    if (state.error) {
      if (state.error.sel === 0) { state.error = null; state.home.entry = ""; state.home.cursor = 0; }
      else { state.home.entry = state.error.entry; state.home.cursor = state.home.entry.length; state.error = null; }
      return;
    }
    if (state.prompt) { finishPrompt(); return; }
    if (state.screen === "menu") { pickMenu(); return; }
    if (state.screen === "mode") { pickMode(); return; }
    if (state.screen === "zoom") { applyZoom(state.zoomI); return; }
    if (state.screen === "catalog") {
      const items = CATALOG.filter((s) => s.toLowerCase().startsWith(state.catalog.filter.toLowerCase()));
      const s = items[state.catalog.i];
      goHome();
      if (s) insert(s);
      return;
    }
    if (state.screen === "yequals") { state.y[state.yEdit.row] = state.yEdit.text; nextY(1); return; }
    if (state.screen === "window") { commitWinRow(); nextWin(1); return; }
    if (state.screen === "list") { commitListCell(); state.listEdit.row++; openListCell(); return; }
    if (state.screen === "prgm") {
      if (state.prgm.i === -1) newProgram();
      else runProgram(state.programs[state.prgm.i]);
      return;
    }
    if (state.screen === "prgm-edit") {
      state.prgm.lines.splice(state.prgm.row + 1, 0, "");
      state.prgm.row++;
      state.prgm.cursor = 0;
      return;
    }
    if (state.screen === "graph" && state.trace.on) return;
    if (state.screen !== "home") return;
    const expr = state.home.entry.trim();
    if (!expr) return;
    try {
      const v = evaluate(expr, ctx());
      state.vars.Ans = v && v.c ? v : v && v.frac ? v.n / v.d : v;
      const result = formatValue(v, state.mode);
      state.home.history = state.home.history.filter((h) => !h.boot).concat([{ expr, result }]).slice(-8);
      state.home.entries.push(expr);
      state.home.entry = "";
      state.home.cursor = 0;
      state.home.recall = -1;
    } catch (err) {
      showError(err instanceof CalcError ? err : new CalcError("SYNTAX"));
    }
  }

  function nextY(d) {
    state.yEdit.row = Math.max(0, Math.min(9, state.yEdit.row + d));
    state.yEdit.text = state.y[state.yEdit.row];
    state.yEdit.cursor = state.yEdit.text.length;
  }

  function nextWin(d) {
    commitWinRow();
    state.winEdit.row = Math.max(0, Math.min(WIN_FIELDS.length - 1, state.winEdit.row + d));
    state.winEdit.text = String(state.win[WIN_FIELDS[state.winEdit.row].key]);
    state.winEdit.cursor = state.winEdit.text.length;
  }

  function openListCell() {
    const names = ["L1", "L2", "L3"];
    const n = names[state.listEdit.col];
    const v = state.lists[n][state.listEdit.row];
    state.listEdit.text = v == null ? "" : String(v);
    state.listEdit.cursor = state.listEdit.text.length;
  }

  function pickMode() {
    const row = MODE_ROWS[state.modeRow];
    state.mode[row.key] = row.values[state.modeCol];
  }

  function openMenu(menu) {
    commitEditors();
    state.screen = "menu";
    state.menu = { ...menu, tab: 0, index: 0 };
  }

  function pickMenu() {
    const item = state.menu.tabs[state.menu.tab].items[state.menu.index];
    if (item.insert) {
      goHome();
      insert(item.insert);
    } else if (item.act) {
      item.act();
    }
  }

  function hubMenu() {
    openMenu({
      tabs: [
        { name: "Calc", items: [
          { label: "Functions", act: mathMenu },
          { label: "Compare", act: testMenu },
          { label: "Library", act: () => { state.screen = "catalog"; state.catalog = { i: 0, filter: "" }; } },
          { label: "Memory", act: memMenu },
        ]},
        { name: "Graph", items: [
          { label: "Range", act: () => { openWin(); } },
          { label: "View", act: () => { state.screen = "zoom"; state.zoomI = 0; } },
          { label: "Analyze", act: calcMenu },
          { label: "Display", act: () => doAction("format") },
        ]},
        { name: "Data", items: [
          { label: "Stats", act: statMenu },
          { label: "Lists", act: () => { state.screen = "list"; state.listEdit = { col: 0, row: 0 }; openListCell(); } },
          { label: "Scripts", act: () => { state.screen = "prgm"; state.prgm.i = state.programs.length ? 0 : -1; } },
        ]},
        { name: "Tools", items: [
          { label: "Quadratic", act: polyApp },
          { label: "Finance", act: financeApp },
          { label: "Angle", act: angleMenu },
          { label: "Matrix", act: matrixMenu },
          { label: "Draw", act: drawMenu },
          { label: "Distributions", act: distrMenu },
          { label: "Storage", act: varsMenu },
        ]},
      ],
    });
  }

  function mathMenu() {
    openMenu({
      tabs: [
        { name: "Math", items: [
          { label: "Fraction", act: () => { goHome(); try { const v = toFrac(Number(state.vars.Ans)); state.home.history.push({ expr: "Ans→frac", result: formatValue(v, state.mode) }); state.vars.Ans = v.n / v.d; } catch (e) { showError(e); } } },
          { label: "Decimal", insert: "" },
          { label: "Cube", insert: "³" },
          { label: "Cube root", insert: "³√(" },
          { label: "nth root", insert: "^(" },
          { label: "nCr", insert: "nCr(" },
          { label: "nPr", insert: "nPr(" },
          { label: "Factorial", insert: "!" },
        ]},
        { name: "Number", items: [
          { label: "abs(", insert: "abs(" }, { label: "round(", insert: "round(" },
          { label: "int part", insert: "iPart(" }, { label: "frac part", insert: "fPart(" },
          { label: "floor", insert: "int(" }, { label: "min(", insert: "min(" },
          { label: "max(", insert: "max(" }, { label: "lcm(", insert: "lcm(" },
          { label: "gcd(", insert: "gcd(" }, { label: "remainder(", insert: "remainder(" },
        ]},
        { name: "Complex", items: [
          { label: "conj(", insert: "conj(" }, { label: "real(", insert: "real(" },
          { label: "imag(", insert: "imag(" }, { label: "angle(", insert: "angle(" },
          { label: "abs(", insert: "abs(" },
        ]},
        { name: "Chance", items: [
          { label: "rand", insert: "rand" }, { label: "nPr", insert: "nPr(" },
          { label: "nCr", insert: "nCr(" }, { label: "factorial", insert: "!" },
          { label: "randInt(", insert: "randInt(" },
        ]},
      ],
    });
  }

  function testMenu() {
    openMenu({ tabs: [{ name: "Compare", items: [
      { label: "=", insert: "=" }, { label: "≠", insert: "≠" }, { label: ">", insert: ">" },
      { label: "≥", insert: "≥" }, { label: "<", insert: "<" }, { label: "≤", insert: "≤" },
    ]}, { name: "Logic", items: [
      { label: "and", insert: " and " }, { label: "or", insert: " or " },
      { label: "xor", insert: " xor " }, { label: "not(", insert: "not(" },
    ]}] });
  }

  function angleMenu() {
    openMenu({ tabs: [{ name: "Angle", items: [
      { label: "to radians", insert: "*π/180" }, { label: "identity", insert: "" },
    ]}] });
  }

  function statMenu() {
    openMenu({ tabs: [
      { name: "Lists", items: [
        { label: "Edit…", act: () => { state.screen = "list"; state.listEdit = { col: 0, row: 0, text: "", cursor: 0 }; openListCell(); } },
        { label: "Sort A", insert: "" },
        { label: "Clear lists", act: () => { Object.keys(state.lists).forEach((k) => { state.lists[k] = []; }); goHome(); } },
      ]},
      { name: "Fit", items: [
        { label: "One-var", act: () => stat1() },
        { label: "Two-var", act: () => stat2() },
        { label: "Line fit", act: () => doLinReg() },
        { label: "Quadratic fit", act: () => doPoly(2) },
        { label: "Cubic fit", act: () => doPoly(3) },
      ]},
    ] });
  }

  function stat1() {
    try {
      const s = stats1(state.lists.L1);
      goHome();
      state.home.history.push({ expr: "One-var", result: `n=${s.n}` });
      state.home.history.push({ expr: "mean", result: formatValue(s.mean, state.mode) });
      state.home.history.push({ expr: "s", result: formatValue(s.sx, state.mode) });
      state.home.history.push({ expr: "min,med,max", result: `${formatValue(s.min, state.mode)} ${formatValue(s.med, state.mode)} ${formatValue(s.max, state.mode)}` });
    } catch (e) { goHome(); showError(e); }
  }

  function stat2() {
    try {
      const x = stats1(state.lists.L1);
      const y = stats1(state.lists.L2);
      goHome();
      state.home.history.push({ expr: "Two-var", result: `n=${x.n}` });
      state.home.history.push({ expr: "x mean", result: formatValue(x.mean, state.mode) });
      state.home.history.push({ expr: "y mean", result: formatValue(y.mean, state.mode) });
    } catch (e) { goHome(); showError(e); }
  }

  function doLinReg() {
    try {
      const r = linReg(state.lists.L1, state.lists.L2);
      goHome();
      state.home.history.push({ expr: "Line fit", result: `y=${formatValue(r.a, state.mode)}+${formatValue(r.b, state.mode)}x` });
      state.home.history.push({ expr: "r", result: formatValue(r.r, state.mode) });
      state.y[0] = `${r.a}+${r.b}X`;
    } catch (e) { goHome(); showError(e); }
  }

  function doPoly(deg) {
    try {
      const c = polyReg(state.lists.L1, state.lists.L2, deg);
      goHome();
      const expr = c.map((v, i) => `${formatValue(v, state.mode)}${"X".repeat(i) ? "*X^" + i : ""}`).reverse().join("+");
      state.home.history.push({ expr: deg === 2 ? "Quadratic fit" : "Cubic fit", result: expr });
    } catch (e) { goHome(); showError(e); }
  }

  function varsMenu() {
    openMenu({ tabs: [{ name: "Storage", items: [
      { label: "Range…", act: () => { openWin(); } },
      { label: "Plots…", act: () => openMenu({ tabs: [{ name: "Plots", items: state.y.map((_, i) => ({ label: plotName(i), insert: `${plotName(i)}(` })) }] }) },
      { label: "Statistics…", act: () => {} },
    ]}, { name: "Plots", items: [
      { label: "Functions…", act: () => {} },
    ]}] });
  }

  function distrMenu() {
    openMenu({ tabs: [{ name: "Dist", items: [
      { label: "normalpdf(", insert: "normalpdf(" },
      { label: "normalcdf(", act: () => {} },
      { label: "invNorm(", insert: "invNorm(" },
    ]}] });
  }

  function calcMenu() {
    openMenu({ tabs: [{ name: "Analyze", items: [
      { label: "Value", act: () => ask("x=", (x) => { state.screen = "graph"; state.trace = { on: true, x: Number(x), yi: 0 }; }) },
      { label: "Root", act: () => analyze("zero") },
      { label: "Minimum", act: () => analyze("min") },
      { label: "Maximum", act: () => analyze("max") },
      { label: "Intersect", act: () => analyze("intersect") },
      { label: "Slope", act: () => ask("x=", (x) => { const y = deriv(state.y[0], Number(x)); goHome(); state.home.history.push({ expr: "slope", result: formatValue(y, state.mode) }); }) },
      { label: "Integral", act: () => analyze("int") },
    ]}] });
  }

  function deriv(expr, x) {
    const h = 1e-4;
    const y1 = evalY(expr, x + h, ctx());
    const y0 = evalY(expr, x - h, ctx());
    if (y1 == null || y0 == null) throw new CalcError("DOMAIN");
    return (y1 - y0) / (2 * h);
  }

  function analyze(kind) {
    ask(kind === "int" ? "Lower=" : "Left bound=", (a) => {
            ask(kind === "int" ? "Upper=" : "Right bound=", (b) => {
        const left = Number(a), right = Number(b);
        try {
          if (kind === "int") {
            const n = 80, h = (right - left) / n;
            let s = 0;
            for (let i = 0; i <= n; i++) {
              const y = evalY(state.y[0], left + i * h, ctx());
              s += y == null ? 0 : (i === 0 || i === n ? y : (i % 2 ? 4 : 2) * y);
            }
            goHome();
            state.home.history.push({ expr: "integral", result: formatValue((h / 3) * s, state.mode) });
            return;
          }
          const f = (x) => evalY(state.y[0], x, ctx());
          let bestX = left, bestY = f(left);
          const samples = 80;
          if (kind === "zero") {
            let root = null;
            for (let i = 0; i < samples; i++) {
              const x0 = left + (i / samples) * (right - left);
              const x1 = left + ((i + 1) / samples) * (right - left);
              const y0 = f(x0), y1 = f(x1);
              if (y0 == null || y1 == null) continue;
              if (y0 === 0) { root = x0; break; }
              if (y0 * y1 < 0) {
                let lo = x0, hi = x1;
                for (let k = 0; k < 40; k++) {
                  const mid = (lo + hi) / 2;
                  const ym = f(mid);
                  if (ym == null) break;
                  if (y0 * ym <= 0) hi = mid; else lo = mid;
                }
                root = (lo + hi) / 2;
                break;
              }
            }
            if (root == null) throw new CalcError("NO SIGN CHNG");
            state.screen = "graph";
            state.trace = { on: true, x: root, yi: 0 };
            return;
          }
          for (let i = 0; i <= samples; i++) {
            const x = left + (i / samples) * (right - left);
            const y = f(x);
            if (y == null) continue;
            if (bestY == null || (kind === "min" && y < bestY) || (kind === "max" && y > bestY)) {
              bestX = x; bestY = y;
            }
          }
          state.screen = "graph";
          state.trace = { on: true, x: bestX, yi: 0 };
        } catch (e) { goHome(); showError(e); }
      });
    });
  }

  function ask(label, cb) {
    state.prompt = { title: "", label, value: "", cursor: 0, cb };
    state.screen = "home";
  }

  function finishPrompt() {
    const p = state.prompt;
    state.prompt = null;
    p.cb(p.value);
  }

  function applyZoom(i) {
    const w = state.win;
    if (i === 0) Object.assign(w, { Xmin: -10, Xmax: 10, Xscl: 1, Ymin: -10, Ymax: 10, Yscl: 1 });
    else if (i === 1) { const cx = (w.Xmin + w.Xmax) / 2, cy = (w.Ymin + w.Ymax) / 2; zoomAbout(cx, cy, 0.5); }
    else if (i === 2) { const cx = (w.Xmin + w.Xmax) / 2, cy = (w.Ymin + w.Ymax) / 2; zoomAbout(cx, cy, 2); }
    else if (i === 3) zoomFit();
    else if (i === 4) Object.assign(w, { Xmin: -4.7, Xmax: 4.7, Xscl: 1, Ymin: -3.1, Ymax: 3.1, Yscl: 1 });
    else if (i === 5) Object.assign(w, { Xmin: -2 * Math.PI, Xmax: 2 * Math.PI, Xscl: Math.PI / 2, Ymin: -4, Ymax: 4, Yscl: 1 });
    state.screen = "graph";
    state.trace.on = false;
  }

  function zoomAbout(cx, cy, f) {
    const w = state.win;
    const dx = (w.Xmax - w.Xmin) * f / 2;
    const dy = (w.Ymax - w.Ymin) * f / 2;
    Object.assign(w, { Xmin: cx - dx, Xmax: cx + dx, Ymin: cy - dy, Ymax: cy + dy });
  }

  function zoomFit() {
    let ymin = Infinity, ymax = -Infinity;
    const { Xmin, Xmax } = state.win;
    for (let i = 0; i < 80; i++) {
      const x = Xmin + (i / 79) * (Xmax - Xmin);
      state.y.forEach((expr, k) => {
        if (!expr || !state.yOn[k]) return;
        const y = evalY(expr, x, ctx());
        if (y == null) return;
        ymin = Math.min(ymin, y); ymax = Math.max(ymax, y);
      });
    }
    if (!Number.isFinite(ymin)) return;
    const pad = (ymax - ymin) * 0.1 || 1;
    state.win.Ymin = ymin - pad;
    state.win.Ymax = ymax + pad;
  }

  function openY() {
    commitEditors();
    state.screen = "yequals";
    state.yEdit = { row: 0, text: state.y[0], cursor: state.y[0].length };
  }
  function openWin() {
    commitEditors();
    state.screen = "window";
    state.winEdit = { row: 0, text: String(state.win.Xmin), cursor: String(state.win.Xmin).length };
  }

  function newProgram() {
    const name = `SCRIPT${state.programs.length + 1}`;
    state.programs.push({ name, lines: [""] });
    state.prgm = { i: state.programs.length - 1, editing: name, lines: [""], row: 0, cursor: 0 };
    state.screen = "prgm-edit";
  }

  function runProgram(p) {
    if (!p) return;
    goHome();
    for (const line of p.lines) {
      const ln = line.trim();
      if (!ln) continue;
      if (ln.startsWith("Disp ")) {
        try {
          const v = evaluate(ln.slice(5), ctx());
          state.home.history.push({ expr: ln, result: formatValue(v, state.mode) });
        } catch (e) { showError(e); return; }
      } else {
        try {
          const v = evaluate(ln, ctx());
          state.vars.Ans = v;
        } catch (e) { showError(e); return; }
      }
    }
  }

  function appsMenu() {
    openMenu({ tabs: [{ name: "Tools", items: [
      { label: "Quadratic", act: () => polyApp() },
      { label: "Finance", act: () => financeApp() },
      { label: "Conics", act: () => { goHome(); state.home.history.push({ expr: "Conics", result: "Enter a plot as a conic" }); } },
    ]}] });
  }

  function polyApp() {
    ask("Quadratic a=", (a) => {
      ask("b=", (b) => {
        ask("c=", (c) => {
          const A = Number(a), B = Number(b), C = Number(c);
          const d = B * B - 4 * A * C;
          goHome();
          if (d < 0 && state.mode.complex === "REAL") showError(new CalcError("NONREAL ANS"));
          else {
            const r1 = (-B + Math.sqrt(Math.abs(d))) / (2 * A);
            const r2 = (-B - Math.sqrt(Math.abs(d))) / (2 * A);
            state.home.history.push({ expr: "x1", result: d < 0 ? `${formatValue(-B / (2 * A), state.mode)}+${formatValue(Math.sqrt(-d) / (2 * A), state.mode)}i` : formatValue(r1, state.mode) });
            state.home.history.push({ expr: "x2", result: d < 0 ? `${formatValue(-B / (2 * A), state.mode)}-${formatValue(Math.sqrt(-d) / (2 * A), state.mode)}i` : formatValue(r2, state.mode) });
          }
        });
      });
    });
  }

  function financeApp() {
    ask("N=", (N) => {
      ask("I%=", (I) => {
        ask("PV=", (PV) => {
          ask("PMT=", (PMT) => {
            const n = Number(N), i = Number(I) / 100 / 12, pv = Number(PV), pmt = Number(PMT);
            const fv = -(pv * (1 + i) ** n + pmt * (((1 + i) ** n - 1) / i));
            goHome();
            state.home.history.push({ expr: "FV", result: formatValue(fv, state.mode) });
          });
        });
      });
    });
  }

  function memMenu() {
    openMenu({ tabs: [{ name: "Memory", items: [
      { label: "Clear history", act: () => { state.home.history = []; state.home.entries = []; goHome(); } },
      { label: "Clear lists", act: () => { Object.keys(state.lists).forEach((k) => { state.lists[k] = []; }); goHome(); } },
      { label: "Reset…", act: () => resetRAM() },
    ]}] });
  }

  function drawMenu() {
    openMenu({ tabs: [{ name: "Draw", items: [
      { label: "Clear draw", act: () => { state.screen = "graph"; } },
      { label: "Line", insert: "" },
    ]}] });
  }

  function matrixMenu() {
    openMenu({ tabs: [{ name: "Matrix", items: [
      { label: "[A]", insert: "[[1,0][0,1]]" },
      { label: "Names", insert: "" },
    ]}] });
  }

  const actions = {
    yequals: openY,
    window: openWin,
    zoom: () => { state.screen = "zoom"; state.zoomI = 0; },
    trace: () => {
      state.screen = "graph";
      state.trace = { on: true, x: (state.win.Xmin + state.win.Xmax) / 2, yi: 0 };
    },
    graph: () => { commitEditors(); state.screen = "graph"; state.trace.on = false; },
    table: () => { commitEditors(); state.screen = "table"; state.tbl = { row: 0, col: 0 }; },
    mode: () => { state.screen = "mode"; state.modeRow = 0; state.modeCol = 0; },
    quit: goHome,
    hub: hubMenu,
    math: mathMenu,
    test: testMenu,
    apps: appsMenu,
    angle: angleMenu,
    prgm: () => { state.screen = "prgm"; state.prgm.i = state.programs.length ? 0 : -1; },
    draw: drawMenu,
    vars: varsMenu,
    distr: distrMenu,
    stat: statMenu,
    list: () => { state.screen = "list"; state.listEdit = { col: 0, row: 0 }; openListCell(); },
    catalog: () => { state.screen = "catalog"; state.catalog = { i: 0, filter: "" }; },
    calc: calcMenu,
    mem: memMenu,
    matrix: matrixMenu,
    format: () => {
      openMenu({ tabs: [{ name: "Display", items: [
        { label: "Grid on", act: () => { state.format.grid = true; state.screen = "graph"; } },
        { label: "Grid off", act: () => { state.format.grid = false; state.screen = "graph"; } },
        { label: "Axes on", act: () => { state.format.axes = true; state.screen = "graph"; } },
        { label: "Axes off", act: () => { state.format.axes = false; state.screen = "graph"; } },
      ]}] });
    },
    tblset: () => {
      ask("Table start=", (v) => {
        state.table.start = Number(v) || 0;
        ask("Table step=", (d) => { state.table.delta = Number(d) || 1; goHome(); });
      });
    },
    statplot: () => { state.plots[0] = !state.plots[0]; openY(); },
    rcl: () => insert(formatValue(state.vars.Ans, state.mode)),
    link: () => goHome(),
    on: () => {},
  };

  function doAction(name) {
    if (actions[name]) actions[name]();
  }

  function handleNav(id) {
    if (state.error) {
      if (id === "up" || id === "down") state.error.sel = state.error.sel ? 0 : 1;
      return true;
    }
    if (state.screen === "menu") {
      const tab = state.menu.tabs[state.menu.tab];
      if (id === "down") state.menu.index = Math.min(tab.items.length - 1, state.menu.index + 1);
      if (id === "up") state.menu.index = Math.max(0, state.menu.index - 1);
      if (id === "right") { state.menu.tab = Math.min(state.menu.tabs.length - 1, state.menu.tab + 1); state.menu.index = 0; }
      if (id === "left") { state.menu.tab = Math.max(0, state.menu.tab - 1); state.menu.index = 0; }
      return true;
    }
    if (state.screen === "mode") {
      const lens = MODE_ROWS.map((r) => r.values.length);
      if (id === "down") { state.modeRow = Math.min(MODE_ROWS.length - 1, state.modeRow + 1); state.modeCol = Math.min(state.modeCol, lens[state.modeRow] - 1); }
      if (id === "up") { state.modeRow = Math.max(0, state.modeRow - 1); state.modeCol = Math.min(state.modeCol, lens[state.modeRow] - 1); }
      if (id === "right") state.modeCol = Math.min(lens[state.modeRow] - 1, state.modeCol + 1);
      if (id === "left") state.modeCol = Math.max(0, state.modeCol - 1);
      return true;
    }
    if (state.screen === "zoom") {
      if (id === "down") state.zoomI = Math.min(VIEW_ITEMS.length - 1, state.zoomI + 1);
      if (id === "up") state.zoomI = Math.max(0, state.zoomI - 1);
      return true;
    }
    if (state.screen === "yequals") {
      if (id === "down") { state.y[state.yEdit.row] = state.yEdit.text; nextY(1); }
      if (id === "up") { state.y[state.yEdit.row] = state.yEdit.text; nextY(-1); }
      return id === "up" || id === "down";
    }
    if (state.screen === "window") {
      if (id === "down") nextWin(1);
      if (id === "up") nextWin(-1);
      return id === "up" || id === "down";
    }
    if (state.screen === "table") {
      if (id === "down") state.tbl.row++;
      if (id === "up") state.tbl.row = Math.max(0, state.tbl.row - 1);
      return true;
    }
    if (state.screen === "catalog") {
      if (id === "down") state.catalog.i++;
      if (id === "up") state.catalog.i = Math.max(0, state.catalog.i - 1);
      return true;
    }
    if (state.screen === "list") {
      if (id === "down") { commitListCell(); state.listEdit.row++; openListCell(); }
      if (id === "up") { commitListCell(); state.listEdit.row = Math.max(0, state.listEdit.row - 1); openListCell(); }
      if (id === "left") { commitListCell(); state.listEdit.col = Math.max(0, state.listEdit.col - 1); openListCell(); }
      if (id === "right") { commitListCell(); state.listEdit.col = Math.min(2, state.listEdit.col + 1); openListCell(); }
      return true;
    }
    if (state.screen === "graph") {
      if (state.trace.on) {
        const dx = (state.win.Xmax - state.win.Xmin) / 80;
        if (id === "left") state.trace.x -= dx;
        if (id === "right") state.trace.x += dx;
        if (id === "up") state.trace.yi = Math.max(0, state.trace.yi - 1);
        if (id === "down") state.trace.yi = Math.min(9, state.trace.yi + 1);
        return true;
      }
      return true;
    }
    if (state.screen === "home" && !state.prompt) {
      if (id === "up" && !state.home.entry) {
        const ents = state.home.entries;
        if (!ents.length) return true;
        state.home.recall = state.home.recall < 0 ? ents.length - 1 : Math.max(0, state.home.recall - 1);
        state.home.entry = ents[state.home.recall];
        state.home.cursor = state.home.entry.length;
        return true;
      }
      if (id === "down" && state.home.recall >= 0) {
        const ents = state.home.entries;
        state.home.recall = Math.min(ents.length - 1, state.home.recall + 1);
        state.home.entry = ents[state.home.recall];
        state.home.cursor = state.home.entry.length;
        return true;
      }
    }
    return moveCursor(id);
  }

  function press(id) {
    if (!state.on && id !== "on") return;
    const def = KEYS[id];

    if (id === "on") {
      if (state.second) { state.on = false; state.second = false; render(); return; }
      state.on = true;
      render();
      return;
    }
    if (state.second && (id === "up" || id === "down")) {
      state.brightness = Math.max(0, Math.min(4, state.brightness + (id === "up" ? 1 : -1)));
      state.second = false;
      render();
      return;
    }
    if (id === "2nd") {
      state.second = !state.second;
      if (state.second) state.alpha = false;
      render();
      return;
    }
    if (id === "alpha") {
      if (state.second) { state.alpha = "lock"; state.second = false; }
      else state.alpha = state.alpha ? false : "once";
      render();
      return;
    }
    if (id === "del") {
      if (state.second) { state.insert = !state.insert; state.second = false; }
      else delChar();
      render();
      return;
    }
    if (id === "clear") {
      if (state.error) { state.error = null; }
      else if (state.prompt) { state.prompt = null; goHome(); }
      else if (state.screen !== "home") goHome();
      else {
        const t = editTarget();
        if (t) t.set("", 0);
      }
      render();
      return;
    }
    if (id === "enter") {
      if (state.second) {
        state.second = false;
        const ents = state.home.entries;
        if (ents.length) {
          goHome();
          state.home.entry = ents[ents.length - 1];
          state.home.cursor = state.home.entry.length;
        }
      } else doEnter();
      render();
      return;
    }
    if (["up", "down", "left", "right"].includes(id)) {
      handleNav(id);
      render();
      return;
    }

    if (state.alpha) {
      const ch = def.alphaInsert ?? (def.alpha && def.alpha.length === 1 ? def.alpha : null);
      if (ch && !/^f[1-5]$/.test(ch)) insert(ch);
      else if (ch === "f1") insert("(");
      if (state.alpha === "once") state.alpha = false;
      render();
      return;
    }

    if (state.second) {
      state.second = false;
      const secondActs = {
        "y=": "statplot", graph: "trace", table: "tblset", mode: "quit",
        menu: "catalog", add: "mem",
      };
      if (def.secondAct) { doAction(def.secondAct); render(); return; }
      if (secondActs[id]) { doAction(secondActs[id]); render(); return; }
      if (def.secondInsert) { insert(def.secondInsert); render(); return; }
      render();
      return;
    }

    if (def.act && def.act !== "enter" && def.act !== "del" && def.act !== "clear" && def.act !== "on") {
      doAction(def.act);
      render();
      return;
    }
    if (def.insert) insert(def.insert);
    render();
  }

  function resetRAM() {
    const bright = state.brightness;
    state = freshState();
    state.brightness = bright;
    render();
  }

  function keydown(e) {
    const map = {
      Enter: "enter", Backspace: "del", Delete: "del", Escape: "clear",
      ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
      Tab: "2nd", F1: "y=", F2: "graph", F3: "table", F4: "mode", F5: "menu",
    };
    if (map[e.key]) { e.preventDefault(); press(map[e.key]); return; }
    if (e.key === "CapsLock") { press("alpha"); return; }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      if (/[0-9]/.test(e.key)) press(e.key);
      else if (e.key === ".") press("dot");
      else if (e.key === "+") press("add");
      else if (e.key === "-") press("sub");
      else if (e.key === "*") press("mul");
      else if (e.key === "/") press("div");
      else if (e.key === "^") press("caret");
      else if (e.key === "(") press("lp");
      else if (e.key === ")") press("rp");
      else if (e.key === ",") insert(",");
      else if (/[a-zA-Z]/.test(e.key)) insert(e.key.toUpperCase());
      else if (e.key === " ") insert(" ");
      render();
    }
  }

  render();
  return { press, render, resetRAM, keydown, getState: () => state };
}
