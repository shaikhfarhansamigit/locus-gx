export class CalcError extends Error {
  constructor(code, hint = "") {
    super(code);
    this.code = code;
    this.hint = hint;
  }
}

const FN_NAMES = [
  "sin⁻¹", "cos⁻¹", "tan⁻¹", "sinh⁻¹", "cosh⁻¹", "tanh⁻¹",
  "logBASE", "remainder", "randIntNoRep", "randInt", "randNorm", "randBin",
  "nDeriv", "fnInt", "solve", "iPart", "fPart", "round", "int",
  "abs", "min", "max", "lcm", "gcd", "conj", "real", "imag", "angle",
  "mean", "sum", "stdDev", "variance", "median", "dim", "Fill", "seq",
  "sin", "cos", "tan", "sinh", "cosh", "tanh", "log", "ln", "√", "³√",
  "not", "and", "or", "xor", "nCr", "nPr", "rand", "frac", "lcm", "gcd",
];

const FN_ALIAS = {
  "sin⁻¹": "asin", "cos⁻¹": "acos", "tan⁻¹": "atan",
  "sinh⁻¹": "asinh", "cosh⁻¹": "acosh", "tanh⁻¹": "atanh",
  "√": "sqrt", "³√": "cbrt", "ln": "ln", "log": "log10",
};

function isFnName(name) {
  return FN_NAMES.includes(name) || Object.values(FN_ALIAS).includes(name);
}

export function tokenize(src) {
  const s = String(src).replace(/−/g, "-").replace(/×/g, "*").replace(/÷/g, "/");
  const tokens = [];
  let i = 0;
  const peek = () => s[i];
  const names = [...FN_NAMES].sort((a, b) => b.length - a.length);

  while (i < s.length) {
    const c = peek();
    if (c === " " || c === "\t") { i++; continue; }
    if (s.startsWith("→", i)) { tokens.push({ t: "STORE" }); i++; continue; }
    if (s.startsWith("⁻¹", i)) { tokens.push({ t: "POST", op: "inv" }); i += 2; continue; }
    if (c === "²") { tokens.push({ t: "POST", op: "sq" }); i++; continue; }
    if (c === "³") { tokens.push({ t: "POST", op: "cu" }); i++; continue; }
    if (c === "!") { tokens.push({ t: "POST", op: "fact" }); i++; continue; }
    if (s.startsWith("≥", i) || s.startsWith(">=", i)) { tokens.push({ t: "OP", op: ">=", p: 1 }); i += s.startsWith("≥", i) ? 1 : 2; continue; }
    if (s.startsWith("≤", i) || s.startsWith("<=", i)) { tokens.push({ t: "OP", op: "<=", p: 1 }); i += s.startsWith("≤", i) ? 1 : 2; continue; }
    if (s.startsWith("≠", i) || s.startsWith("!=", i)) { tokens.push({ t: "OP", op: "!=", p: 1 }); i += s.startsWith("≠", i) ? 1 : 2; continue; }
    if (c === "=" && s[i + 1] !== "=") { tokens.push({ t: "OP", op: "==", p: 1 }); i++; continue; }
    if (c === ">") { tokens.push({ t: "OP", op: ">", p: 1 }); i++; continue; }
    if (c === "<") { tokens.push({ t: "OP", op: "<", p: 1 }); i++; continue; }
    if (c === "," ) { tokens.push({ t: "COMMA" }); i++; continue; }
    if (c === "(" || c === "{" || c === "[") { tokens.push({ t: "LP", ch: c }); i++; continue; }
    if (c === ")" || c === "}" || c === "]") { tokens.push({ t: "RP", ch: c }); i++; continue; }
    if ("+-*/^".includes(c)) { tokens.push({ t: "OP", op: c, p: c === "^" ? 4 : "+-".includes(c) ? 2 : 3 }); i++; continue; }
    if (c === "⁻") { tokens.push({ t: "NEG" }); i++; continue; }
    if (c === "π") { tokens.push({ t: "NUM", v: Math.PI }); i++; continue; }
    if (c === "θ") { tokens.push({ t: "ID", name: "θ" }); i++; continue; }
    if (c === "e" && (i + 1 >= s.length || !/[a-zA-Z]/.test(s[i + 1]))) {
      tokens.push({ t: "NUM", v: Math.E }); i++; continue;
    }
    if (/[0-9.]/.test(c)) {
      let n = "";
      while (i < s.length && /[0-9.]/.test(s[i])) n += s[i++];
      if (s[i] === "E" || s[i] === "e") {
        n += "e"; i++;
        if (s[i] === "+" || s[i] === "-") n += s[i++];
        while (i < s.length && /[0-9]/.test(s[i])) n += s[i++];
      }
      const v = Number(n);
      if (!Number.isFinite(v)) throw new CalcError("SYNTAX");
      tokens.push({ t: "NUM", v });
      continue;
    }
    let matched = false;
    for (const name of names) {
      if (s.startsWith(name, i) && !/[A-Za-z0-9]/.test(s[i + name.length] || "")) {
        tokens.push({ t: "FN", name: FN_ALIAS[name] || name });
        i += name.length;
        matched = true;
        break;
      }
    }
    if (matched) continue;
    if (/[A-Za-z]/.test(c)) {
      let name = "";
      while (i < s.length && /[A-Za-z0-9]/.test(s[i])) name += s[i++];
      if (name === "Ans") tokens.push({ t: "ID", name: "Ans" });
      else if (/^Y\d$/.test(name) || /^f([1-9]|10)$/.test(name)) tokens.push({ t: "FN", name });
      else if (/^L[1-6]$/.test(name)) tokens.push({ t: "ID", name });
      else if (name === "pi") tokens.push({ t: "NUM", v: Math.PI });
      else if (isFnName(name) || FN_ALIAS[name]) tokens.push({ t: "FN", name: FN_ALIAS[name] || name });
      else tokens.push({ t: "ID", name });
      continue;
    }
    throw new CalcError("SYNTAX");
  }
  return insertImpliedMul(tokens);
}

