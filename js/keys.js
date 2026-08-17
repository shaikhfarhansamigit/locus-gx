export const KEYS = {
  "y=": { pri: "plot", sec: "scatter", cls: "key-nav", act: "yequals" },
  graph: { pri: "graph", sec: "probe", cls: "key-nav", act: "graph" },
  table: { pri: "table", sec: "t-set", cls: "key-nav", act: "table" },
  mode: { pri: "setup", sec: "home", cls: "key-nav", act: "mode" },
  "2nd": { pri: "shift", cls: "key-2nd", act: "2nd" },
  alpha: { pri: "abc", sec: "lock", cls: "key-alpha", act: "alpha" },
  menu: { pri: "menu", cls: "key-fn", act: "hub" },
  del: { pri: "delete", sec: "ins", cls: "key-fn", act: "del" },
  sin: { pri: "sin", sec: "sin⁻¹", alpha: "A", cls: "key-fn", insert: "sin(", secondInsert: "sin⁻¹(" },
  cos: { pri: "cos", sec: "cos⁻¹", alpha: "B", cls: "key-fn", insert: "cos(", secondInsert: "cos⁻¹(" },
  tan: { pri: "tan", sec: "tan⁻¹", alpha: "C", cls: "key-fn", insert: "tan(", secondInsert: "tan⁻¹(" },
  ln: { pri: "ln", sec: "eˣ", alpha: "D", cls: "key-fn", insert: "ln(", secondInsert: "e^(" },
  log: { pri: "log", sec: "10ˣ", alpha: "E", cls: "key-fn", insert: "log(", secondInsert: "10^(" },
  sqrt: { pri: "√", sec: "³√", alpha: "F", cls: "key-fn", insert: "√(", secondInsert: "³√(" },
  sq: { pri: "x²", sec: "x⁻¹", alpha: "G", cls: "key-fn", insert: "²", secondInsert: "⁻¹" },
  caret: { pri: "^", sec: "e", alpha: "H", cls: "key-fn", insert: "^", secondInsert: "e" },
  lp: { pri: "(", sec: "{", alpha: "I", cls: "key-fn", insert: "(", secondInsert: "{" },
  rp: { pri: ")", sec: "}", alpha: "J", cls: "key-fn", insert: ")", secondInsert: "}" },
  pi: { pri: "π", sec: "θ", alpha: "K", cls: "key-fn", insert: "π", secondInsert: "θ" },
  div: { pri: "÷", cls: "key-op", insert: "/" },
  7: { pri: "7", alpha: "L", cls: "key-num", insert: "7" },
  8: { pri: "8", alpha: "M", cls: "key-num", insert: "8" },
  9: { pri: "9", alpha: "N", cls: "key-num", insert: "9" },
  mul: { pri: "×", cls: "key-op", insert: "*" },
  4: { pri: "4", alpha: "O", cls: "key-num", insert: "4" },
  5: { pri: "5", alpha: "P", cls: "key-num", insert: "5" },
  6: { pri: "6", alpha: "Q", cls: "key-num", insert: "6" },
  sub: { pri: "−", cls: "key-op", insert: "-" },
  1: { pri: "1", alpha: "R", cls: "key-num", insert: "1" },
  2: { pri: "2", alpha: "S", cls: "key-num", insert: "2" },
  3: { pri: "3", alpha: "T", cls: "key-num", insert: "3" },
  add: { pri: "+", sec: "store", cls: "key-op", insert: "+", secondAct: "mem" },
  xtheta: { pri: "x", sec: "list", alpha: "U", cls: "key-fn", insert: "X", secondAct: "list" },
  sto: { pri: "sto", sec: "recall", alpha: "V", cls: "key-fn", insert: "→", secondAct: "rcl" },
  0: { pri: "0", alpha: "W", cls: "key-num", insert: "0", alphaInsert: "W" },
  dot: { pri: ".", sec: "i", alpha: "X", cls: "key-num", insert: ".", secondInsert: "i" },
  neg: { pri: "(−)", sec: "ans", alpha: "Y", cls: "key-op", insert: "⁻", secondInsert: "Ans" },
  enter: { pri: "enter", sec: "again", alpha: "Z", cls: "key-op key-enter", act: "enter" },
  on: { pri: "power", sec: "off", cls: "key-fn", act: "on" },
  clear: { pri: "clear", cls: "key-fn", act: "clear" },
  up: { pri: "▲", act: "up" },
  down: { pri: "▼", act: "down" },
  left: { pri: "◀", act: "left" },
  right: { pri: "▶", act: "right" },
};

export const ROWS = [
  ["y=", "graph", "table", "mode"],
  ["2nd", "alpha", "menu", "del"],
  ["sin", "cos", "tan", "ln"],
  ["log", "sqrt", "sq", "caret"],
  ["lp", "rp", "pi", "div"],
  ["7", "8", "9", "mul"],
  ["4", "5", "6", "sub"],
  ["1", "2", "3", "add"],
  ["xtheta", "0", "dot", "neg"],
  ["sto", "clear", "on", "enter"],
];

export function buildKeypad(root, onKey) {
  root.innerHTML = "";
  ROWS.forEach((row) => {
    row.forEach((id) => {
      const def = KEYS[id];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `key ${def.cls || "key-fn"}`;
      btn.dataset.id = id;
      btn.innerHTML = `
        <span class="labs">
          <span class="sec">${def.sec || ""}</span>
          <span class="alph">${def.alpha || ""}</span>
        </span>
        <span class="pri">${escapeHtml(def.pri)}</span>
      `;
      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        onKey(id);
      });
      root.appendChild(btn);
    });
  });
}

export function bindArrows(root, onKey) {
  root.querySelectorAll("[data-id]").forEach((b) => {
    b.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      onKey(b.dataset.id);
    });
  });
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
