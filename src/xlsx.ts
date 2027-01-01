import { zip } from './zip';

/** What goes in a cell. `formula` is worked out by the program that opens it, and `value` is what it says until then. */
export type Cell = string | number | null | { value?: number | string; formula?: string; currency?: string; bold?: boolean; link?: string };
export interface Sheet {
  name: string;
  /** Width of each column, in letters */
  widths: number[];
  rows: Cell[][];
  /** How many rows at the top stay in sight */
  fixed?: number;
}

// Characters that XML does not allow are left out
const text = (x: string) => x.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const column = (i: number): string => (i < 26 ? '' : column(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));
/** Name of a cell, counting from 0, as in `B3` */
export const at = (col: number, row: number) => `${column(col)}${row + 1}`;
/** A cell of another sheet, for a formula */
export const inSheet = (sheet: string, cell: string) => `'${sheet.replaceAll("'", "''")}'!${cell}`;

/** Names for sheets, which cannot be repeated, be long or have some signs */
export function sheetNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((name) => {
    const clean = name.replace(/[[\]:*?/\\\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/^[' ]+|[' ]+$/g, '') || '-';
    for (let n = 1; ; n++) {
      const more = n > 1 ? ` ${n}` : '';
      const r = clean.slice(0, 31 - more.length).replace(/[' ]+$/, '') + more;
      // Excel keeps “History” for itself
      if (used.has(r.toLowerCase()) || r.toLowerCase() === 'history') continue;
      used.add(r.toLowerCase());
      return r;
    }
  });
}

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const LINKS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const links = (all: string[]) => `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">${all.join('')}</Relationships>`;

/** An Excel file. Texts go in as texts, never as formulas. */
export function xlsx(sheets: Sheet[]): Promise<Blob> {
  const cells = sheets.flatMap((s) => s.rows.flat()).filter((c) => c !== null && typeof c === 'object');
  const currencies = [...new Set(cells.flatMap((c) => c.currency ?? []))];
  const format = (currency: string) => {
    const f = new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' });
    const digits = f.resolvedOptions().maximumFractionDigits ?? 2;
    return `#,##0${digits ? `.${'0'.repeat(digits)}` : ''} "${f.formatToParts(1).find((p) => p.type === 'currency')!.value.replaceAll('"', '')}"`;
  };
  // Without a currency and with each one, and each of them in normal type, in bold and as a link
  const styleOf = ({ currency, bold, link }: Exclude<Cell, string | number | null>) => (currency ? currencies.indexOf(currency) + 1 : 0) * 3 + (bold ? 1 : link ? 2 : 0);
  const styles = `${HEAD}<styleSheet xmlns="${MAIN}">${currencies.length ? `<numFmts count="${currencies.length}">${currencies.map((c, i) => `<numFmt numFmtId="${164 + i}" formatCode="${text(format(c))}"/>`).join('')}</numFmts>` : ''}`
    + '<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><u/><sz val="11"/><color rgb="FF0B6E78"/><name val="Calibri"/></font></fonts>'
    + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + `<cellXfs count="${(currencies.length + 1) * 3}">${[0, ...currencies.map((_, i) => 164 + i)].flatMap((n) => [0, 1, 2].map((font) => `<xf numFmtId="${n}" fontId="${font}" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>`)).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const files: [string, string][] = [
    ['[Content_Types].xml', `${HEAD}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', links([`<Relationship Id="rId1" Type="${LINKS}/officeDocument" Target="xl/workbook.xml"/>`])],
    ['xl/workbook.xml', `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${LINKS}"><sheets>${sheets.map((s, i) => `<sheet name="${text(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="0" fullCalcOnLoad="1"/></workbook>`],
    ['xl/_rels/workbook.xml.rels', links([...sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${LINKS}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`), `<Relationship Id="rId${sheets.length + 1}" Type="${LINKS}/styles" Target="styles.xml"/>`])],
    ['xl/styles.xml', styles],
  ];
  sheets.forEach(({ widths, rows, fixed }, i) => {
    const out: [string, string][] = [];
    const data = rows.map((row, r) => `<row r="${r + 1}">${row.map((c, k) => {
      if (c === null || c === '') return '';
      const cell = typeof c === 'object' ? c : { value: c };
      const name = at(k, r);
      if (cell.link) out.push([name, cell.link]);
      const head = `<c r="${name}" s="${styleOf(cell)}"`;
      if (typeof cell.value === 'string') return `${head} t="inlineStr"><is><t xml:space="preserve">${text(cell.value)}</t></is></c>`;
      return `${head}>${cell.formula ? `<f>${text(cell.formula)}</f>` : ''}${cell.value === undefined ? '' : `<v>${cell.value}</v>`}</c>`;
    }).join('')}</row>`).join('');
    files.push([`xl/worksheets/sheet${i + 1}.xml`, `${HEAD}<worksheet xmlns="${MAIN}" xmlns:r="${LINKS}"><sheetViews><sheetView workbookViewId="0"${i ? '' : ' tabSelected="1"'}>${fixed ? `<pane ySplit="${fixed}" topLeftCell="A${fixed + 1}" activePane="bottomLeft" state="frozen"/>` : ''}</sheetView></sheetViews>`
      + `<cols>${widths.map((w, k) => `<col min="${k + 1}" max="${k + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${data}</sheetData>${out.length ? `<hyperlinks>${out.map(([name], k) => `<hyperlink ref="${name}" r:id="rId${k + 1}"/>`).join('')}</hyperlinks>` : ''}</worksheet>`]);
    if (out.length) files.push([`xl/worksheets/_rels/sheet${i + 1}.xml.rels`, links(out.map(([, url], k) => `<Relationship Id="rId${k + 1}" Type="${LINKS}/hyperlink" Target="${text(url)}" TargetMode="External"/>`))]);
  });
  return zip(files.map(([name, x]) => ({ name, data: new Blob([x]) }))).then((b) => new Blob([b], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
}
