/**
 * Generates the demo PDFs used by the README and by manual testing.
 * Run with: node scripts/make-samples.mjs
 */
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const outDir = join(root, 'samples');
mkdirSync(outDir, { recursive: true });

const INK = rgb(0.09, 0.13, 0.21);
const ACCENT = rgb(0.15, 0.39, 0.92);

async function buildPageCount(pages, [width, height], label) {
  const doc = await PDFDocument.create();
  doc.setTitle(label);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const small = await doc.embedFont(StandardFonts.Helvetica);

  pages.forEach((_, index) => {
    const page = doc.addPage([width, height]);
    const number = index + 1;
    page.drawRectangle({ x: 0, y: height - 46, width, height: 46, color: ACCENT });
    page.drawText(`${label} - page ${number}`, { x: 24, y: height - 30, size: 16, font, color: rgb(1, 1, 1) });
    page.drawCircle({ x: width / 2, y: height / 2, size: Math.min(width, height) / 4, borderColor: INK, borderWidth: 1.5 });
    page.drawText(String(number), {
      x: width / 2 - font.widthOfTextAtSize(String(number), 96) / 2,
      y: height / 2 - 34,
      size: 96,
      font,
      color: INK,
    });
    page.drawLine({ start: { x: 24, y: 60 }, end: { x: width - 24, y: 60 }, thickness: 1, color: INK });
    const hints = [
      'Drag this file into PrintLayout Studio to test N-up printing.',
      'Try booklet mode with 8 pages to see the folded page order.',
      'The circle marks the centre of the page, so rotation errors are obvious.',
    ];
    page.drawText(hints[number % hints.length], { x: 24, y: 36, size: 10, font: small, color: INK });
  });

  return doc;
}

const demo = await buildPageCount(new Array(20).fill(0), [595.28, 841.89], 'A4 demo');
const demoBytes = await demo.save();
const demoPath = join(outDir, 'sample-a4-20-pages.pdf');

const wide = await buildPageCount(new Array(12).fill(0), [841.89, 595.28], 'A4 landscape');
const widePath = join(outDir, 'sample-a4-landscape-12-pages.pdf');

const mixed = await buildPageCount(new Array(8).fill(0), [419.53, 595.28], 'A5 mixed');
const mixedPage = mixed.getPage(2);
mixedPage.setRotation(degrees(mixedPage.getRotation().angle + 90));
const mixedPage2 = mixed.getPage(5);
mixedPage2.setRotation(degrees(mixedPage2.getRotation().angle + 180));
const mixedPath = join(outDir, 'sample-a5-rotated-8-pages.pdf');

writeFileSync(demoPath, demoBytes);
writeFileSync(widePath, await wide.save());
writeFileSync(mixedPath, await mixed.save());

console.log('wrote:');
[demoPath, widePath, mixedPath].filter((p) => existsSync(p)).forEach((p) => console.log(' -', pathToFileURL(p).href));
