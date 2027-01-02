// SPDX-License-Identifier: GPL-3.0-only
// Import only plain table values. No network, macros, formulas or external links.
import { Inflate } from "fflate";

export const MAX_INVENTORY_IMPORT_BYTES = 2 * 1024 * 1024;
export const MAX_INVENTORY_IMPORT_ROWS = 500;
const MAX_EXPANDED_BYTES = 16 * 1024 * 1024;
const MAX_COLUMNS = 256;
const MAX_ZIP_ENTRIES = 1024;
const textDecoder = new TextDecoder("utf-8", { fatal: true });

const fail = message => { throw new Error(message); };
const malformedZip = () => fail("Invalid or unsupported XLSX archive.");
const oversized = () => fail("XLSX expands beyond the 16 MiB import limit.");
const text = value => String(value ?? "").trim();
const nonblank = values => values.some(value => text(value) !== "");
const headerKey = value => text(value).toLowerCase().replace(/#/g, " number ").replace(/[^a-z0-9]+/g, "");

const ALIASES = {
  name: ["name", "part", "partname", "item", "itemname"],
  sku: ["sku", "partnumber", "partno", "itemnumber", "itemno", "itemcode", "partcode"],
  category: ["category", "type"],
  location: ["location", "bin", "binlocation", "storage", "storagelocation"],
  quantity: ["quantity", "qty", "stock", "count", "onhand", "quantityonhand", "qtyonhand"],
  minimum: ["minimum", "min", "minstock", "minimumstock", "minqty", "minimumquantity", "minimumqty", "reorderpoint"],
};
const aliasToField = new Map(Object.entries(ALIASES).flatMap(([field, aliases]) => aliases.map(alias => [alias, field])));

async function asBytes(value) {
  if (value && typeof value.size === "number" && value.size > MAX_INVENTORY_IMPORT_BYTES)
    fail("Inventory file exceeds 2 MiB.");
  if (value && typeof value.arrayBuffer === "function") value = await value.arrayBuffer();
  let bytes;
  if (ArrayBuffer.isView(value)) bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  else if (Object.prototype.toString.call(value) === "[object ArrayBuffer]") bytes = new Uint8Array(value);
  else fail("Inventory file could not be read.");
  if (bytes.byteLength > MAX_INVENTORY_IMPORT_BYTES) fail("Inventory file exceeds 2 MiB.");
  if (!bytes.byteLength) fail("Inventory file is empty.");
  return bytes;
}

function parseCsv(bytes) {
  let source;
  try { source = textDecoder.decode(bytes); }
  catch { fail("CSV must use UTF-8 text encoding."); }
  const rows = [];
  let row = [], cell = "", line = 1, rowLine = 1, state = "start";
  const finishCell = () => {
    if (row.length >= MAX_COLUMNS) fail(`Row ${rowLine}: too many columns (maximum ${MAX_COLUMNS}).`);
    row.push(cell); cell = ""; state = "start";
  };
  const finishRow = () => {
    finishCell();
    if (nonblank(row)) {
      rows.push({ values: row, line: rowLine });
      if (rows.length > MAX_INVENTORY_IMPORT_ROWS + 1) fail("Inventory import is limited to 500 data rows.");
    }
    row = [];
  };
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (state === "quoted") {
      if (c === '"') {
        if (source[i + 1] === '"') { cell += '"'; i++; }
        else state = "after";
      } else if (c === "\r" || c === "\n") {
        if (c === "\r" && source[i + 1] === "\n") i++;
        cell += "\n"; line++;
      } else cell += c;
      continue;
    }
    if (c === ",") { finishCell(); continue; }
    if (c === "\r" || c === "\n") {
      if (c === "\r" && source[i + 1] === "\n") i++;
      finishRow(); line++; rowLine = line; continue;
    }
    if (state === "after") fail(`Row ${rowLine}: unexpected text after closing CSV quote.`);
    if (c === '"') {
      if (state !== "start") fail(`Row ${rowLine}: unexpected CSV quote.`);
      state = "quoted";
    } else { cell += c; state = "plain"; }
  }
  if (state === "quoted") fail(`Row ${rowLine}: unclosed CSV quote.`);
  if (row.length || cell.length || state !== "start") finishRow();
  return rows;
}

const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n & 1) ? (0xedb88320 ^ (n >>> 1)) : n >>> 1;
  return n >>> 0;
});
const crc32 = bytes => {
  let value = 0xffffffff;
  for (const byte of bytes) value = crcTable[(value ^ byte) & 255] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
};

