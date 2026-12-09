/**
 * The toolkit's Excel workbooks, styled like the site and built to be kept up
 * to date: yellow cells are the client's to change, everything else is a live
 * formula. Loaded only when someone presses "Download Excel".
 */
import writeExcelFile from "write-excel-file/browser";
import dataValidation from "@onparallel/write-excel-file-data-validation";
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import { download } from "~/lib/toolkit";

// –– The site's palette and type, as far as Excel can follow it ––
const C = {
  ink: "#17130F", soft: "#423A31", muted: "#645A4D",
  gold: "#8A6220", goldSoft: "#F5E8CE",
  cream: "#EFE8DA", rule: "#E2D7C2", ruleStrong: "#CBBB9C",
  input: "#FBF3D2",
  green: "#27611D", greenSoft: "#E4F3DC",
  pink: "#8E4450", pinkSoft: "#F3DAD5",
};
const SERIF = "Georgia"; // closest everyday stand-in for the site's Fraunces
const SANS = "Arial";
const RAND = '"R" #,##0;-"R" #,##0;"–"';
const PCT = '0%;-0%;"–"';

type Cell = Record<string, any> | null;
type Row = Cell[];

const col = (n: number) => {
  let s = "";
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};
const pad = (row: Row, width: number) => [...row, ...Array(Math.max(0, width - row.length)).fill(null)];
const span = (cell: Cell, n: number): Row => [{ ...cell, columnSpan: n }, ...Array(n - 1).fill(null)];
const quote = (sheet: string) => `'${sheet.replace(/'/g, "''")}'`;

// –– Cell styles ––
const title = (v: string): Cell => ({ value: v, fontFamily: SERIF, fontSize: 22, textColor: C.ink, height: 34, alignVertical: "center" });
const sub = (v: string): Cell => ({ value: v, textColor: C.muted, fontSize: 9.5 });
const eyebrow = (v: string): Cell => ({ value: v.toUpperCase(), fontWeight: "bold", fontSize: 8.5, textColor: C.gold, height: 22, alignVertical: "bottom" });
const note = (v: string): Cell => ({ value: v, textColor: C.muted, fontSize: 9.5, fontStyle: "italic", wrap: true, alignVertical: "top" });
const th = (v: string, align = "right"): Cell => ({
  value: v, fontWeight: "bold", fontSize: 8.5, textColor: C.soft, backgroundColor: C.cream, align, wrap: true, alignVertical: "center",
  bottomBorderStyle: "thin", bottomBorderColor: C.ink, topBorderStyle: "thin", topBorderColor: C.ink, height: 28,
});
const groupRow = (v: string, width: number): Row =>
  pad([{ value: v.toUpperCase(), fontWeight: "bold", fontSize: 8.5, textColor: C.gold, height: 20, alignVertical: "bottom", bottomBorderStyle: "thin", bottomBorderColor: C.ruleStrong }], width).map((c, i) =>
    i === 0 ? c : { value: "", bottomBorderStyle: "thin", bottomBorderColor: C.ruleStrong },
  );
const inputBox = { backgroundColor: C.input, borderStyle: "thin", borderColor: C.rule };
const inputMoney = (v: number | null): Cell => ({ type: Number, ...(v === null ? {} : { value: Math.round(v) }), format: RAND, ...inputBox });
const inputNum = (v: number | null, format = "#,##0"): Cell => ({ type: Number, ...(v === null ? {} : { value: v }), format, ...inputBox });
const inputText = (v: string, extra: object = {}): Cell => ({ value: v, ...inputBox, ...extra });
const f = (formula: string, format = RAND, extra: object = {}): Cell => ({ value: formula, type: "Formula", format, ...extra });
const subtotal = { fontWeight: "bold", topBorderStyle: "thin", topBorderColor: C.ruleStrong };
const keyRow = { fontWeight: "bold", backgroundColor: C.goldSoft, topBorderStyle: "thin", topBorderColor: C.ink, bottomBorderStyle: "thin", bottomBorderColor: C.ink };
const label = (v: string, extra: object = {}): Cell => ({ value: v, ...extra });

const tileLabel = (v: string): Cell => ({ value: v, indent: 1, align: "left", fontSize: 8.5, fontWeight: "bold", textColor: C.muted, backgroundColor: C.cream, wrap: true, alignVertical: "top", topBorderStyle: "thin", topBorderColor: C.ink });
const tileValue = (formula: string, format = RAND): Cell => ({ value: formula, type: "Formula", format, indent: 1, align: "left", fontFamily: SERIF, fontSize: 15, textColor: C.ink, backgroundColor: C.cream, height: 30, alignVertical: "center", bottomBorderStyle: "thin", bottomBorderColor: C.ink });

const range = (r1: number, c1: number, r2: number, c2: number) => ({ from: { row: r1, column: c1 }, to: { row: r2, column: c2 } });
const negRed = (r1: number, c1: number, r2: number, c2: number) => ({ cellRange: range(r1, c1, r2, c2), condition: { operator: "<", value: 0 }, style: { textColor: C.pink } });
const posGreen = (r1: number, c1: number, r2: number, c2: number) => ({ cellRange: range(r1, c1, r2, c2), condition: { operator: ">", value: 0 }, style: { textColor: C.green } });