function insertImpliedMul(tokens) {
  const out = [];
  const valueEnd = (tok) => tok && (tok.t === "NUM" || tok.t === "ID" || tok.t === "RP" || tok.t === "POST");
  const valueStart = (tok) => tok && (tok.t === "NUM" || tok.t === "ID" || tok.t === "FN" || tok.t === "LP" || tok.t === "NEG");
  for (let i = 0; i < tokens.length; i++) {
    const a = out[out.length - 1];
    const b = tokens[i];
    if (a && b && valueEnd(a) && valueStart(b) && a.t !== "FN") {
      out.push({ t: "OP", op: "*", p: 3, implied: true });
    }
    if (a && a.t === "FN" && b.t !== "LP") {
      out.push({ t: "LP", ch: "(" });
      out.push(b);
      continue;
    }
    out.push(b);
  }
  return out;
}

class Parser {
  constructor(tokens) {
    this.tokens = tokens;
    this.i = 0;
  }
  peek() { return this.tokens[this.i]; }
  eat(t) {
    const tok = this.peek();
    if (!tok || (t && tok.t !== t)) throw new CalcError("SYNTAX");
    this.i++;
    return tok;
  }
  parse() { return this.parseStore(); }
  parseStore() {
    const left = this.parseCmp();
    if (this.peek()?.t === "STORE") {
      this.eat("STORE");
      const id = this.eat("ID");
      return { k: "store", id: id.name, expr: left };
    }
    return left;
  }
  parseCmp() {
    let left = this.parseAdd();
    while (this.peek()?.t === "OP" && ["==", "!=", ">", "<", ">=", "<="].includes(this.peek().op)) {
      const op = this.eat("OP").op;
      left = { k: "bin", op, a: left, b: this.parseAdd() };
    }
    return left;
  }
  parseAdd() {
    let left = this.parseMul();
    while (this.peek()?.t === "OP" && (this.peek().op === "+" || this.peek().op === "-")) {
      const op = this.eat("OP").op;
      left = { k: "bin", op, a: left, b: this.parseMul() };
    }
    return left;
  }
  parseMul() {
    let left = this.parseUnary();
    while (this.peek()?.t === "OP" && (this.peek().op === "*" || this.peek().op === "/")) {
      const op = this.eat("OP").op;
      left = { k: "bin", op, a: left, b: this.parseUnary() };
    }
    return left;
  }
  parsePow() {
    const left = this.parsePost();
    if (this.peek()?.t === "OP" && this.peek().op === "^") {
      this.eat("OP");
      return { k: "bin", op: "^", a: left, b: this.parseUnary() };
    }
    return left;
  }
  parseUnary() {
    if (this.peek()?.t === "NEG" || (this.peek()?.t === "OP" && this.peek().op === "-" && this.unaryMinusOk())) {
      this.i++;
      return { k: "neg", a: this.parseUnary() };
    }
    return this.parsePow();
  }
  unaryMinusOk() {
    const prev = this.tokens[this.i - 1];
    return !prev || prev.t === "OP" || prev.t === "LP" || prev.t === "COMMA" || prev.t === "STORE" || prev.t === "NEG";
  }
  parsePost() {
    let node = this.parsePrimary();
    while (this.peek()?.t === "POST") {
      node = { k: "post", op: this.eat("POST").op, a: node };
    }
    return node;
  }
  parsePrimary() {
    const tok = this.peek();
    if (!tok) throw new CalcError("SYNTAX");
    if (tok.t === "NUM") { this.i++; return { k: "num", v: tok.v }; }
    if (tok.t === "ID") { this.i++; return { k: "id", name: tok.name }; }
    if (tok.t === "FN") {
      const name = this.eat("FN").name;
      let args = [];
      if (this.peek()?.t === "LP") {
        this.eat("LP");
        if (this.peek()?.t !== "RP") {
          args.push(this.parseStore());
          while (this.peek()?.t === "COMMA") {
            this.eat("COMMA");
            args.push(this.parseStore());
          }
        }
        this.eat("RP");
      } else {
        args = [this.parseUnary()];
      }
      return { k: "call", name, args };
    }
    if (tok.t === "LP") {
      const ch = this.eat("LP").ch;
      if (ch === "{" || ch === "[") {
        const items = [];
        if (this.peek()?.t !== "RP") {
          items.push(this.parseStore());
          while (this.peek()?.t === "COMMA") {
            this.eat("COMMA");
            items.push(this.parseStore());
          }
        }
        this.eat("RP");
        return { k: "list", items };
      }
      const inner = this.parseStore();
      this.eat("RP");
      return inner;
    }
    throw new CalcError("SYNTAX");
  }
}

