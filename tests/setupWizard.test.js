import {describe,it,expect} from "vitest";
import {wizardShouldOpen,hubReadiness,clientReadiness} from "../src/app/setupWizard.js";
import {safeEventTransition} from "../src/cards/builtin/eventDeskCard.js";
describe("wizard readiness and migration",()=>{
 it("starts fresh but leaves an existing configured role alone",()=>{
   expect(wizardShouldOpen(null,"")).toBe(true);
   expect(wizardShouldOpen(null,"hub")).toBe(false);
   expect(wizardShouldOpen(null,"spoke")).toBe(false);
   expect(wizardShouldOpen({mode:"spoke",step:2,done:false},"spoke")).toBe(true);
   expect(wizardShouldOpen({done:true},"spoke")).toBe(false);
 });
 it("requires exactly the three distinct approved, paired and durably configured roles",()=>{
   const desk={name:"Belleville",matches:[{}]},battery=[{label:"Marty"}];
   const rows=["mechanical","electrical","controls"].map(assignedRole=>({assignedRole,approved:true,paired:true,connected:true,configurationReady:true}));
   expect(hubReadiness(desk,6344,"all",battery,rows,true).every(x=>x.ok)).toBe(true);
   rows[2].assignedRole="electrical";
   expect(hubReadiness(desk,6344,"all",battery,rows,true).every(x=>x.ok)).toBe(false);
   rows[2].assignedRole="controls";rows[2].configurationReady=false;
   expect(hubReadiness(desk,6344,"all",battery,rows,true).at(-1).text).toBe("2/3 Conduits ready");
 });
 it("does not mark a paired or historical client ready without confirmed current configuration",()=>{
   const desk={name:"Belleville",matches:[{}]},base={selected:"x",setupAssigned:"controls",setupPreviouslyConfirmed:true};
   expect(clientReadiness({...base,setupReady:false},desk).every(x=>x.ok)).toBe(false);
   expect(clientReadiness({...base,setupReady:true},desk).every(x=>x.ok)).toBe(true);
   expect(clientReadiness({...base,setupReady:true},{name:"",matches:[]}).every(x=>x.ok)).toBe(false);
 });
 it("blocks relabeling a previous event with existing match records",()=>{
   expect(safeEventTransition({name:"Old",matches:[{}]},"New")).toBe(false);
   expect(safeEventTransition({name:"Old",matches:[{}]},"Old")).toBe(true);
   expect(safeEventTransition({name:"Old",matches:[]},"New")).toBe(true);
 });
});
