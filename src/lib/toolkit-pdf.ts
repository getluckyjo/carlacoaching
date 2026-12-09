/**
 * Turns the toolkit's print layout into a real A4 PDF file, in the browser.
 *
 * Each block is drawn as an image of the page's own print styles (so the PDF
 * looks like the site, fonts and all) and laid onto A4 pages, top to bottom.
 * A group always starts on a fresh page; blocks inside a group flow, and a
 * block that doesn't fit what's left of a page moves to the next one rather
 * than being cut in half. The libraries load only when someone downloads.
 */

const PAGE = { w: 210, h: 297 }; // mm, A4 portrait
const MARGIN = 14; // mm
const WIDTH_PX = 718; // ≈ A4 content width at 96 dpi, which the print styles are sized for
const PAPER = "#F8F5EE";

export async function downloadPdf(filename: string, groups: HTMLElement[][]) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas-pro"), import("jspdf")]);
  await document.fonts?.ready;

  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
  const host = Object.assign(document.createElement("div"), { className: "tk tk-pdf" });
  host.setAttribute("aria-hidden", "true");
  document.body.append(host);

  const usableW = PAGE.w - MARGIN * 2;
  const usableH = PAGE.h - MARGIN * 2;
  let first = true;
  let y = MARGIN;

  const newPage = () => {
    if (!first) pdf.addPage();
    first = false;
    pdf.setFillColor(PAPER);
    pdf.rect(0, 0, PAGE.w, PAGE.h, "F");
    y = MARGIN;
  };

  try {
    for (const group of groups) {
      newPage();
      for (const block of group) {
        const clone = block.cloneNode(true) as HTMLElement;
        host.replaceChildren(clone);
        const canvas = await html2canvas(clone, { scale: 2, backgroundColor: PAPER, logging: false, width: WIDTH_PX, windowWidth: 1200 });
        let w = usableW;
        let h = (canvas.height / canvas.width) * w;
        if (h > usableH) {
          // Taller than a whole page: shrink it to fit rather than slice it.
          w = (usableH / h) * w;
          h = usableH;
        }
        if (y + h > MARGIN + usableH + 0.5 && y > MARGIN) newPage();
        pdf.addImage(canvas.toDataURL("image/jpeg", 0.9), "JPEG", MARGIN + (usableW - w) / 2, y, w, h);
        y += h + 4;
      }
    }
    pdf.save(filename);
  } finally {
    host.remove();
  }
}

/** "My café idea!" → "my-cafe-idea" for file names. */
export const slug = (s: string, fallback: string) =>
  (s || fallback)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || fallback;

export const today = () => new Date().toISOString().slice(0, 10);