function reIm(v) {
  if (v && v.c) return v;
  return { re: Number(v), im: 0, c: false };
}

function asReal(v, mode) {
  const z = reIm(v);
  if (Math.abs(z.im) > 1e-12) {
    if (mode.complex === "REAL") throw new CalcError("NONREAL ANS");
    return z;
  }
  return z.re;
}

function binop(op, a, b, ctx) {
  const A = reIm(a);
  const B = reIm(b);
  const complex = ctx.mode.complex !== "REAL";
  const needC = Math.abs(A.im) > 1e-12 || Math.abs(B.im) > 1e-12;
  if (needC && !complex && !["==", "!=", ">", "<", ">=", "<="].includes(op)) {
    throw new CalcError("NONREAL ANS");
  }
  switch (op) {
    case "+": return pack(A.re + B.re, A.im + B.im);
    case "-": return pack(A.re - B.re, A.im - B.im);
    case "*": return pack(A.re * B.re - A.im * B.im, A.re * B.im + A.im * B.re);
    case "/": {
      const d = B.re * B.re + B.im * B.im;
      if (d === 0) throw new CalcError("DIVIDE BY 0");
      return pack((A.re * B.re + A.im * B.im) / d, (A.im * B.re - A.re * B.im) / d);
    }
    case "^": {
      if (Math.abs(A.im) < 1e-12 && Math.abs(B.im) < 1e-12) {
        if (A.re < 0 && Math.abs(B.re - Math.round(B.re)) > 1e-12 && !complex) throw new CalcError("NONREAL ANS");
        const r = A.re ** B.re;
        if (!Number.isFinite(r)) throw new CalcError("OVERFLOW");
        return r;
      }
      const mag = Math.hypot(A.re, A.im);
      const ang = Math.atan2(A.im, A.re);
      const ln = Math.log(mag);
      const re = Math.exp(B.re * ln - B.im * ang);
      const th = B.im * ln + B.re * ang;
      return pack(re * Math.cos(th), re * Math.sin(th));
    }
    case "==": return Number(near(A, B));
    case "!=": return Number(!near(A, B));
    case ">": return Number(asReal(A, ctx.mode) > asReal(B, ctx.mode));
    case "<": return Number(asReal(A, ctx.mode) < asReal(B, ctx.mode));
    case ">=": return Number(asReal(A, ctx.mode) >= asReal(B, ctx.mode));
    case "<=": return Number(asReal(A, ctx.mode) <= asReal(B, ctx.mode));
    default: throw new CalcError("SYNTAX");
  }
}

