# Pocket Supply

Pocket Supply is a phone accessories store for ITAP 4371 E-Commerce. It uses Node.js, Express, EJS, MySQL, and plain CSS and JavaScript.

## Run locally

1. Install Node.js 20 or later and MySQL 8.0.16 or later. Start MySQL.
2. Import `database/schema.sql` and then `database/seed.sql` as a database administrator. You can open and execute the files in MySQL Workbench, or use:

   ```sh
   mysql -u root -p < database/schema.sql
   mysql -u root -p < database/seed.sql
   ```

3. Create a MySQL account for the web application with its own password. In Workbench or the MySQL client, replace the sample password below with your own.

   ```sql
   CREATE USER 'pocket_app'@'localhost' IDENTIFIED BY 'choose-a-unique-password';
   GRANT SELECT, INSERT, UPDATE ON pocket_supply.* TO 'pocket_app'@'localhost';
   ```

4. Copy `.env.example` to `.env`. Set the MySQL username and password. Generate a random value for `SESSION_SECRET` using:

   ```sh
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

5. Run `npm ci`, then `npm start`. Open [http://localhost:3000](http://localhost:3000).
6. Register a customer through the website. For an administrator, add `ADMIN_EMAIL` and `ADMIN_PASSWORD` to your local `.env` and run `npm run admin` once. Sign in using those credentials. The admin password is hashed before it reaches the database. Remove the two admin setup values from `.env` when you finish.

The seed coupon `POCKET10` gives 10% off. Checkout uses simulated cash on delivery. The web sessions and bag are stored in memory for the local single-server demo and are cleared on restart. Orders, products, reviews, and accounts are stored in MySQL. HTTPS deployments should enable secure cookies using `COOKIE_SECURE=true` and use a persistent session store if deployed beyond the local demo.

## Pages and source

| Area | Pages | Source |
|---|---|---|
| Catalog | Home, product details, category listing, search | routes/catalog.js |
| Accounts | Registration, sign-in, profile and password changes | routes/account.js |
| Orders | Shopping bag, checkout, order history, order details, confirmation | routes/orders.js |
| Administration | Products, users, order status, discounts | routes/admin.js |

The related products feature lists up to four active products from the page product's category, excluding the product currently being viewed. The recommendation appears below the product details. EJS partials share common UI. `config/db.js` exposes the parameterized SQL helper. The ER diagram source is in `database/ER_Diagram.dot`.

## Submission

Group Members
Ahmad Althaqafi-202100996
Abdullah Alajmi-202101046
Abdullah Aloraini-202101169