/** A sheet built row by row, so formulas can point at rows by number. */
class Sheet {
  rows: Row[] = [];
  constructor(public width: number) {}
  add(row: Row = []) {
    this.rows.push(pad(row, this.width));
    return this.rows.length;
  }
  set(r: number, row: Row) {
    this.rows[r - 1] = pad(row, this.width);
  }
}

/**
 * Excel is stricter than LibreOffice or Google Sheets about the order of
 * things inside a sheet, and offers to "repair" a file that's out of order.
 * Put every sheet into the order Excel's own files use before downloading.
 */
function excelSafe(xml: string) {
  const cf = xml.match(/<conditionalFormatting\b[\s\S]*?<\/conditionalFormatting>/g) ?? [];
  const dv = xml.match(/<dataValidations\b[\s\S]*?<\/dataValidations>/g) ?? [];
  let out = xml.replace(/<conditionalFormatting\b[\s\S]*?<\/conditionalFormatting>/g, "").replace(/<dataValidations\b[\s\S]*?<\/dataValidations>/g, "");
  const block = cf.join("") + dv.join("");
  if (block) {
    const at = ["<hyperlinks", "<printOptions", "<pageMargins", "<pageSetup", "</worksheet>"].map((t) => out.indexOf(t)).find((i) => i >= 0)!;
    out = out.slice(0, at) + block + out.slice(at);
  }
  // A frozen first column only, or frozen top rows only, as Excel writes them.
  return out.replace(/<pane\b([^>]*)\/>/g, (_, attrs: string) => {
    let a = attrs;
    const x = Number(a.match(/xSplit="(\d+)"/)?.[1] ?? 0);
    const y = Number(a.match(/ySplit="(\d+)"/)?.[1] ?? 0);
    if (!x) a = a.replace(/\s*xSplit="\d+"/, "");
    if (!y) a = a.replace(/\s*ySplit="\d+"/, "");
    const pane = x && y ? "bottomRight" : x ? "topRight" : "bottomLeft";
    a = a.replace(/activePane="\w+"/, `activePane="${pane}"`);
    return `<pane${a}/><selection pane="${pane}"/>`;
  });
}