// Only read ZIP directory metadata and the files needed for the first sheet.
// The central-directory declared size and the actual streaming output are
// bounded independently. Reject ZIP64, encrypted and multi-disk packages.
function openZip(bytes) {
  if (bytes.length < 22) malformedZip();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = i => view.getUint16(i, true);
  const u32 = i => view.getUint32(i, true);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (u32(i) === 0x06054b50 && i + 22 + u16(i + 20) === bytes.length) { eocd = i; break; }
  }
  if (eocd < 0 || u16(eocd + 4) || u16(eocd + 6) || u16(eocd + 8) !== u16(eocd + 10)) malformedZip();
  const count = u16(eocd + 10), directorySize = u32(eocd + 12), directoryOffset = u32(eocd + 16);
  if (!count || count > MAX_ZIP_ENTRIES || directoryOffset + directorySize !== eocd) malformedZip();
  const entries = new Map();
  let declared = 0, pos = directoryOffset;
  for (let i = 0; i < count; i++) {
    if (pos + 46 > eocd || u32(pos) !== 0x02014b50) malformedZip();
    const flags = u16(pos + 8), method = u16(pos + 10), crc = u32(pos + 16);
    const compressed = u32(pos + 20), size = u32(pos + 24);
    const nameSize = u16(pos + 28), extraSize = u16(pos + 30), commentSize = u16(pos + 32);
    const local = u32(pos + 42), end = pos + 46 + nameSize + extraSize + commentSize;
    if (!nameSize || end > eocd || u16(pos + 34) || flags & 1 || (method !== 0 && method !== 8) ||
        local + 30 > directoryOffset || u32(local) !== 0x04034b50) malformedZip();
    if (method === 0 && compressed !== size) malformedZip();
    const body = local + 30 + u16(local + 26) + u16(local + 28);
    if (body + compressed > directoryOffset || u16(local + 8) !== method || u16(local + 6) !== flags) malformedZip();
    let name, localName;
    try {
      name = textDecoder.decode(bytes.subarray(pos + 46, pos + 46 + nameSize));
      localName = textDecoder.decode(bytes.subarray(local + 30, local + 30 + u16(local + 26)));
    } catch { malformedZip(); }
    if (name !== localName || name.includes("\0") || name.includes("\\") || name.startsWith("/") ||
        name.split("/").some(part => part === ".." || part === ".") || entries.has(name)) malformedZip();
    declared += size;
    if (declared > MAX_EXPANDED_BYTES) oversized();
    entries.set(name, { method, crc, compressed, size, local, body });
    pos = end;
  }
  if (pos !== eocd) malformedZip();
  // Detect overlapping local records before reading a file.
  let previousEnd = 0;
  for (const entry of [...entries.values()].sort((a, b) => a.local - b.local)) {
    if (entry.local < previousEnd) malformedZip();
    previousEnd = entry.body + entry.compressed;
  }
  let expanded = 0;
  const cache = new Map();
  function read(path) {
    if (cache.has(path)) return cache.get(path);
    const entry = entries.get(path);
    if (!entry) fail(`XLSX is missing ${path}.`);
    const source = bytes.subarray(entry.body, entry.body + entry.compressed);
    let output;
    if (entry.method === 0) {
      expanded += source.length;
      if (expanded > MAX_EXPANDED_BYTES) oversized();
      output = source;
    } else {
      output = new Uint8Array(entry.size);
      let offset = 0;
      const inflator = new Inflate(chunk => {
        expanded += chunk.length;
        if (expanded > MAX_EXPANDED_BYTES) oversized();
        if (offset + chunk.length > output.length) malformedZip();
        output.set(chunk, offset); offset += chunk.length;
      });
      try {
        // Small input chunks bound the temporary inflated output even if
        // the directory lies about the uncompressed size.
        for (let start = 0; start < source.length; start += 1024) {
          const end = Math.min(start + 1024, source.length);
          inflator.push(source.subarray(start, end), end === source.length);
        }
      } catch (error) {
        if (error.message?.includes("16 MiB")) throw error;
        malformedZip();
      }
      if (offset !== entry.size) malformedZip();
    }
    if (output.length !== entry.size || crc32(output) !== entry.crc) malformedZip();
    cache.set(path, output);
    return output;
  }
  return { read, has: path => entries.has(path) };
}

