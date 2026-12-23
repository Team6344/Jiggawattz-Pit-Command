import { expect, it } from "vitest";
import { createPitNotesCard } from "../src/cards/builtin/pitNotesCard.js";
import { addItem, loadNotes } from "../src/data/pitNotes.js";

it("renders and preserves full named batteries without truncation", () => {
  localStorage.clear();
  localStorage.setItem("pitNotesSection", "batteries");
  addItem("batteries", { label: "Dr. Emmett Brown", voltage: "12.6" });
  const el = document.createElement("div");
  document.body.appendChild(el);
  const sdk = { getCardSettings: () => ({}) };
  createPitNotesCard().render(el, {}, sdk);
  expect(el.querySelector(".pit-body").dataset.section).toBe("batteries");
  const field = el.querySelector(".batt-id");
  expect(field.getAttribute("aria-label")).toBe("Battery name or ID");
  expect(field.value).toBe("Dr. Emmett Brown");
  field.focus();
  field.value = "Jennifer Parker";
  field.dispatchEvent(new Event("input", { bubbles: true }));
  expect(loadNotes().batteries[0].label).toBe("Jennifer Parker");
  expect(document.activeElement).toBe(field);
  el.remove();
});
