const mysql = require('mysql2/promise');

const pool = mysql.createPool({ 
  allowPublicKeyRetrieval: process.env.DB_HOST === '127.0.0.1',
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'pocket_supply',
  connectionLimit: 10
});

async function query(sql, parameters = [], connection = pool) {
  const [rows] = await connection.execute(sql, parameters);
  return rows;
}

module.exports = { pool, query };
