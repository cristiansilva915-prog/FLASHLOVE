const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, 'scout.db');

let db;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema();
  }
  return db;
}

function initSchema() {
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS scans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp TEXT NOT NULL DEFAULT (datetime('now')),
      producto_nombre TEXT,
      precio_retail REAL,
      score INTEGER,
      veredicto TEXT,
      margen_neto REAL,
      plataforma_recomendada TEXT,
      imagen_base64 TEXT,
      resultado_json TEXT
    )
  `);
}

function saveScan(scan) {
  const stmt = getDb().prepare(`
    INSERT INTO scans
      (producto_nombre, precio_retail, score, veredicto, margen_neto,
       plataforma_recomendada, imagen_base64, resultado_json)
    VALUES
      (@producto_nombre, @precio_retail, @score, @veredicto, @margen_neto,
       @plataforma_recomendada, @imagen_base64, @resultado_json)
  `);
  const result = stmt.run({
    producto_nombre: scan.producto_nombre || null,
    precio_retail: scan.precio_retail || null,
    score: scan.score || null,
    veredicto: scan.veredicto || null,
    margen_neto: scan.margen_neto || null,
    plataforma_recomendada: scan.plataforma_recomendada || null,
    imagen_base64: scan.imagen_base64 || null,
    resultado_json: scan.resultado_json ? JSON.stringify(scan.resultado_json) : null,
  });
  return result.lastInsertRowid;
}

function getHistory(limit = 50) {
  return getDb()
    .prepare(`SELECT * FROM scans ORDER BY timestamp DESC LIMIT ?`)
    .all(limit)
    .map(row => ({
      ...row,
      resultado_json: row.resultado_json ? JSON.parse(row.resultado_json) : null,
    }));
}

function deleteScan(id) {
  const result = getDb().prepare(`DELETE FROM scans WHERE id = ?`).run(id);
  return result.changes > 0;
}

function getStats() {
  const db = getDb();
  const total = db.prepare(`SELECT COUNT(*) as count FROM scans`).get().count;
  const comprar = db.prepare(`SELECT COUNT(*) as count FROM scans WHERE veredicto = 'COMPRAR'`).get().count;
  const avgMargen = db.prepare(`SELECT AVG(margen_neto) as avg FROM scans WHERE margen_neto IS NOT NULL`).get().avg;
  return {
    totalScans: total,
    pctComprar: total > 0 ? Math.round((comprar / total) * 100) : 0,
    margenPromedio: avgMargen ? Math.round(avgMargen) : 0,
  };
}

module.exports = { saveScan, getHistory, deleteScan, getStats };
