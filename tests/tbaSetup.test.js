import {beforeEach,describe,expect,it} from "vitest";
import {parseTbaReadKey,readTbaKeyFile,selectedTbaCode,saveTbaCode,saveLocalTbaReadKey} from "../src/core/tbaSetup.js";
beforeEach(()=>localStorage.clear());
describe("local TBA setup",()=>{
 it("trims a single key and rejects multiple lines, blank or large files",async()=>{
   expect(parseTbaReadKey("\uFEFF  sampleKey123\r\n")).toBe("sampleKey123");
   for(const bad of ["","abc def","a\nb","x".repeat(257)])expect(()=>parseTbaReadKey(bad)).toThrow();
   expect(await readTbaKeyFile({name:"TBA.TXT",size:12,text:async()=>"sampleKey\n"})).toBe("sampleKey");
   await expect(readTbaKeyFile({name:"bad.csv",size:10,text:async()=>"key"})).rejects.toThrow();
   await expect(readTbaKeyFile({name:"key.txt",size:2049})).rejects.toThrow();
 });
 it("remembers a code only for the active event, rejects conflicts",()=>{
   const a={name:"Belleville",matches:[]};expect(saveTbaCode(a,"2026MIBEL")).toBe(true);
   expect(selectedTbaCode(a)).toBe("2026mibel");
   expect(selectedTbaCode({name:"Jackson",matches:[]})).toBe("");
   const b={name:"Belleville",matches:[{id:"2026mibel_qm1"}]};
   expect(saveTbaCode(b,"2026other")).toBe(false);
   expect(selectedTbaCode(b)).toBe("2026mibel");
   expect(selectedTbaCode({name:"Belleville",matches:[{id:"2026other_qm1"},{id:"2026mibel_qm2"}]})).toBe("");
 });
 it("saves only local key, not the pit record",()=>{const c={};saveLocalTbaReadKey(c," testKey ");expect(c.tbaapikey).toBe("testKey");expect(localStorage.getItem("tbaapikey")).toBe("testKey");expect(localStorage.getItem("team6344-event-desk-v1")).toBeNull();});
});
