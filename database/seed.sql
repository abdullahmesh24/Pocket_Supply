USE pocket_supply;
INSERT IGNORE INTO categories (id,name,slug) VALUES (1,'Phone Cases','cases'),(2,'Chargers','chargers'),(3,'Audio','audio');
INSERT IGNORE INTO products (id,category_id,name,description,price,stock,image,alternate_image) VALUES
(1,1,'Sage Silicone Case','A soft silicone case with a raised edge to protect your screen and camera.',49,32,'sage.webp','sage-alt.webp'),
(2,1,'Clear Armor Case','A clear protective case with cushioned corners and a slim fit.',45,25,'clear.webp','clear-alt.webp'),
(3,1,'Midnight Grip Case','A slim charcoal case with a textured finish for extra grip.',59,22,'midnight.webp','midnight-alt.webp'),
(4,2,'Nano 20W USB-C Charger','A compact USB-C wall charger for everyday use. Charging cable sold separately.',69,42,'nano.webp','nano-alt.webp'),
(5,2,'Braided USB-C Cable','A one-meter braided USB-C cable with reinforced connectors.',35,28,'cable.webp','cable-alt.webp'),
(6,3,'Studio Wireless Earbuds','Wireless earbuds with a compact charging case and three ear tip sizes.',129,19,'earbuds.webp','earbuds-alt.webp');
INSERT IGNORE INTO coupons (code,percent_off,active) VALUES ('POCKET10',10,1);
