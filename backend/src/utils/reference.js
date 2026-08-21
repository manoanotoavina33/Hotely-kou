function pad(n, len = 3) {
  return String(n).padStart(len, '0');
}

function todayStamp() {
  const d = new Date();
  return `${d.getFullYear()}${pad(d.getMonth() + 1, 2)}${pad(d.getDate(), 2)}`;
}

/** Génère une référence de réservation type RES-20260814-001 */
function generateReservationRef(db) {
  const stamp = todayStamp();
  const row = db.prepare(
    `SELECT COUNT(*) AS c FROM reservations WHERE reference LIKE ?`
  ).get(`RES-${stamp}-%`);
  return `RES-${stamp}-${pad(row.c + 1)}`;
}

/** Génère un numéro de facture type 20260814-001 */
function generateFactureNum(db) {
  const stamp = todayStamp();
  const row = db.prepare(
    `SELECT COUNT(*) AS c FROM factures WHERE num_facture LIKE ?`
  ).get(`${stamp}-%`);
  return `${stamp}-${pad(row.c + 1)}`;
}

module.exports = { generateReservationRef, generateFactureNum };
