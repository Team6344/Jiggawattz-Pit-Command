import { expect, it, beforeEach } from "vitest";
import { createPitNotesCard } from "../src/cards/builtin/pitNotesCard.js";
import { addItem, loadNotes, registerBatteries, renameBattery, availableBatteries, updateItem, saveBatteryReadings } from "../src/data/pitNotes.js";
import { emptyPeer, capturePeer, materializePeer } from "../src/core/pitSync.js";

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("pitNotesSection", "batteries");
});

function mount() {
  const el = document.createElement("div");
  document.body.appendChild(el);
  createPitNotesCard().render(el, {}, { getCardSettings: () => ({}), getConfig: () => false });
  return el;
}
it("preserves named records, status and voltage and selects known batteries", () => {
  const battery = addItem("batteries", { label: "Dr. Emmett Brown", voltage: "12.6", cycles: "4", status: "ready" });
  addItem("batteries", { label: "Jennifer Parker", status: "charging" });
  const el = mount();
  const picker = el.querySelector("[data-battery-picker]");
  expect(picker.textContent).toContain("Dr. Emmett Brown");
  picker.value = "id:"+battery.id;
  picker.dispatchEvent(new Event("change", { bubbles: true }));
  expect(el.querySelectorAll(".batt-id")).toHaveLength(1);
  expect(el.querySelector(".batt-id").textContent).toBe("Dr. Emmett Brown");
  expect(el.querySelector("[data-start-voltage]").value).toBe("");
  expect(el.querySelector("[data-end-voltage]").disabled).toBe(true);
  expect(el.querySelectorAll(".pit-card input[inputmode=decimal]")).toHaveLength(2);
  expect(el.querySelector('[data-field="cycles"]')).toBeNull();
  expect(el.querySelector(".battery-flag").textContent).toBe("Flag");
  expect(el.querySelector("[data-end-voltage]").placeholder).toBe("Not recorded");
  for(const voltage of el.querySelectorAll(".pit-card input[inputmode=decimal]")){
    expect(voltage.type).toBe("number");
    expect(voltage.min).toBe("0");
    expect(voltage.max).toBe("20");
    for(const key of ["e","E","+","-"]){
      const event=new KeyboardEvent("keydown",{key,bubbles:true,cancelable:true});
      voltage.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    }
    const invalid=new InputEvent("beforeinput",{data:"e",inputType:"insertText",bubbles:true,cancelable:true});
    voltage.dispatchEvent(invalid);expect(invalid.defaultPrevented).toBe(true);
  }
  expect(el.textContent).toContain("0 recorded match uses");
  el.querySelector(".battery-flag input").click();
  expect(loadNotes().batteries[0].flagged).toBe(true);
  expect(availableBatteries().some(b=>b.id===battery.id)).toBe(false);
  el.querySelector(".battery-flag input").click();
  expect(loadNotes().batteries[0].flagged).toBe(false);

  expect(el.textContent).toContain("Last measured 12.6 V");
  el.querySelector(".batt-id").click();
  el.querySelector("[data-battery-names]").value = "The Doc";
  el.querySelector('[data-action="save-roster"]').click();
  expect(loadNotes().batteries[0]).toMatchObject({ id: battery.id, label: "The Doc", voltage:"12.6", cycles:"4", status:"ready" });
  el.remove();
});

it("adds roster entries in one edit, never registers duplicates or assumes readiness", () => {
  const original = addItem("batteries", { label: "Doc Brown", status: "ready", voltage: "12.6" });
  const result = registerBatteries("doc brown\nMarty McFly\n  MARTY  MCFLY\nBiff");
  expect(result).toMatchObject({ ok: true, added: 2, skipped: 2 });
  expect(loadNotes().batteries.map(b => b.label)).toEqual(["Doc Brown","Marty McFly","Biff"]);
  expect(loadNotes().batteries.slice(1).every(b => b.status === "unverified")).toBe(true);
  expect(availableBatteries().map(b => b.id)).toEqual([original.id]);
  expect(renameBattery(original.id, "Biff").ok).toBe(false);
  expect(registerBatteries("    ").ok).toBe(false);
  updateItem("batteries", original.id, { flagged: true });
  expect(availableBatteries()).toEqual([]);
});

it("leaves existing duplicate and unnamed legacy rows intact, but excludes ambiguous ready names", () => {
  addItem("batteries", { label: "Doc" });
  addItem("batteries", { label: "DOC" });
  addItem("batteries", { label: "" });
  expect(availableBatteries()).toEqual([]);
  expect(loadNotes().batteries).toHaveLength(3);
});

it("roster registrations are normal synchronized battery records", () => {
  registerBatteries("Marty McFly");
  const first = loadNotes().batteries[0];
  const backup = {format:"team6344-pitcommand-v1",event:{name:"",matches:[]},notes:loadNotes()};
  const peer = capturePeer(emptyPeer("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"),backup);
  expect(materializePeer(peer).notes.batteries[0]).toEqual(first);
  localStorage.clear();
  registerBatteries("marty mcfly");
  expect(loadNotes().batteries[0].id).toBe(first.id);
});

it("registers named batteries from the card instead of creating blank rows", () => {
  const el = mount();
  el.querySelector('[data-action="add"]').click();
  expect(loadNotes().batteries).toHaveLength(0);
  el.querySelector("[data-battery-names]").value = "Doc Brown\nMarty McFly";
  el.querySelector('[data-action="save-roster"]').click();
  expect(loadNotes().batteries).toHaveLength(2);
  expect(el.querySelectorAll(".batt-id")).toHaveLength(2);
  const picker = el.querySelector("[data-battery-picker]");
  picker.value = "ready";
  picker.dispatchEvent(new Event("change", { bubbles:true }));
  expect(el.querySelectorAll(".batt-id")).toHaveLength(0);
  el.remove();
});


it("syncs only explicitly staged starting voltage; rejects unassigned end readings", () => {
  const doc=addItem("batteries",{label:"Doc",voltage:"12.7",status:"ready"});
  expect(saveBatteryReadings(doc.id,"","12.8","12.1").ok).toBe(false);
  expect(saveBatteryReadings(doc.id,"","12.8","").ok).toBe(true);
  const backup={format:"team6344-pitcommand-v1",event:{name:"",matches:[]},notes:loadNotes()};
  const peer=capturePeer(emptyPeer("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"),backup);
  expect(materializePeer(peer).notes.batteries[0].nextStartVoltage).toBe("12.8");
});
