const PDFDocument = require('pdfkit');

/**
 * Génère un ticket de caisse au format thermique (58mm / ~164pt de large).
 * Retourne un Buffer PDF.
 */
function genererTicket({ hotel, facture, reservation, paiements }) {
  return new Promise((resolve, reject) => {
    const WIDTH = 164; // ~58mm
    const HEIGHT = 320; // hauteur généreuse, imprimante thermique coupe après le contenu
    const doc = new PDFDocument({ size: [WIDTH, HEIGHT], margin: 8 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const devise = hotel.devise || 'Ar';
    const fmt = (n) => Math.round(Number(n || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ' + devise;
    const line = () => doc.moveTo(8, doc.y).lineTo(WIDTH - 8, doc.y).dash(1, { space: 1 }).stroke().undash().moveDown(0.3);

    if (hotel.logo) {
      try {
        const logoData = hotel.logo.includes('base64,') ? hotel.logo.split('base64,')[1] : hotel.logo;
        const imgBuffer = Buffer.from(logoData, 'base64');
        doc.image(imgBuffer, (WIDTH - 50) / 2, 8, { fit: [50, 35] });
        doc.y = 46;
      } catch (err) {
        console.error('Erreur affichage logo ticket:', err);
      }
    }

    doc.font('Helvetica-Bold').fontSize(10).text(hotel.nom_hotel || 'Hôtel', { align: 'center' });
    doc.font('Helvetica').fontSize(6.5);
    if (hotel.adresse) doc.text(hotel.adresse, { align: 'center' });
    if (hotel.telephone) doc.text('Tél: ' + hotel.telephone, { align: 'center' });
    if (hotel.nif) doc.text('NIF: ' + hotel.nif, { align: 'center' });
    doc.moveDown(0.5);
    line();

    doc.font('Helvetica-Bold').fontSize(8).text(`Ticket N° ${facture.num_facture}`, { align: 'center' });
    doc.font('Helvetica').fontSize(6.5).text(new Date(facture.date_facture).toLocaleString('fr-FR'), { align: 'center' });
    doc.moveDown(0.3);
    line();

    doc.font('Helvetica').fontSize(7);
    doc.text(`Réf. résa: ${reservation.reference}`);
    doc.text(`Chambre: ${reservation.num_chambre} (${reservation.type_libelle})`);
    doc.text(`Client: ${reservation.type_client === 'Morale' ? reservation.client_entreprise : (reservation.client_nom + ' ' + reservation.client_prenom)}`);
    doc.text(`Séjour: ${reservation.date_arrivee.slice(0,10)} - ${reservation.date_depart.slice(0,10)}`);
    doc.moveDown(0.3);
    line();

    doc.font('Helvetica-Bold').fontSize(7).text('Montant total');
    doc.font('Helvetica').fontSize(8).text(fmt(facture.montant_total), { align: 'right' });
    if (facture.remise > 0) {
      doc.fontSize(7).text(`Remise: -${fmt(facture.remise)}`, { align: 'right' });
      doc.font('Helvetica-Bold').fontSize(8).text('Net à payer: ' + fmt(facture.montant_net), { align: 'right' });
    }
    doc.moveDown(0.3);
    line();

    if (paiements && paiements.length) {
      doc.font('Helvetica-Bold').fontSize(7).text('Paiements');
      doc.font('Helvetica').fontSize(6.5);
      paiements.forEach(p => {
        doc.text(`${p.mode_paiement} (${p.type_paiement}): ${fmt(p.montant)}`);
      });
      doc.moveDown(0.3);
      line();
    }

    doc.font('Helvetica-Bold').fontSize(7).text(`Statut: ${facture.statut}`, { align: 'center' });
    doc.moveDown(0.5);
    doc.font('Helvetica-Oblique').fontSize(6.5).text(hotel.message_facture || 'Merci de votre confiance !', { align: 'center' });

    doc.end();
  });
}

module.exports = { genererTicket };
