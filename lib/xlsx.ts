import { deflateRawSync } from 'node:zlib';

/** A small .xlsx writer (server only): text, number and date cells, a title, a styled header, filters and frozen rows. */

export type Cell = string | number | Date | null | undefined;

export interface Sheet {
    name: string;
    /** Bold line at the top, and a smaller grey one under it. */
    title: string;
    subtitle: string;
    columns: { header: string; width: number }[];
    rows: Cell[][];
}

const HEADER_ROW = 4;
const STYLE = { text: 1, header: 2, title: 3, subtitle: 4, date: 5, number: 6 };

const esc = (s: string) =>
    s
        // Characters that XML 1.0 does not allow would make Excel call the file damaged.
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function columnName(index: number): string {
    let name = '';
    for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
    return name;
}

/** Excel stores a day as the number of days since 1899-12-30. The day is taken in India time. */
function excelDay(date: Date): number {
    return Math.floor((date.getTime() + 5.5 * 3600_000) / 86_400_000) + 25569;
}

function cellXml(ref: string, value: Cell, style?: number): string {
    if (value instanceof Date && !Number.isNaN(value.getTime())) return `<c r="${ref}" s="${STYLE.date}"><v>${excelDay(value)}</v></c>`;
    if (typeof value === 'number' && Number.isFinite(value)) return `<c r="${ref}" s="${STYLE.number}"><v>${value}</v></c>`;
    const text = typeof value === 'string' ? value.slice(0, 32_000) : '';
    if (!text) return `<c r="${ref}" s="${style ?? STYLE.text}"/>`;
    // Always written as text, so a value such as "=1+1" is never run as a formula.
    return `<c r="${ref}" s="${style ?? STYLE.text}" t="inlineStr"><is><t xml:space="preserve">${esc(text)}</t></is></c>`;
}

function sheetXml(sheet: Sheet): string {
    const last = columnName(sheet.columns.length - 1);
    const row = (n: number, cells: Cell[], style?: number, height?: number) =>
        `<row r="${n}"${height ? ` ht="${height}" customHeight="1"` : ''}>${cells.map((c, i) => cellXml(columnName(i) + n, c, style)).join('')}</row>`;
    const end = HEADER_ROW + sheet.rows.length;
    return (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
        `<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="${HEADER_ROW}" topLeftCell="A${HEADER_ROW + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
        `<cols>${sheet.columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`).join('')}</cols>` +
        '<sheetData>' +
        row(1, [sheet.title], STYLE.title, 24) +
        row(2, [sheet.subtitle], STYLE.subtitle) +
        row(HEADER_ROW, sheet.columns.map((c) => c.header), STYLE.header, 30) +
        sheet.rows.map((cells, i) => row(HEADER_ROW + 1 + i, cells)).join('') +
        '</sheetData>' +
        `<autoFilter ref="A${HEADER_ROW}:${last}${end}"/>` +
        '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>' +
        '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>' +
        '</worksheet>'
    );
}

const BORDER = ['left', 'right', 'top', 'bottom'].map((s) => `<${s} style="thin"><color rgb="FFD9D9D9"/></${s}>`).join('');
const STYLES =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="1"><numFmt numFmtId="164" formatCode="dd\\-mmm\\-yyyy"/></numFmts>' +
    '<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="16"/><name val="Calibri"/></font>' +
    '<font><sz val="10"/><color rgb="FF666666"/><name val="Calibri"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF1F3A5F"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${BORDER}<diagonal/></border></borders>` +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="7">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
    '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>' +
    '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
});

function crc32(data: Buffer): number {
    let c = 0xffffffff;
    for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}

/** Packs the files into a zip, which is what an .xlsx is. */
function zip(files: [string, string][]): Buffer {
    const parts: Buffer[] = [];
    const directory: Buffer[] = [];
    let offset = 0;
    for (const [path, text] of files) {
        const name = Buffer.from(path);
        const raw = Buffer.from(text, 'utf8');
        const data = deflateRawSync(raw);
        const info = Buffer.alloc(26); // the fields that both headers share
        info.writeUInt16LE(20, 0);
        info.writeUInt16LE(0x0800, 2); // names are UTF-8
        info.writeUInt16LE(8, 4); // deflate
        info.writeUInt16LE(0x21, 8); // 1 Jan 1980, the earliest date a zip can hold
        info.writeUInt32LE(crc32(raw), 10);
        info.writeUInt32LE(data.length, 14);
        info.writeUInt32LE(raw.length, 18);
        info.writeUInt16LE(name.length, 22);
        parts.push(Buffer.from('504b0304', 'hex'), info, name, data);

        const tail = Buffer.alloc(14);
        tail.writeUInt32LE(offset, 10);
        directory.push(Buffer.from('504b01021400', 'hex'), info, tail, name);
        offset += 30 + name.length + data.length;
    }
    const central = Buffer.concat(directory);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(files.length, 8);
    end.writeUInt16LE(files.length, 10);
    end.writeUInt32LE(central.length, 12);
    end.writeUInt32LE(offset, 16);
    return Buffer.concat([...parts, central, end]);
}

export function buildXlsx(sheets: Sheet[]): Buffer {
    const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const types = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
    const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const pkg = 'http://schemas.openxmlformats.org/package/2006';
    const quoted = (name: string) => `'${name.replace(/'/g, "''")}'`;
    return zip([
        ['[Content_Types].xml',
            `${xml}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
            `<Override PartName="/xl/workbook.xml" ContentType="${types}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${types}.styles+xml"/>` +
            sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${types}.worksheet+xml"/>`).join('') + '</Types>'],
        ['_rels/.rels', `${xml}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
        ['xl/workbook.xml',
            `${xml}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${rel}"><sheets>` +
            sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets><definedNames>' +
            // Excel expects its own hidden name for each filter, and repeats the header on every printed page.
            sheets.map((s, i) => `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${esc(quoted(s.name))}!$A$${HEADER_ROW}:$${columnName(s.columns.length - 1)}$${HEADER_ROW + s.rows.length}</definedName>`).join('') +
            sheets.map((s, i) => `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${esc(quoted(s.name))}!$${HEADER_ROW}:$${HEADER_ROW}</definedName>`).join('') +
            '</definedNames></workbook>'],
        ['xl/_rels/workbook.xml.rels',
            `${xml}<Relationships xmlns="${pkg}/relationships">` +
            sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
            `<Relationship Id="rId${sheets.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
        ['xl/styles.xml', STYLES],
        ...sheets.map((s, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)]),
    ]);
}
