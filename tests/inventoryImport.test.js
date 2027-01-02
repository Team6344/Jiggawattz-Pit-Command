import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { parseInventoryFile, MAX_INVENTORY_IMPORT_BYTES } from "../src/data/inventoryImport.js";

const bytes = input => new TextEncoder().encode(input);
const parse = input => parseInventoryFile("parts.csv", bytes(input));
const fixtures = name => readFileSync(`tests/fixtures/${name}`);
const record = (name, quantity, extra = {}) => ({ name, sku: "", category: "", location: "", quantity, minimum: 0, ...extra });
const xml = source => strToU8(source);
const wsNamespace = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
function worksheet(content) { return xml(`<worksheet ${wsNamespace}><sheetData>${content}</sheetData></worksheet>`); }
const header = '<row r="1"><c r="A1" t="inlineStr"><is><t>Name</t></is></c><c r="B1" t="inlineStr"><is><t>Quantity</t></is></c></row>';
function xlsx(content, extraFiles = {}, relationship = "worksheets/chosen.xml") {
  return zipSync({
    "xl/workbook.xml": xml(`<workbook ${wsNamespace} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Inventory" sheetId="2" r:id="rId2"/><sheet name="Ignore" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": xml(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="${relationship}"/></Relationships>`),
    "xl/worksheets/chosen.xml": worksheet(content),
    "xl/worksheets/sheet1.xml": worksheet('<row r="1"><c r="A1"><f>1+1</f><v>2</v></c></row>'),
    ...extraFiles,
  });
}

describe("inventory CSV import", () => {
  it("supports UTF-8 BOM, CRLF, normalized header aliases, commas and escaped quotes", async () => {
    const rows = await parse('\uFEFF Part Name ,Part #,Category,Bin,Qty,Minimum Stock,Notes\r\n"Wheel, 4 """,0001,Mechanical," A-2 ",12,3,"note\r\nfor import"\r\n WAGO 221 ,,Electrical,B-2,0,\r\n,,\r\n');
    expect(rows).toEqual([
      record('Wheel, 4 "', 12, { sku: "0001", category: "Mechanical", location: "A-2", minimum: 3 }),
      record("WAGO 221", 0, { category: "Electrical", location: "B-2" }),
    ]);
  });
  it("allows optional absent fields and exact integers, including numeric scientific notation", async () => {
    expect(await parse("Item Name,Count\nSwitch,1.00\nWire,1.2e2\nTie,999999\nCap,000\n")).toEqual([
      record("Switch", 1), record("Wire", 120), record("Tie", 999999), record("Cap", 0),
    ]);
  });
  it.each(["-1", "0.5", "1.0000000000000000001", "1000000", "Infinity", "NaN", "0x10", "", "1e99999999"])("rejects invalid quantities (%s)", async invalid => {
    await expect(parse(`Name,Qty\nValid,1\nInvalid,${invalid}\n`)).rejects.toThrow(/Row 3: Quantity must be a whole number/);
  });
  it("rejects incorrect minimum, missing part name, malformed quotes and header problems", async () => {
    await expect(parse("Name,Qty,Minimum\nWheel,1,-2")).rejects.toThrow(/Row 2: Minimum stock/);
    await expect(parse("Name,Qty\n,2")).rejects.toThrow(/Part Name is required/);
    await expect(parse('Name,Qty\n"wheel,1')).rejects.toThrow(/unclosed CSV quote/);
    await expect(parse('Name,Qty\n"wheel"x,1')).rejects.toThrow(/unexpected text after closing CSV quote/);
    await expect(parse('Name,Qty\nwheel",1')).rejects.toThrow(/unexpected CSV quote/);
    await expect(parse("Name,Quantity,Qty\nWheel,1,2")).rejects.toThrow(/duplicate inventory column/);
    await expect(parse("Name,Qty,Note,NOTE\nWheel,1,a,b")).rejects.toThrow(/duplicate inventory column/);
    await expect(parse("Name,Location\nWheel,A1")).rejects.toThrow(/headers must include/);
    await expect(parse("Name,Qty,\nWheel,1,Unexpected")).rejects.toThrow(/without a header/);
    await expect(parse("Name,Qty")).rejects.toThrow(/no data rows/);
  });
  it("rejects more than 500 data rows and over 2 MiB", async () => {
    const rows = "Name,Qty\n" + Array.from({ length: 500 }, (_, i) => `Part ${i},1\n`).join("");
    expect(await parse(rows)).toHaveLength(500);
    await expect(parse(rows + "extra,1")).rejects.toThrow(/500 data rows/);
    await expect(parseInventoryFile("parts.csv", new Uint8Array(MAX_INVENTORY_IMPORT_BYTES + 1))).rejects.toThrow(/2 MiB/);
  });
  it("rejects invalid UTF-8, unsupported extensions and non-byte inputs", async () => {
    await expect(parseInventoryFile("parts.csv", new Uint8Array([0xff, 0xfe, 0x0a]))).rejects.toThrow(/UTF-8/);
    await expect(parseInventoryFile("parts.xlsm", bytes("Name,Qty"))).rejects.toThrow(/\.csv or \.xlsx/);
    await expect(parseInventoryFile("parts.csv", "Name,Qty")).rejects.toThrow(/could not be read/);
  });
});