function xml(zip, path, rootName) {
  const bytes = zip.read(path);
  let source;
  try {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) source = new TextDecoder("utf-16le", { fatal: true }).decode(bytes);
    else if (bytes[0] === 0xfe && bytes[1] === 0xff) source = new TextDecoder("utf-16be", { fatal: true }).decode(bytes);
    else source = textDecoder.decode(bytes);
  } catch { fail(`Invalid text encoding in XLSX ${path}.`); }
  if (/<!DOCTYPE|<!ENTITY/i.test(source)) fail("XLSX contains an unsupported XML declaration.");
  const document = new DOMParser().parseFromString(source, "application/xml");
  if (document.documentElement?.localName !== rootName || descendants(document, "parsererror").length)
    fail(`Malformed XLSX ${path}.`);
  return document.documentElement;
}
const descendants = (element, name) => Array.from(element.getElementsByTagNameNS("*", name));
const children = (element, name) => Array.from(element.children).filter(child => child.localName === name);
const oneChild = (element, name) => children(element, name)[0];

// Resolve only internal archive locations; external URLs are never used.
function relationshipPath(rel) {
  const target = rel?.getAttribute("Target") || "";
  if (!target || rel.getAttribute("TargetMode")?.toLowerCase() === "external" ||
      /[:?#\\%]/.test(target) || target.startsWith("//")) fail("XLSX contains an invalid worksheet link.");
  const path = target.startsWith("/") ? [] : ["xl"];
  for (const part of target.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") { if (!path.length) fail("Invalid XLSX part location."); path.pop(); }
    else path.push(part);
  }
  return path.join("/");
}
function richText(element) {
  return Array.from(element.children).filter(child => child.localName === "t" || child.localName === "r")
    .map(child => child.localName === "t" ? child.textContent : children(child, "t").map(t => t.textContent).join(""))
    .join("");
}
function cellColumn(reference, fallback, rowNumber) {
  if (!reference) return fallback;
  const match = /^([A-Z]{1,3})([1-9][0-9]{0,6})$/.exec(reference);
  if (!match || Number(match[2]) !== rowNumber) fail(`Row ${rowNumber}: invalid XLSX cell reference.`);
  return [...match[1]].reduce((index, char) => index * 26 + char.charCodeAt(0) - 64, 0) - 1;
}

function parseXlsx(bytes) {
  const zip = openZip(bytes);
  const workbook = xml(zip, "xl/workbook.xml", "workbook");
  const sheets = oneChild(workbook, "sheets");
  const firstSheet = sheets && oneChild(sheets, "sheet");
  if (!firstSheet) fail("XLSX has no worksheets.");
  const relId = Array.from(firstSheet.attributes).find(a => a.localName === "id" && a.namespaceURI?.includes("relationships"))?.value;
  if (!relId) fail("XLSX does not identify its first worksheet.");
  const rels = xml(zip, "xl/_rels/workbook.xml.rels", "Relationships");
  const relationships = children(rels, "Relationship");
  const relIds = new Set();
  for (const relation of relationships) {
    const id = relation.getAttribute("Id");
    if (!id || relIds.has(id)) fail("XLSX contains ambiguous worksheet links.");
    relIds.add(id);
  }
  const sheetRel = relationships.find(r => r.getAttribute("Id") === relId);
  if (!sheetRel?.getAttribute("Type")?.endsWith("/worksheet")) fail("The first XLSX sheet is not an ordinary worksheet.");
  const sheet = xml(zip, relationshipPath(sheetRel), "worksheet");
  const data = oneChild(sheet, "sheetData");
  if (!data) fail("XLSX has no worksheet data.");
  const sharedRel = relationships.find(r => r.getAttribute("Type")?.endsWith("/sharedStrings"));
  let shared = [];
  if (sharedRel || zip.has("xl/sharedStrings.xml")) {
    const strings = xml(zip, sharedRel ? relationshipPath(sharedRel) : "xl/sharedStrings.xml", "sst");
    shared = children(strings, "si").map(richText);
  }
  const rows = [];
  let previousRow = 0;
  for (const row of children(data, "row")) {
    const explicit = row.getAttribute("r");
    const rowNumber = explicit === null ? previousRow + 1 : Number(explicit);
    if (!Number.isInteger(rowNumber) || rowNumber <= previousRow || rowNumber > 1048576)
      fail("XLSX contains invalid or out-of-order rows.");
    previousRow = rowNumber;
    const values = [];
    let previousColumn = -1;
    for (const cell of children(row, "c")) {
      const column = cellColumn(cell.getAttribute("r"), previousColumn + 1, rowNumber);
      if (column < 0 || column <= previousColumn || column >= MAX_COLUMNS)
        fail(`Row ${rowNumber}: invalid, duplicate or too many XLSX columns.`);
      previousColumn = column;
      if (oneChild(cell, "f"))
        fail(`Row ${rowNumber}: formulas are not imported. Paste values into the sheet before exporting.`);
      const type = cell.getAttribute("t") || "n";
      const value = oneChild(cell, "v")?.textContent ?? "";
      let result;
      if (type === "s") {
        if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) >= shared.length)
          fail(`Row ${rowNumber}: invalid XLSX shared string.`);
        result = shared[Number(value)];
      } else if (type === "inlineStr") result = richText(oneChild(cell, "is") || cell);
      else if (type === "n" || type === "str") result = value;
      else if (value === "") result = "";
      else fail(`Row ${rowNumber}: unsupported XLSX cell type ${type}.`);
      values[column] = result;
    }
    if (nonblank(values)) {
      rows.push({ values, line: rowNumber });
      if (rows.length > MAX_INVENTORY_IMPORT_ROWS + 1) fail("Inventory import is limited to 500 data rows.");
    }
  }
  return rows;
}

