# Managing the Jeevika catalog

Use **Seller Hub → Products** to set a product’s name, description, photos, visibility, producer group, and pack pricing and stock. Stock refers to the number of packs ready to ship. Each pack size has its own count. Leave stock at zero until its selling price and quantity are approved. On checkout the API reserves stock and calculates the payable total using the database price.

## Import the published sheet

The app loads `docs/products-sheet.csv` when the database has no existing products. The published Google Sheet can also be checked or imported explicitly using the database connection from `.env` or your service environment.

```bash
npm run import:catalog -- --sheet --check
npm run import:catalog -- --sheet
npm run import:catalog -- --sheet --refresh-content
```

Pass a local CSV file path in place of `--sheet` to import an export from Google Sheets. `--check` verifies the sheet and summarizes the rows without touching the database. The default import adds new products. `--refresh-content` also updates existing product descriptions, photos and pack labels. Existing pack prices, counts, visibility and producer-group assignments are preserved. A missing row or pack stays in the database. Hide products or remove retired packs in Seller Hub.

## Pack sizes and photos

Put each pack on a separate line in the **Pack Sizes** cell. Keep the SKU stable between imports. For a new pack, you can supply an approved price, MRP and quantity after the SKU.

```text
500 g Pack | JV-GIN-05 | 140 | 175 | 20
1 kg Pack | JV-GIN-10 | 260 | 320 | 8
```

These numbers illustrate the format. Existing sheet entries with `label | SKU` start with zero price and zero stock. Put `No` in **Show** before the first import to start a product hidden. Put `No` in **In Stock** to import that product with zero available packs. For images, use HTTPS URLs, public Google Drive photo links, or filenames of assets already in `public/`. Photos added through Seller Hub are stored in MySQL.
