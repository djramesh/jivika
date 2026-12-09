# How to add, change or remove products on the Jeevika website

All products on the website come from one Google Sheet. Change the sheet and the website updates by itself within about **5 minutes**. You don't need to save, publish or press any button.

Each **row** is one product.

---

## Add a product
1. Go to the first empty row at the bottom.
2. Fill in the columns (see the table below). **Name** and **Category** are the most important.
3. In **ID**, type the next number after the last product, for example `11`.

## Change a product
Click the cell and type. Spelling, descriptions, photos and stock can all be changed this way.

## Remove a product
- **To hide it for now** (for example, out of season): set **Show** to `No`. Set it back to `Yes` to bring it back.
- **To remove it for good**: right-click the row number → **Delete row**.

## Mark a product as sold out
Set **In Stock** to `No`. The product stays on the website, but customers can't add it to their bag.

---

## What goes in each column

| Column | What to write | Example |
|---|---|---|
| **ID** | A number. Each product needs its own number. **Don't change it once a product is live**, because the product's web link uses it. | `11` |
| **Show** | `Yes` to show it on the website, `No` to hide it | `Yes` |
| **Name** | Product name | `Ginger` |
| **Scientific Name** | Optional | `Zingiber officinale` |
| **Category** | Spices, Tea, Citrus, Bamboo & Craft, or Agri-Inputs. A new category name creates a new filter button. | `Spices` |
| **Origin** | Where it is grown or made | `Tinsukia, Assam` |
| **Badge** | Short label on the product photo. Optional. | `Best Seller` |
| **In Stock** | `Yes` or `No` | `Yes` |
| **Images** | Photos, **one per line**. The first one is the main photo. | see "Adding photos" |
| **Short Description** | One sentence, shown on the product card | |
| **Description** | A longer paragraph, shown on the product page | |
| **Highlights** | Key points, **one per line** | |
| **Specs** | **One per line**, written as `Name: Value` | `Grade: Export Quality` |
| **Pack Sizes** | **One per line**. Adding a code after a `\|` is optional. | `500 g Pack \| JV-GIN-05` |

**To put several lines in one cell**, press **Alt + Enter** (on a Mac: **Option + Enter**) between lines.

---

## Adding photos
1. Upload the photo to the **Jeevika Product Photos** folder in Google Drive.
2. Right-click the photo → **Share** → **Copy link**.
3. Paste the link into the **Images** cell. For more photos, press Alt + Enter and paste the next link.

The folder must be shared as **"Anyone with the link can view"**, otherwise photos won't show. Photos from the website's existing collection (like `ginger_img.JPG`) can be written by their file name.

---

## If something looks wrong
- **Changes not showing?** Wait 5 minutes, then refresh the website.
- **A product is missing?** Check that **Name** isn't empty and **Show** isn't `No`.
- **A photo is missing?** Check the Drive folder's sharing setting (see above).
- **Do not** rename, reorder or delete the **column titles** in the first row.
- Made a mistake? Click **File → Version history** to restore an earlier version of the sheet.