function integer(value, line, label, optional) {
  const raw = text(value);
  if (optional && !raw) return 0;
  const error = () => fail(`Row ${line}: ${label} must be a whole number from 0 to 999999.`);
  // Reject fractional values exactly, even if Number() would round them to
  // an integer. Allow scientific notation emitted by numeric XLSX cells.
  if (raw.length > 40) error();
  const match = /^(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(raw);
  if (!match) error();
  const fraction = match[2] || "", exponent = Number(match[3] || 0);
  let digits = (match[1] + fraction).replace(/^0+/, "");
  if (!digits) return 0;
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > 40) error();
  const shift = exponent - fraction.length;
  if (shift < 0) {
    const cut = digits.length + shift;
    if (cut <= 0 || /[1-9]/.test(digits.slice(cut))) error();
    digits = digits.slice(0, cut);
  } else {
    if (digits.length + shift > 6) error();
    digits += "0".repeat(shift);
  }
  const number = Number(digits);
  if (!Number.isSafeInteger(number) || number > 999999) error();
  return number;
}
function field(value, line, label, limit) {
  const result = text(value);
  if (result.length > limit || Array.from(result).some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127))
    fail(`Row ${line}: ${label} must be plain text, at most ${limit} characters.`);
  return result;
}

function table(rows) {
  if (!rows.length) fail("The inventory sheet is empty.");
  const header = rows[0], columns = new Map(), seenHeaders = new Set();
  for (let column = 0; column < header.values.length; column++) {
    const raw = text(header.values[column]);
    if (!raw) continue;
    const key = headerKey(raw);
    if (!key) fail(`Row ${header.line}: invalid inventory column header.`);
    const canonical = aliasToField.get(key);
    if (seenHeaders.has(key) || (canonical && columns.has(canonical)))
      fail(`Row ${header.line}: duplicate inventory column ${raw}.`);
    seenHeaders.add(key);
    if (canonical) columns.set(canonical, column);
  }
  if (!columns.has("name") || !columns.has("quantity")) fail("Inventory headers must include Part Name (or Name) and Quantity (or Qty).");
  if (rows.length < 2) fail("Inventory sheet has no data rows.");
  return rows.slice(1).map(({ values, line }) => {
    for (let column = 0; column < values.length; column++) {
      if (text(values[column]) && !text(header.values[column])) fail(`Row ${line}: data in a column without a header.`);
    }
    const get = name => values[columns.get(name)];
    const name = field(get("name"), line, "Part Name", 120);
    if (!name) fail(`Row ${line}: Part Name is required.`);
    return {
      name,
      sku: field(get("sku"), line, "Part Number", 100),
      category: field(get("category"), line, "Category", 100),
      location: field(get("location"), line, "Location", 100),
      quantity: integer(get("quantity"), line, "Quantity", false),
      minimum: integer(get("minimum"), line, "Minimum stock", true),
    };
  });
}

/**
 * Read a CSV or first Excel/Google Sheets XLSX worksheet, returning only
 * validated inventory rows. Throw on any invalid row; callers can preview
 * and commit the whole result atomically.
 */
export async function parseInventoryFile(filename, input) {
  const bytes = await asBytes(input);
  const extension = String(filename).trim().toLowerCase();
  if (extension.endsWith(".csv")) return table(parseCsv(bytes));
  if (extension.endsWith(".xlsx")) return table(parseXlsx(bytes));
  fail("Choose a .csv or .xlsx inventory file (export from Excel or Google Sheets).");
}