function near(A, B) {
  return Math.abs(A.re - B.re) < 1e-9 && Math.abs(A.im - B.im) < 1e-9;
}

function pack(re, im) {
  if (Math.abs(im) < 1e-12) return re;
  return { re, im, c: true };
}

function factorial(n) {
  if (Math.abs(n - Math.round(n)) > 1e-9 || n < 0) throw new CalcError("DOMAIN");
  n = Math.round(n);
  if (n > 170) throw new CalcError("OVERFLOW");
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

function nCr(n, r) {
  n = Math.round(asNum(n)); r = Math.round(asNum(r));
  if (r < 0 || n < 0 || r > n) throw new CalcError("DOMAIN");
  return factorial(n) / (factorial(r) * factorial(n - r));
}

function nPr(n, r) {
  n = Math.round(asNum(n)); r = Math.round(asNum(r));
  if (r < 0 || n < 0 || r > n) throw new CalcError("DOMAIN");
  return factorial(n) / factorial(n - r);
}

function asNum(v) {
  const z = reIm(v);
  if (Math.abs(z.im) > 1e-12) throw new CalcError("DATA TYPE");
  return z.re;
}

function gcd(a, b) {
  a = Math.abs(Math.round(asNum(a))); b = Math.abs(Math.round(asNum(b)));
  while (b) { const t = b; b = a % b; a = t; }
  return a;
}

function toRad(x, mode) {
  return mode.angle === "DEGREE" ? (x * Math.PI) / 180 : x;
}
function fromRad(x, mode) {
  return mode.angle === "DEGREE" ? (x * 180) / Math.PI : x;
}

function callFn(name, args, ctx) {
  const n = (i, d) => (args[i] === undefined ? d : asNum(args[i]));
  const trig = (fn) => fn(toRad(n(0), ctx.mode));
  const atrig = (fn) => fromRad(fn(n(0)), ctx.mode);
  switch (name) {
    case "sin": return trig(Math.sin);
    case "cos": return trig(Math.cos);
    case "tan": return trig(Math.tan);
    case "asin": if (Math.abs(n(0)) > 1) throw new CalcError("DOMAIN"); return atrig(Math.asin);
    case "acos": if (Math.abs(n(0)) > 1) throw new CalcError("DOMAIN"); return atrig(Math.acos);
    case "atan": return atrig(Math.atan);
    case "sinh": return Math.sinh(n(0));
    case "cosh": return Math.cosh(n(0));
    case "tanh": return Math.tanh(n(0));
    case "asinh": return Math.asinh(n(0));
    case "acosh": return Math.acosh(n(0));
    case "atanh": return Math.atanh(n(0));
    case "log10": if (n(0) <= 0) throw new CalcError("DOMAIN"); return Math.log10(n(0));
    case "ln": if (n(0) <= 0) throw new CalcError("DOMAIN"); return Math.log(n(0));
    case "logBASE": if (n(0) <= 0 || n(1) <= 0 || n(1) === 1) throw new CalcError("DOMAIN"); return Math.log(n(0)) / Math.log(n(1));
    case "sqrt": if (n(0) < 0 && ctx.mode.complex === "REAL") throw new CalcError("NONREAL ANS"); return n(0) < 0 ? pack(0, Math.sqrt(-n(0))) : Math.sqrt(n(0));
    case "cbrt": return Math.cbrt(n(0));
    case "abs": { const z = reIm(args[0]); return Math.hypot(z.re, z.im); }
    case "round": return Math.round(n(0) * 10 ** (n(1, 0))) / 10 ** (n(1, 0));
    case "iPart": return Math.trunc(n(0));
    case "int": return Math.floor(n(0));
    case "fPart": { const x = n(0); return x - Math.trunc(x); }
    case "min": return Math.min(...args.map(asNum));
    case "max": return Math.max(...args.map(asNum));
    case "lcm": return Math.abs(Math.round(n(0) * n(1))) / gcd(n(0), n(1)) || 0;
    case "gcd": return gcd(n(0), n(1));
    case "remainder": return n(0) % n(1);
    case "nCr": return nCr(n(0), n(1));
    case "nPr": return nPr(n(0), n(1));
    case "rand": return ctx.rand();
    case "randInt": {
      const a = Math.round(n(0)), b = Math.round(n(1));
      return a + Math.floor(ctx.rand() * (b - a + 1));
    }
    case "not": return Number(!n(0));
    case "and": return Number(n(0) && n(1));
    case "or": return Number(n(0) || n(1));
    case "xor": return Number(Boolean(n(0)) !== Boolean(n(1)));
    case "conj": { const z = reIm(args[0]); return pack(z.re, -z.im); }
    case "real": return reIm(args[0]).re;
    case "imag": return reIm(args[0]).im;
    case "angle": return fromRad(Math.atan2(reIm(args[0]).im, reIm(args[0]).re), ctx.mode);
    case "frac": return toFrac(n(0));
    default:
      if (/^Y\d$/.test(name) || /^f([1-9]|10)$/.test(name)) {
        const idx = name[0] === "f"
          ? Number(name.slice(1)) - 1
          : (Number(name.slice(1)) === 0 ? 9 : Number(name.slice(1)) - 1);
        const expr = ctx.yFns[idx];
        if (!expr) return 0;
        const prev = ctx.vars.X;
        ctx.vars.X = n(0);
        try { return evaluate(expr, ctx); }
        finally { ctx.vars.X = prev; }
      }
      throw new CalcError("SYNTAX");
  }
}

export function toFrac(x, maxDen = 10000) {
  if (!Number.isFinite(x)) throw new CalcError("DOMAIN");
  const sign = x < 0 ? -1 : 1;
  x = Math.abs(x);
  let h1 = 1, h0 = 0, k1 = 0, k0 = 1, b = x;
  for (let i = 0; i < 20; i++) {
    const a = Math.floor(b);
    const h2 = a * h1 + h0;
    const k2 = a * k1 + k0;
    if (k2 > maxDen) break;
    h0 = h1; k0 = k1; h1 = h2; k1 = k2;
    const frac = b - a;
    if (frac < 1e-12) break;
    b = 1 / frac;
  }
  return { frac: true, n: sign * h1, d: k1 || 1 };
}

function evalAst(node, ctx) {
  switch (node.k) {
    case "num": return node.v;
    case "id": {
      if (node.name === "Ans") return ctx.ans;
      if (Object.prototype.hasOwnProperty.call(ctx.lists, node.name)) return ctx.lists[node.name];
      if (node.name in ctx.vars) return ctx.vars[node.name];
      if (/^[A-Z]$/.test(node.name) || node.name === "θ") return ctx.vars[node.name] ?? 0;
      throw new CalcError("UNDEFINED");
    }
    case "list": return node.items.map((it) => evalAst(it, ctx));
    case "neg": return binop("*", -1, evalAst(node.a, ctx), ctx);
    case "post": {
      const v = evalAst(node.a, ctx);
      if (node.op === "sq") return binop("^", v, 2, ctx);
      if (node.op === "cu") return binop("^", v, 3, ctx);
      if (node.op === "inv") return binop("/", 1, v, ctx);
      if (node.op === "fact") return factorial(asNum(v));
      throw new CalcError("SYNTAX");
    }
    case "bin": return binop(node.op, evalAst(node.a, ctx), evalAst(node.b, ctx), ctx);
    case "call": {
      if (node.name === "nDeriv") {
        const [fx, , val] = node.args;
        const x = asNum(evalAst(val, ctx));
        const h = node.args[3] ? asNum(evalAst(node.args[3], ctx)) : 1e-4;
        const prev = ctx.vars.X;
        ctx.vars.X = x + h; const f1 = asNum(evalAst(fx, ctx));
        ctx.vars.X = x - h; const f0 = asNum(evalAst(fx, ctx));
        ctx.vars.X = prev;
        return (f1 - f0) / (2 * h);
      }
      if (node.name === "fnInt") {
        const [fx, , aN, bN] = node.args;
        const a = asNum(evalAst(aN, ctx)), b = asNum(evalAst(bN, ctx));
        const n = 64;
        const h = (b - a) / n;
        const prev = ctx.vars.X;
        let s = 0;
        for (let i = 0; i <= n; i++) {
          ctx.vars.X = a + i * h;
          const y = asNum(evalAst(fx, ctx));
          s += (i === 0 || i === n) ? y : (i % 2 ? 4 : 2) * y;
        }
        ctx.vars.X = prev;
        return (h / 3) * s;
      }
      return callFn(node.name, node.args.map((a) => evalAst(a, ctx)), ctx);
    }
    case "store": {
      const v = evalAst(node.expr, ctx);
      if (Object.prototype.hasOwnProperty.call(ctx.lists, node.id)) {
        ctx.lists[node.id] = Array.isArray(v) ? v : [v];
      } else {
        ctx.vars[node.id] = v;
      }
      return v;
    }
    default: throw new CalcError("SYNTAX");
  }
}

export function evaluate(input, ctx) {
  const tokens = tokenize(input);
  if (!tokens.length) throw new CalcError("SYNTAX");
  const parser = new Parser(tokens);
  const ast = parser.parse();
  if (parser.i < tokens.length) throw new CalcError("SYNTAX");
  return evalAst(ast, ctx);
}

export function formatValue(v, mode) {
  if (v && v.frac) {
    if (v.d === 1) return formatNumber(v.n, mode);
    return `${v.n}/${v.d}`;
  }
  if (Array.isArray(v)) return `{${v.map((x) => formatValue(x, mode)).join(" ")}}`;
  if (v && v.c) {
    const im = formatNumber(v.im, mode);
    const re = formatNumber(v.re, mode);
    const sign = v.im < 0 ? "-" : "+";
    return `${re}${sign}${im.replace("-", "")}i`;
  }
  return formatNumber(Number(v), mode);
}

export function formatNumber(n, mode) {
  if (!Number.isFinite(n)) throw new CalcError("OVERFLOW");
  if (Math.abs(n) < 1e-14) n = 0;
  const digits = mode.float === "FLOAT" ? 9 : Number(mode.float);
  const abs = Math.abs(n);
  let useSci = mode.numeric === "SCI" || (mode.numeric === "NORMAL" && (abs >= 1e10 || (abs > 0 && abs < 1e-3)));
  if (mode.numeric === "ENG") {
    if (n === 0) return "0";
    const exp = Math.floor(Math.log10(abs));
    const eng = Math.floor(exp / 3) * 3;
    const mant = n / 10 ** eng;
    return `${trimNum(mant, digits)}ᴇ${eng}`;
  }
  if (useSci) {
    if (n === 0) return "0";
    const exp = Math.floor(Math.log10(abs));
    const mant = n / 10 ** exp;
    return `${trimNum(mant, digits)}ᴇ${exp}`;
  }
  if (mode.float !== "FLOAT") return n.toFixed(digits);
  return trimNum(n, 10);
}

function trimNum(n, sig) {
  if (n === 0) return "0";
  let s = n.toPrecision(sig);
  if (s.includes("e")) return s.replace("e+", "ᴇ").replace("e-", "ᴇ-");
  if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
  return s;
}

export function evalY(expr, x, ctx) {
  if (!expr || !String(expr).trim()) return null;
  const prev = ctx.vars.X;
  ctx.vars.X = x;
  try {
    const v = evaluate(expr, ctx);
    const r = asNum(v);
    return Number.isFinite(r) ? r : null;
  } catch {
    return null;
  } finally {
    ctx.vars.X = prev;
  }
}

export function stats1(list) {
  const xs = list.map(Number).filter(Number.isFinite);
  if (!xs.length) throw new CalcError("STAT");
  const n = xs.length;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const sxx = xs.reduce((a, b) => a + (b - mean) ** 2, 0);
  const sorted = [...xs].sort((a, b) => a - b);
  const q = (p) => {
    const i = (n - 1) * p;
    const lo = Math.floor(i);
    return sorted[lo] + (sorted[Math.ceil(i)] - sorted[lo]) * (i - lo);
  };
  return {
    n, mean, sum: xs.reduce((a, b) => a + b, 0), sumSq: xs.reduce((a, b) => a + b * b, 0),
    sx: Math.sqrt(sxx / (n - 1 || 1)), σx: Math.sqrt(sxx / n),
    min: sorted[0], q1: q(0.25), med: q(0.5), q3: q(0.75), max: sorted[n - 1],
  };
}

export function linReg(xs, ys) {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) throw new CalcError("STAT");
  const mx = xs.slice(0, n).reduce((a, b) => a + b, 0) / n;
  const my = ys.slice(0, n).reduce((a, b) => a + b, 0) / n;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    dx += (xs[i] - mx) ** 2;
    dy += (ys[i] - my) ** 2;
  }
  const b = num / dx;
  const a = my - b * mx;
  const r = num / Math.sqrt(dx * dy);
  return { a, b, r };
}