describe("inventory XLSX import", () => {
  const expected = [
    record("M8 bearing, flange", 12, { sku: "BRG-008", category: "Mechanical", location: "A-01", minimum: 3 }),
    record("WAGO 221", 0, { sku: "221-413", category: "Electrical", location: "B-07" }),
    record("Cable & ties", 2, { sku: "0001", category: "Electrical", location: "B-05" }),
  ];
  it.each(["inventory-inline.xlsx", "inventory-shared.xlsx"])("imports genuine XLSX spreadsheet %s and ignores later sheet formulas", async name => {
    expect(await parseInventoryFile(name, fixtures(name))).toEqual(expected);
  });
  it("resolves the first worksheet by relationship order, not filename, and supports sparse cell references", async () => {
    const content = header + '<row r="4"><c r="A4" t="inlineStr"><is><r><t>M8</t></r><r><t xml:space="preserve"> bolt</t></r></is></c><c r="B4"><v>3</v></c></row>';
    expect(await parseInventoryFile("parts.xlsx", xlsx(content))).toEqual([record("M8 bolt", 3)]);
  });
  it("rejects formula values even if a cached quantity is present", async () => {
    const content = header + '<row r="2"><c r="A2" t="inlineStr"><is><t>Part</t></is></c><c r="B2"><f>1+1</f><v>2</v></c></row>';
    await expect(parseInventoryFile("parts.xlsx", xlsx(content))).rejects.toThrow(/formulas are not imported/);
  });
  it("rejects ZIP expansion beyond 16 MiB, external references, XML declarations and malformed cell references", async () => {
    const content = header + '<row r="2"><c r="A2" t="inlineStr"><is><t>Part</t></is></c><c r="B2"><v>2</v></c></row>';
    const oversized = xlsx(content, { "xl/worksheets/huge.xml": new Uint8Array(16 * 1024 * 1024 + 1) });
    expect(oversized.length).toBeLessThan(MAX_INVENTORY_IMPORT_BYTES);
    await expect(parseInventoryFile("parts.xlsx", oversized)).rejects.toThrow(/16 MiB/);
    await expect(parseInventoryFile("parts.xlsx", xlsx(content, {}, "https://example.invalid/x"))).rejects.toThrow(/invalid worksheet link/);
    await expect(parseInventoryFile("parts.xlsx", xlsx(content, { "xl/worksheets/chosen.xml": xml('<!DOCTYPE worksheet><worksheet/>') }))).rejects.toThrow(/unsupported XML declaration/);
    await expect(parseInventoryFile("parts.xlsx", xlsx(content.replace('r="B2"', 'r="B3"')))).rejects.toThrow(/invalid XLSX cell reference/);
  });
  it("rejects malformed archive, CRC mismatch and understated directory lengths", async () => {
    await expect(parseInventoryFile("parts.xlsx", bytes("not a zip"))).rejects.toThrow(/Invalid or unsupported XLSX archive/);
    const content = header + '<row r="2"><c r="A2" t="inlineStr"><is><t>Part</t></is></c><c r="B2"><v>2</v></c></row>';
    const corrupt = xlsx(content), view = new DataView(corrupt.buffer, corrupt.byteOffset, corrupt.byteLength);
    const directory = view.getUint32(corrupt.length - 6, true);
    // First central-directory entry is workbook.xml. Spoof its CRC.
    view.setUint32(directory + 16, 0x12345678, true);
    await expect(parseInventoryFile("parts.xlsx", corrupt)).rejects.toThrow(/Invalid or unsupported XLSX archive/);
    const tiny = xlsx(content), tinyView = new DataView(tiny.buffer, tiny.byteOffset, tiny.byteLength);
    const tinyDirectory = tinyView.getUint32(tiny.length - 6, true);
    tinyView.setUint32(tinyDirectory + 24, 1, true);
    await expect(parseInventoryFile("parts.xlsx", tiny)).rejects.toThrow(/Invalid or unsupported XLSX archive/);
  });
});

it("imports the actual editable Excel starter template",async()=>{
 const rows=await parseInventoryFile("Pit-Inventory-Template.xlsx",readFileSync("docs/examples/Pit-Inventory-Template.xlsx"));
 expect(rows.map(r=>[r.name,r.quantity,r.minimum])).toEqual([["M8 bearing",12,3],["WAGO 221",10,2],["Cable ties",50,10]]);
});