async function save(book: { toBlob: () => Promise<Blob> }, filename: string) {
  const files = unzipSync(new Uint8Array(await (await book.toBlob()).arrayBuffer()));
  for (const name of Object.keys(files)) {
    if (/^xl\/worksheets\/sheet\d+\.xml$/.test(name)) files[name] = strToU8(excelSafe(strFromU8(files[name])));
  }
  // Highlight styles carry only colour and weight, the way Excel writes them.
  if (files["xl/styles.xml"]) {
    files["xl/styles.xml"] = strToU8(
      strFromU8(files["xl/styles.xml"]).replace(/<dxfs\b[\s\S]*?<\/dxfs>/, (m) => m.replace(/<family val="\d+"\/>|<scheme val="\w+"\/>/g, "")),
    );
  }
  const zipped = zipSync(files, { level: 6 });
  download(filename, zipped as unknown as string, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}

const stamp = () => new Date().toLocaleDateString("en-ZA", { day: "numeric", month: "long", year: "numeric" });

function startHere(heading: string, steps: string[], key: [Cell, string][]) {
  const s = new Sheet(3);
  s.add([null, title(heading)]);
  s.add([null, sub(`From Carla le Roux's coaching toolkit · downloaded ${stamp()}`)]);
  s.add();
  s.add([null, eyebrow("How to use it")]);
  steps.forEach((t, i) => s.add([{ value: `${i + 1}`, fontFamily: SERIF, fontSize: 13, textColor: C.gold, align: "right", alignVertical: "top" }, { value: t, wrap: true, alignVertical: "top", height: 30 }]));
  s.add();
  s.add([null, eyebrow("Colour key")]);
  key.forEach(([cell, t]) => s.add([null, { ...cell, value: t }]));
  s.add();
  s.add([null, sub("Questions? hello@carlaleroux.com · carlaleroux.com/toolkit")]);
  return { sheet: "Start here", data: s.rows, columns: [{ width: 4 }, { width: 92 }, { width: 4 }], showGridLines: false };
}

// ––––––––––––––––––––––––– 12-month cashflow –––––––––––––––––––––––––

export type CashflowCase = {
  name: string;
  months: string[]; // 12 labels, "Jan 27"…
  opening: number;
  streams: { name: string; unit: string; price: number; directPct: number; units: number[] }[];
  overheads: { name: string; v: number[] }[];
  onceOff: { name: string; v: number[] }[];
  funding: { name: string; v: number[] }[];
};

export async function cashflowWorkbook(cases: CashflowCase[], filename: string) {
  const W = 14; // A label, B–M months, N total
  const M1 = 2, M12 = 13, TOT = 14;
  const used = new Set(["start here", "overview"]);
  const sheetName = (name: string) => {
    const base = (name || "Untitled").replace(/[\[\]:*?/\\]/g, " ").trim().slice(0, 28) || "Untitled";
    let n = base, i = 2;
    while (used.has(n.toLowerCase())) n = `${base.slice(0, 25)} (${i++})`;
    used.add(n.toLowerCase());
    return n;
  };

  const caseSheets: any[] = [];
  const refs: { sheet: string; c: CashflowCase; cells: Record<string, string> }[] = [];

  for (const c of cases) {
    const name = sheetName(c.name);
    const s = new Sheet(W);
    const cf: any[] = [];
    const months = (fn: (x: string, i: number) => Cell) => c.months.map((_, i) => fn(col(M1 + i), i));
    const rowSum = (r: number, extra: object = {}) => f(`SUM(${col(M1)}${r}:${col(M12)}${r})`, RAND, extra);

    s.add(span(title(c.name || "Untitled"), 6));
    s.add(span(sub(`12-month cashflow, ${c.months[0]} to ${c.months[11]} · Carla le Roux · Coaching · downloaded ${stamp()}`), 8));
    s.add();

    // At a glance (filled in once the rows below exist)
    s.add([eyebrow("At a glance")]);
    const tileL = s.add();
    const tileV = s.add();
    s.add();

    // Assumptions
    s.add([eyebrow("Your assumptions")]);
    s.set(s.add(), span(note("Yellow cells are yours to change: here, in the plan and in the actuals. Everything else is worked out for you."), 8));
    s.add([th("Revenue stream", "left"), th("Unit"), th("Price per unit"), th("Direct cost, % of revenue")]);
    const streamRow: number[] = [];
    c.streams.forEach((st) =>
      streamRow.push(s.add([inputText(st.name || "Revenue stream"), inputText(st.unit || "sale", { align: "right" }), inputMoney(st.price), inputNum(st.directPct / 100, "0%")])),
    );
    const cashRow = s.add([label("Cash in the bank on day one", { fontWeight: "bold" }), null, inputMoney(c.opening)]);
    const CASH = `$C$${cashRow}`;
    s.add();

    // The plan
    s.add([eyebrow("The plan, month by month")]);
    const hdr = s.add([th("Rand", "left"), ...c.months.map((m) => th(m)), th("Total")]);
    s.add(groupRow("Revenue", W));
    const unitRows: number[] = [];
    const revRows: number[] = [];
    c.streams.forEach((st, k) => {
      const whole = st.units.every((u) => Number.isInteger(u));
      const fmt = whole ? "#,##0" : "#,##0.0";
      const u = s.add([label(`${st.name || "Revenue stream"} · ${st.unit || "sales"}`, { indent: 1, textColor: C.soft }), ...st.units.map((x) => inputNum(x, fmt))]);
      s.rows[u - 1][TOT - 1] = f(`SUM(${col(M1)}${u}:${col(M12)}${u})`, fmt, { textColor: C.soft });
      unitRows.push(u);
      const r = s.add([label(`${st.name || "Revenue stream"} · revenue`, { indent: 1 }), ...months((x) => f(`${x}${u}*$C$${streamRow[k]}`))]);
      s.rows[r - 1][TOT - 1] = rowSum(r);
      revRows.push(r);
    });
    const plus = (rows: number[], x: string) => (rows.length ? rows.map((r) => `${x}${r}`).join("+") : "0");
    const totRev = s.add([label("Total revenue", subtotal), ...months((x) => f(plus(revRows, x), RAND, subtotal))]);
    s.rows[totRev - 1][TOT - 1] = rowSum(totRev, subtotal);
    const direct = s.add([label("Direct costs", { indent: 1 }), ...months((x) => f(revRows.length ? revRows.map((r, k) => `${x}${r}*$D$${streamRow[k]}`).join("+") : "0"))]);
    s.rows[direct - 1][TOT - 1] = rowSum(direct);
    const gross = s.add([label("Gross profit", subtotal), ...months((x) => f(`${x}${totRev}-${x}${direct}`, RAND, subtotal))]);
    s.rows[gross - 1][TOT - 1] = rowSum(gross, subtotal);
    const margin = s.add([label("Gross margin", { indent: 1, textColor: C.muted }), ...months((x) => f(`IFERROR(${x}${gross}/${x}${totRev},"")`, PCT, { textColor: C.muted }))]);
    s.rows[margin - 1][TOT - 1] = f(`IFERROR(${col(TOT)}${gross}/${col(TOT)}${totRev},"")`, PCT, { textColor: C.muted });

    const inputLines = (heading: string, lines: { name: string; v: number[] }[], spare: string) => {
      s.add(groupRow(heading, W));
      const rows = [...lines, { name: "", v: Array(12).fill(null) }].map((l) => {
        const name = l.name ? inputText(l.name) : inputText(spare, { textColor: C.muted, fontStyle: "italic" });
        const r = s.add([name, ...l.v.map((v) => inputMoney(v === null ? null : v || 0))]);
        s.rows[r - 1][TOT - 1] = rowSum(r);
        return r;
      });
      return [rows[0], rows[rows.length - 1]] as const;
    };
    const [oh1, ohN] = inputLines("Overheads", c.overheads, "Add one here");
    const totOh = s.add([label("Total overheads", subtotal), ...months((x) => f(`SUM(${x}${oh1}:${x}${ohN})`, RAND, subtotal))]);
    s.rows[totOh - 1][TOT - 1] = rowSum(totOh, subtotal);
    const op = s.add([label("Operating profit", keyRow), ...months((x) => f(`${x}${gross}-${x}${totOh}`, RAND, keyRow))]);
    s.rows[op - 1][TOT - 1] = rowSum(op, keyRow);

    const [oo1, ooN] = inputLines("Once-off costs", c.onceOff, "Add one here");
    const [fu1, fuN] = inputLines("Funding in", c.funding, "Add funding here");
    const net = s.add([label("Net cash flow", subtotal), ...months((x) => f(`${x}${op}-SUM(${x}${oo1}:${x}${ooN})+SUM(${x}${fu1}:${x}${fuN})`, RAND, subtotal))]);
    s.rows[net - 1][TOT - 1] = rowSum(net, subtotal);

    s.add(groupRow("Bank", W));
    const openR = s.rows.length + 1;
    const closeR = openR + 1;
    s.add([label("Opening balance", { indent: 1 }), ...months((x, i) => f(i === 0 ? CASH : `${col(M1 + i - 1)}${closeR}`))]);
    s.add([label("Closing balance", keyRow), ...months((x) => f(`${x}${openR}+${x}${net}`, RAND, keyRow))]);
    s.rows[closeR - 1][TOT - 1] = f(`${col(M12)}${closeR}`, RAND, keyRow);
    const noFund = s.add([label("Bank if no funding came in", { indent: 1, textColor: C.muted }), ...months((x) => f(`${CASH}+SUM($${col(M1)}$${op}:${x}${op})-SUM($${col(M1)}$${oo1}:${x}$${ooN})`, RAND, { textColor: C.muted }))]);
    const be = s.add([label("Profitable every month from here", { indent: 1, textColor: C.muted }), ...months((x) => f(`IF(AND(${x}${totRev}>0,COUNTIF(${x}${op}:$${col(M12)}$${op},"<0")=0),"✓","")`, "@", { align: "right", textColor: C.green, fontWeight: "bold" }))]);
    const planEnd = be;
    s.add();

    // What actually happened
    s.add([eyebrow("What actually happened")]);
    s.set(s.add(), span(note("Fill in each month as it closes, from the bank statement or the books. The rows under “Against the plan” show where you're ahead or behind."), 10));
    const ahdr = s.add([th("Rand", "left"), ...c.months.map((m) => th(m)), th("To date")]);
    s.add(groupRow("Revenue", W));
    const aRev = c.streams.map((st) => s.add([label(st.name || "Revenue stream", { indent: 1 }), ...months(() => inputMoney(null))]));
    const aTot = s.add();
    s.add(groupRow("Costs", W));
    const aDir = s.add([label("Direct costs", { indent: 1 }), ...months(() => inputMoney(null))]);
    const aOh = s.add([label("Overheads, total", { indent: 1 }), ...months(() => inputMoney(null))]);
    const aOp = s.add();
    s.add(groupRow("Cash", W));
    const aOo = s.add([label("Once-off costs", { indent: 1 }), ...months(() => inputMoney(null))]);
    const aFu = s.add([label("Funding in", { indent: 1 }), ...months(() => inputMoney(null))]);
    const aNet = s.add();
    const aBank = s.add();
    const filled = (x: string) => `COUNT(${[...aRev, aDir, aOh, aOo, aFu].map((r) => `${x}${r}`).join(",")})>0`;
    [...aRev, aDir, aOh, aOo, aFu].forEach((r) => (s.rows[r - 1][TOT - 1] = rowSum(r)));
    s.set(aTot, [label("Total revenue", subtotal), ...months((x) => f(`IF(${filled(x)},${aRev.length ? `SUM(${aRev.map((r) => `${x}${r}`).join(",")})` : 0},"")`, RAND, subtotal)), rowSum(aTot, subtotal)]);
    s.set(aOp, [label("Operating profit", keyRow), ...months((x) => f(`IF(${filled(x)},N(${x}${aTot})-N(${x}${aDir})-N(${x}${aOh}),"")`, RAND, keyRow)), rowSum(aOp, keyRow)]);
    s.set(aNet, [label("Net cash flow", subtotal), ...months((x) => f(`IF(${filled(x)},N(${x}${aOp})-N(${x}${aOo})+N(${x}${aFu}),"")`, RAND, subtotal)), rowSum(aNet, subtotal)]);
    s.set(aBank, [label("Bank balance", keyRow), ...months((x) => f(`IF(${filled(x)},${CASH}+SUM($${col(M1)}$${aNet}:${x}${aNet}),"")`, RAND, keyRow))]);
    const lastOf = (r: number) => `IF(COUNT(${col(M1)}${r}:${col(M12)}${r})=0,"",INDEX(${col(M1)}${r}:${col(M12)}${r},MATCH(9.99E+307,${col(M1)}${r}:${col(M12)}${r})))`;
    s.rows[aBank - 1][TOT - 1] = f(lastOf(aBank), RAND, keyRow);

    s.add(groupRow("Against the plan", W));
    const vRev = s.add([label("Revenue", { indent: 1 }), ...months((x) => f(`IF(${x}${aTot}="","",${x}${aTot}-${x}${totRev})`))]);
    s.rows[vRev - 1][TOT - 1] = rowSum(vRev, { fontWeight: "bold" });
    const vOp = s.add([label("Operating profit", { indent: 1 }), ...months((x) => f(`IF(${x}${aOp}="","",${x}${aOp}-${x}${op})`))]);
    s.rows[vOp - 1][TOT - 1] = rowSum(vOp, { fontWeight: "bold" });
    const vBank = s.add([label("Bank balance", { indent: 1 }), ...months((x) => f(`IF(${x}${aBank}="","",${x}${aBank}-${x}${closeR})`))]);
    s.rows[vBank - 1][TOT - 1] = f(lastOf(vBank), RAND, { fontWeight: "bold" });

    // Tiles
    const tiles: [string, string, string][] = [
      ["Revenue, 12 months", `${col(TOT)}${totRev}`, RAND],
      ["Gross margin", `IFERROR(${col(TOT)}${gross}/${col(TOT)}${totRev},"")`, PCT],
      ["Operating profit, 12 months", `${col(TOT)}${op}`, RAND],
      ["Profit in month 12", `${col(M12)}${op}`, RAND],
      ["Cash you need to put in", `MAX(0,-MIN(${col(M1)}${noFund}:${col(M12)}${noFund}))`, RAND],
      ["Breaks even", `IFERROR(INDEX(${col(M1)}${hdr}:${col(M12)}${hdr},MATCH("✓",${col(M1)}${be}:${col(M12)}${be},0)),"Not in 12 months")`, "@"],
    ];
    const lab: Row = [label("")], val: Row = [label("")];
    tiles.forEach(([l, fm, fmt]) => {
      lab.push(...span(tileLabel(l), 2));
      val.push(...span(tileValue(fm, fmt), 2));
    });
    s.set(tileL, lab);
    s.set(tileV, val);

    cf.push(
      negRed(hdr + 1, M1, planEnd, TOT),
      { cellRange: range(closeR, M1, closeR, TOT), condition: { operator: "<", value: 0 }, style: { backgroundColor: C.pinkSoft, textColor: C.pink } },
      negRed(ahdr + 1, M1, vRev - 1, TOT),
      negRed(vRev, M1, vBank, TOT),
      posGreen(vRev, M1, vBank, TOT),
      negRed(tileV, 2, tileV, 13),
    );

    caseSheets.push({
      sheet: name, data: s.rows, showGridLines: false, orientation: "landscape", stickyColumnsCount: 1,
      columns: [{ width: 34 }, ...Array(12).fill({ width: 11 }), { width: 13 }],
      conditionalFormatting: cf,
    });
    refs.push({ sheet: name, c, cells: { totRev: `${col(TOT)}${totRev}`, gross: `${col(TOT)}${gross}`, op: `${col(TOT)}${op}`, m12: `${col(M12)}${op}`, cash: `${col(M1)}${noFund}:${col(M12)}${noFund}`, beRow: `${col(M1)}${be}:${col(M12)}${be}`, hdr: `${col(M1)}${hdr}:${col(M12)}${hdr}`, aRev: `${col(TOT)}${aTot}`, vRev: `${col(TOT)}${vRev}`, vOp: `${col(TOT)}${vOp}`, aBank: `${col(TOT)}${aBank}` } });
  }

  // Overview
  const O = 11;
  const o = new Sheet(O);
  o.add(span(title("12-month cashflow"), 6));
  o.add(span(sub(`Every use case on one line · Carla le Roux · Coaching · downloaded ${stamp()}`), 6));
  o.add();
  o.add([eyebrow("The plan"), null, null, null, null, null, null, eyebrow("So far")]);
  const oh = o.add([th("Use case", "left"), th("Revenue"), th("Gross margin"), th("Operating profit"), th("Profit in month 12"), th("Cash needed"), th("Breaks even"), th("Revenue to date"), th("Revenue vs plan"), th("Profit vs plan"), th("Bank balance now")]);
  refs.forEach(({ sheet, c, cells }) => {
    const q = quote(sheet);
    o.add([
      label(c.name || "Untitled", { fontWeight: "bold" }),
      f(`${q}!${cells.totRev}`),
      f(`IFERROR(${q}!${cells.gross}/${q}!${cells.totRev},"")`, PCT),
      f(`${q}!${cells.op}`),
      f(`${q}!${cells.m12}`),
      f(`MAX(0,-MIN(${q}!${cells.cash}))`),
      f(`IFERROR(INDEX(${q}!${cells.hdr},MATCH("✓",${q}!${cells.beRow},0)),"Not in 12 months")`, "@", { align: "right" }),
      f(`${q}!${cells.aRev}`, RAND, { backgroundColor: C.cream }),
      f(`${q}!${cells.vRev}`, RAND, { backgroundColor: C.cream }),
      f(`${q}!${cells.vOp}`, RAND, { backgroundColor: C.cream }),
      f(`${q}!${cells.aBank}`, RAND, { backgroundColor: C.cream }),
    ]);
  });
  o.add();
  o.set(o.add(), span(note("Everything here is pulled from the use-case sheets, so it updates as you change them. “So far” fills in once you start entering actuals."), 8));
  const overview = {
    sheet: "Overview", data: o.rows, showGridLines: false, orientation: "landscape", stickyRowsCount: oh,
    columns: [{ width: 30 }, ...Array(10).fill({ width: 14 })],
    conditionalFormatting: [negRed(oh + 1, 2, oh + refs.length, O), posGreen(oh + 1, 9, oh + refs.length, 10)],
  };

  const start = startHere(
    "12-month cashflow",
    [
      "Overview puts every use case on one line, the plan next to how it's going.",
      "Each use case has its own sheet: your assumptions at the top, then the plan month by month, then what actually happened.",
      "Change any yellow cell (units sold, prices, costs, funding) and every total, tile and the Overview update by themselves.",
      "When a month closes, fill in its actuals. “Against the plan” shows the gap: green is ahead, red is behind.",
      "Bring it to your session, or send it to Carla.",
    ],
    [
      [{ ...inputBox }, "Yellow: yours to fill in or change"],
      [{ backgroundColor: C.cream }, "Cream: worked out for you"],
      [{ textColor: C.pink, fontWeight: "bold" }, "Red: below zero, or behind the plan"],
      [{ textColor: C.green, fontWeight: "bold" }, "Green: ahead of the plan"],
    ],
  );

  await save(writeExcelFile([start, overview, ...caseSheets] as any, { fontFamily: SANS, fontSize: 10 } as any), filename);
}

// ––––––––––––––––––––––––– OKR tracker –––––––––––––––––––––––––

export type OkrData = {
  project: string;
  start: string;
  end: string;
  purpose: string;
  objectives: { title: string; why: string; owner: string; actions: string; krs: { text: string; unit: string; start: string; target: string; current: string; due: string; status: string }[] }[];
  checkins: { date: string; confidence: number; progress: number; moved: string; stuck: string; next: string }[];
};

const STATUSES = ["On track", "At risk", "Off track", "Not set"];
const asDate = (v: string) => (v && !Number.isNaN(new Date(v).getTime()) ? new Date(v) : null);
const dateCell = (v: string | Date | null, input = true): Cell => {
  const d = v instanceof Date ? v : asDate(v ?? "");
  return { type: Date, ...(d ? { value: d } : {}), format: "d mmm yyyy", ...(input ? inputBox : {}) };
};
const numOrNull = (v: string) => {
  if (v.trim() === "") return null;
  const n = parseFloat(v.replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : null;
};

export async function okrWorkbook(d: OkrData, filename: string) {
  const W = 11; // # · KR · Unit · Start · Target · Now · By · Progress · Bar · Pace · Status
  const s = new Sheet(W);
  s.add([null, ...span(title(d.project || "The project"), 6)]);
  s.add([null, ...span(sub(`OKR tracker · Carla le Roux · Coaching · downloaded ${stamp()}`), 6)]);
  if (d.purpose.trim()) s.set(s.add(), [null, ...span({ value: d.purpose.trim(), fontFamily: SERIF, fontStyle: "italic", fontSize: 11, textColor: C.soft, wrap: true, height: 30, alignVertical: "top" }, 9)]);
  s.add();
  s.add([null, eyebrow("This quarter")]);
  const tl = s.add();
  const tv = s.add();
  s.add();
  s.set(s.add(), [null, ...span(note("Every week: type the new number under Now and pick a status. Progress, the bars, pace and the totals above update themselves. Pace compares a key result's progress with how much of the quarter has gone."), 10)]);
  const hdr = s.add([th("", "left"), th("Objective / key result", "left"), th("Unit", "left"), th("Start"), th("Target"), th("Now"), th("By"), th("Progress"), th("", "left"), th("Pace", "left"), th("Status", "left")]);

  const START = `$D$${tv}`, END = `$E$${tv}`, GONE = `$F$${tv}`;
  const bar = (p: string) => f(`IF(${p}="","",REPT("█",ROUND(${p}*10,0))&REPT("░",10-ROUND(${p}*10,0)))`, "@", { textColor: C.gold, fontSize: 9 });
  const pace = (p: string, now: string) => f(`IF(OR(${now}="",${GONE}=""),"",IF(${p}>=${GONE}-0.05,"On pace","Behind"))`, "@");
  const objCells: string[] = [];
  const krRowsAll: number[] = [];

  const objs = d.objectives.filter((o) => o.title.trim() || o.krs.some((k) => k.text.trim()));
  (objs.length ? objs : [{ title: "", why: "", owner: "", actions: "", krs: [] }]).forEach((o, i) => {
    const objRow = s.add();
    if (o.why.trim() || o.owner.trim()) s.set(s.add(), [null, ...span(note([o.why.trim(), o.owner.trim() && `Owner: ${o.owner.trim()}`].filter(Boolean).join(" · ")), 9)]);
    const krs = o.krs.filter((k) => k.text.trim() || k.target.trim());
    const rows = [...krs, null].map((k) => {
      const r = s.rows.length + 1;
      s.add([
        null,
        inputText(k ? k.text || "Key result" : "", k ? { wrap: true } : { value: "Add a key result here", textColor: C.muted, fontStyle: "italic" }),
        inputText(k?.unit ?? ""),
        inputNum(k ? numOrNull(k.start) : null, "#,##0.##"),
        inputNum(k ? numOrNull(k.target) : null, "#,##0.##"),
        inputNum(k ? numOrNull(k.current) : null, "#,##0.##"),
        dateCell(k?.due ?? ""),
        f(`IF(E${r}="","",IF(F${r}="",0,IF(E${r}=D${r},IF(F${r}>=E${r},1,0),MAX(0,MIN(1,(F${r}-N(D${r}))/(E${r}-N(D${r})))))))`, "0%"),
        bar(`H${r}`),
        pace(`H${r}`, `F${r}`),
        inputText(k ? k.status || "Not set" : ""),
      ]);
      krRowsAll.push(r);
      return r;
    });
    if (o.actions.trim()) s.set(s.add(), [null, ...span(note(`Doing: ${o.actions.trim()}`), 9)]);
    const pr = `IFERROR(AVERAGE(${rows.map((r) => `H${r}`).join(",")}),"")`;
    const objStyle = { fontWeight: "bold", backgroundColor: C.goldSoft, topBorderStyle: "thin", topBorderColor: C.ink };
    s.set(objRow, [
      { value: String(i + 1).padStart(2, "0"), fontFamily: SERIF, fontSize: 13, textColor: C.gold, ...objStyle, fontWeight: undefined },
      inputText(o.title || "Objective", { fontWeight: "bold", fontFamily: SERIF, fontSize: 12, height: 24, alignVertical: "center" }),
      label("", objStyle), label("", objStyle), label("", objStyle), label("", objStyle), label("", objStyle),
      f(pr, "0%", objStyle),
      { ...bar(`H${objRow}`), ...objStyle, textColor: C.gold, fontWeight: undefined },
      label("", objStyle),
      label("", objStyle),
    ]);
    objCells.push(`H${objRow}`);
  });
  const last = s.rows.length;
  s.add();
  s.set(s.add(), [null, ...span(note("To add an objective, copy an objective's rows and paste them below; the formulas come along. Add its progress cell to the Overall progress formula at the top."), 10)]);

  const krRange = `$K$${hdr + 1}:$K$${last}`;
  s.set(tl, [null, tileLabel("Overall progress"), tileLabel(""), tileLabel("From"), tileLabel("To"), tileLabel("Time gone"), tileLabel("Days left"), tileLabel("On track"), tileLabel("At risk"), tileLabel("Off track"), tileLabel("")]);
  s.set(tv, [
    null,
    tileValue(`IFERROR(AVERAGE(${objCells.join(",")}),0)`, "0%"),
    { ...tileValue(`IFERROR(REPT("█",ROUND(B${tv}*10,0))&REPT("░",10-ROUND(B${tv}*10,0)),"")`, "@"), textColor: C.gold, fontFamily: SANS, fontSize: 11 },
    { ...dateCell(d.start), format: "d mmm yy", fontFamily: SERIF, fontSize: 11, height: 30, alignVertical: "center", align: "left" },
    { ...dateCell(d.end), format: "d mmm yy", fontFamily: SERIF, fontSize: 11, alignVertical: "center", align: "left" },
    tileValue(`IF(AND(ISNUMBER(${START}),ISNUMBER(${END}),${END}>${START}),MAX(0,MIN(1,(TODAY()-${START})/(${END}-${START}))),"")`, "0%"),
    tileValue(`IF(ISNUMBER(${END}),MAX(0,${END}-TODAY()),"")`, "0"),
    tileValue(`COUNTIF(${krRange},"On track")`, "0"),
    tileValue(`COUNTIF(${krRange},"At risk")`, "0"),
    tileValue(`COUNTIF(${krRange},"Off track")`, "0"),
    tileValue(`""`, "@"),
  ]);

  const statusFmt = (value: string, bg: string, fg: string) => ({ cellRange: range(hdr + 1, 11, last, 11), condition: { operator: "=", value }, style: { backgroundColor: bg, textColor: fg, fontWeight: "bold" } });
  const krSheet = {
    sheet: "Key results", data: s.rows, showGridLines: false, orientation: "landscape", stickyRowsCount: hdr,
    columns: [{ width: 4 }, { width: 46 }, { width: 9 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 12 }, { width: 10 }, { width: 13 }, { width: 10 }, { width: 12 }],
    conditionalFormatting: [
      statusFmt("On track", C.greenSoft, C.green),
      statusFmt("At risk", C.goldSoft, C.gold),
      statusFmt("Off track", C.pinkSoft, C.pink),
      { cellRange: range(hdr + 1, 10, last, 10), condition: { operator: "=", value: "Behind" }, style: { textColor: C.pink, fontWeight: "bold" } },
      { cellRange: range(hdr + 1, 10, last, 10), condition: { operator: "=", value: "On pace" }, style: { textColor: C.green, fontWeight: "bold" } },
    ],
    dataValidation: [
      { cellRange: range(hdr + 1, 11, last, 11), validation: { type: "list", values: STATUSES, error: "Pick On track, At risk, Off track or Not set." } },
      { cellRange: range(tv, 4, tv, 5), validation: { type: "date", operator: ">", value: new Date(2000, 0, 1), error: "Type a date, like 9 Dec 2026." } },
    ],
  };

  // Check-ins: the log so far, oldest first, then a dated row for every week left.
  const ci = new Sheet(6);
  ci.add(span(title("Weekly check-ins"), 4));
  ci.add(span(sub(`${d.project || "The project"} · ten minutes, once a week · Carla reads these before each session`), 4));
  ci.add();
  ci.set(ci.add(), span(note("Fill in this week's row: how confident you are about the quarter, the Overall progress from the Key results sheet, and the three questions."), 6));
  const ch = ci.add([th("Week of", "left"), th("Confidence, 1–10"), th("Overall progress"), th("What moved", "left"), th("What's stuck", "left"), th("Next week I will", "left")]);
  const past = [...d.checkins].sort((a, b) => a.date.localeCompare(b.date));
  const tall = { wrap: true, alignVertical: "top" };
  past.forEach((c) =>
    ci.add([dateCell(c.date, false), { value: c.confidence, type: Number, align: "center" }, { value: (c.progress || 0) / 100, type: Number, format: "0%" }, { value: c.moved, ...tall }, { value: c.stuck, ...tall }, { value: c.next, ...tall }]),
  );
  const from = asDate(past.at(-1)?.date ?? "") ?? asDate(d.start) ?? new Date();
  const to = asDate(d.end);
  const next = new Date(from);
  if (past.length) next.setDate(next.getDate() + 7);
  for (let i = 0; i < 16 && (!to || next <= to); i++, next.setDate(next.getDate() + 7)) {
    ci.add([dateCell(new Date(next)), inputNum(null, "0"), inputNum(null, "0%"), inputText("", tall), inputText("", tall), inputText("", tall)]);
  }
  const ciLast = ci.rows.length;
  const checkSheet = {
    sheet: "Check-ins", data: ci.rows, showGridLines: false, orientation: "landscape", stickyRowsCount: ch,
    columns: [{ width: 13 }, { width: 12 }, { width: 12 }, { width: 42 }, { width: 42 }, { width: 42 }],
    conditionalFormatting: [
      { cellRange: range(ch + 1, 2, ciLast, 2), condition: { operator: "...", value: 1, value2: 4 }, style: { backgroundColor: C.pinkSoft, textColor: C.pink, fontWeight: "bold" } },
      { cellRange: range(ch + 1, 2, ciLast, 2), condition: { operator: ">=", value: 7 }, style: { backgroundColor: C.greenSoft, textColor: C.green, fontWeight: "bold" } },
    ],
    dataValidation: [{ cellRange: range(ch + 1, 2, ciLast + 30, 2), validation: { type: "integer", operator: "...", value: 1, value2: 10, error: "A whole number from 1 to 10." } }],
  };

  const start = startHere(
    "OKR tracker",
    [
      "Key results holds your objectives, each with the numbers that show you got there.",
      "Every week, type the new number under Now and pick a status from the list. Progress, the bars and the totals at the top update by themselves.",
      "Pace tells you whether a key result is keeping up with the quarter: “Behind” means less progress than time gone.",
      "Then fill in that week's row on Check-ins. Ten minutes is enough.",
      "Bring it to your session, or send it to Carla.",
    ],
    [
      [{ ...inputBox }, "Yellow: yours to fill in or change"],
      [{ backgroundColor: C.cream }, "Cream: worked out for you"],
      [{ backgroundColor: C.greenSoft, textColor: C.green, fontWeight: "bold" }, "On track · On pace"],
      [{ backgroundColor: C.goldSoft, textColor: C.gold, fontWeight: "bold" }, "At risk"],
      [{ backgroundColor: C.pinkSoft, textColor: C.pink, fontWeight: "bold" }, "Off track · Behind"],
    ],
  );

  await save(writeExcelFile([start, krSheet, checkSheet] as any, { fontFamily: SANS, fontSize: 10, features: [dataValidation] } as any), filename);
}