export function polyReg(xs, ys, deg) {
  const n = Math.min(xs.length, ys.length);
  const m = deg + 1;
  if (n < m) throw new CalcError("STAT");
  const A = Array.from({ length: m }, () => Array(m + 1).fill(0));
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < m; j++) {
      let s = 0;
      for (let k = 0; k < n; k++) s += xs[k] ** (i + j);
      A[i][j] = s;
    }
    let s = 0;
    for (let k = 0; k < n; k++) s += ys[k] * xs[k] ** i;
    A[i][m] = s;
  }
  for (let i = 0; i < m; i++) {
    let piv = i;
    for (let r = i + 1; r < m; r++) if (Math.abs(A[r][i]) > Math.abs(A[piv][i])) piv = r;
    [A[i], A[piv]] = [A[piv], A[i]];
    const d = A[i][i];
    if (Math.abs(d) < 1e-12) throw new CalcError("SINGULAR");
    for (let j = i; j <= m; j++) A[i][j] /= d;
    for (let r = 0; r < m; r++) if (r !== i) {
      const f = A[r][i];
      for (let j = i; j <= m; j++) A[r][j] -= f * A[i][j];
    }
  }
  return A.map((row) => row[m]);
}

export function normalCdf(x) {
  return 0.5 * (1 + erf(x / Math.SQRT2));
}

function erf(x) {
  const s = x < 0 ? -1 : 1;
  x = Math.abs(x);
  const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741, a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
  const t = 1 / (1 + p * x);
  return s * (1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x));
}

export function invNorm(p) {
  if (p <= 0 || p >= 1) throw new CalcError("DOMAIN");
  const a = [ -3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577509590705e+02, -3.066479806614716e+01, 2.506628277459239e+00 ];
  const b = [ -5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068071649766e+01 ];
  const c = [ -7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00 ];
  const d = [ 7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00 ];
  const plow = 0.02425, phigh = 1 - plow;
  let q, r;
  if (p < plow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
  }
  if (phigh < p) {
    q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
  }
  q = p - 0.5; r = q * q;
  return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5]) * q / (((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);
}
