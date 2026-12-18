# Jeevika marketplace

The React storefront and Seller Hub use a same-origin Express API and MySQL database. The Seller Hub is available at `/admin`. Orders, product photos, inventory and seller access are stored in the database.

## Run locally

1. Create an empty `jeevika` database in MySQL. Copy `.env.example` to `.env` and set `DATABASE_URL`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Choose an initial administrator password with at least 12 characters.
2. Run `npm ci` and start `npm run dev:api` and `npm run dev` in separate terminals. Vite proxies `/api` to port `4000`.
3. Open `http://localhost:5173/admin` and sign in with the administrator credentials. The first API startup creates the schema and loads the published catalog snapshot.

The initial administrator password is saved in MySQL at account creation. To change it locally, keep `ADMIN_EMAIL` set to the existing administrator, save the new `ADMIN_PASSWORD` in `.env`, and run `npm run admin:reset-local`. This signs out existing administrator sessions.

Run `npm run build` and `npm start` to serve the built storefront and the API on one port. Leave `NODE_ENV=development` for local HTTP because production sessions require HTTPS.

## Catalog, inventory and sellers

The bundled CSV is a snapshot from Jeevika’s [published product sheet](https://docs.google.com/spreadsheets/d/e/2PACX-1vTYE7POoK6PneB7Px_KnlnBhDnl9y0nZHebhLvZGeweWRccbwiZI_aaSbOl7aiIzPKWPAYs8lOf7Lll/pub?output=csv). It contains product content, pack sizes and SKUs. Enter the approved selling price and the quantity ready to sell for each pack in **Seller Hub → Products**. When a pack has no selling price it displays **Price on request**.

To manage the whole store centrally, leave products assigned to **Jeevika team**. To delegate, create accounts under **Sellers** and assign products to them. Producer groups can create products and manage their own listings, stock, orders and sales. The central administrator can access the whole store. Orders are assigned to the producer group at checkout and buyers check out separately for each group. Online payments go to Jeevika’s configured Razorpay merchant account.

See [Managing products](docs/HOW-TO-MANAGE-PRODUCTS.md) for the CSV import, optional price and stock columns within pack entries, and how to refresh content while preserving inventory.

## Deploy to Railway

Keep the app and MySQL in the same Railway environment. Use the private `MYSQL_URL` reference with a host ending in `.railway.internal`. The driver allows MySQL authentication key retrieval only on this [private network](https://docs.railway.com/networking/private-networking/how-it-works). The public TCP proxy is outside this configuration.

1. Create a Railway project with a GitHub service pointed at this repository’s root and add a separate MySQL service. Railway builds the root `Dockerfile`. Set `DATABASE_URL=${{MySQL.MYSQL_URL}}` on the app service, using your database service’s actual name in the reference. [Railway MySQL](https://docs.railway.com/databases/mysql)
2. Set `ADMIN_EMAIL`, `ADMIN_PASSWORD` and optionally `ADMIN_NAME`. The app creates the administrator on first startup. Keep deployment secrets in Railway’s app variables. Generate the app’s public domain and set its health check path to `/api/health`. The server uses Railway’s `PORT`. [Railway health checks](https://docs.railway.com/deployments/healthchecks)
3. Configure `SHIPPING_FEE_INR` and `FREE_SHIPPING_MIN_INR` for your delivery policy. Set `COD_ENABLED=true` when the courier is ready to collect cash. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` for online checkout. Register `https://<app-domain>/api/payments/razorpay/webhook` for `payment.captured` and `refund.processed`. Enable automatic capture and verify a test-mode payment and refund before using live keys. [Razorpay Checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps) · [Webhook validation](https://razorpay.com/docs/webhooks/validate-test)
4. Sign in, enter approved prices and counts, assign products as needed, then verify a checkout and fulfillment on the Railway domain. Enable database backups for orders and product photos. The demo orders are gone. New reports are populated by actual orders and payment statuses.

For dispatch, enter the courier and tracking number when marking an order as shipped. Buyers can revisit the private checkout link for payment and delivery status. For a cancelled prepaid order or payment captured after a reservation expires, issue a full refund in the Razorpay dashboard using the payment reference shown in Seller Hub. The refund webhook updates the order after processing.
