# Pit Inventory — quick reference
**JiggaGrid 2027.1.1 · Team 6344**

**Mechanical / Electrical / Admin → Pit Inventory** is a separate full-screen stock tool.
It is not a match sign-off requirement.

![Pit Inventory landscape](../screenshots/inventory-1280.png)

## Coach and students before competition

1. List packed parts in the [Excel template](../examples/Pit-Inventory-Template.xlsx)
   or [CSV template](../examples/Pit-Inventory-Template.csv): Part Name, Part Number,
   Category, Location, Quantity, Minimum Stock. Part name and quantity are required.
2. In Google Sheets, download as Microsoft Excel (.xlsx) or CSV. Use the first worksheet,
   values only (no formulas), up to 500 parts and 2 MiB.
3. As Admin on the Junction, tap **Import CSV / Excel** and select the file.
   Review the add/skip preview before confirming. Re-importing does not reset existing stock.
4. Confirm the inventory appears on the Mechanical and Electrical Conduits after sync.

## During the event

- Search by name, number, category or storage location.
- **Used 1** records a single part used; **Use…** records a larger quantity.
- **Restock** and **Return** record actual physical stock movements.
- Orange is low stock, red is out of stock. Red **Count needs review** means
  concurrent offline activity created a discrepancy; do not invent a count.
- Admin reviews against the physical bin and chooses **Correct count** with a reason.
- **Movement history** explains where parts went. Admin exports stock and movement CSVs.

![Pit Inventory portrait](../screenshots/inventory-600.png)

Inventory never blocks robot readiness. Keep a verified backup before clearing records.
