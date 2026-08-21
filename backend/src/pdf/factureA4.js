const PDFDocument = require('pdfkit');

/**
 * Génère une facture A4 professionnelle. Retourne un Buffer PDF.
 */
/**
 * Génère une facture A4 professionnelle. Retourne un Buffer PDF.
 */
function genererFactureA4({ hotel, facture, reservation, services, paiements }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const devise = hotel.devise || 'Ar';
    const fmt = (n) => Math.round(Number(n || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ' + devise;
    const pageWidth = doc.page.width - 80;

    // --- En-tête hôtel ---
    if (hotel.logo) {
      try {
        const logoData = hotel.logo.includes('base64,') ? hotel.logo.split('base64,')[1] : hotel.logo;
        const imgBuffer = Buffer.from(logoData, 'base64');
        doc.image(imgBuffer, 40, 35, { fit: [100, 60] });
        doc.y = 100;
      } catch (err) {
        console.error('Erreur affichage logo A4:', err);
      }
    }

    doc.font('Helvetica-Bold').fontSize(20).fillColor('#1a2b4a').text(hotel.nom_hotel || 'Hôtel', { align: 'left' });
    doc.font('Helvetica').fontSize(9).fillColor('#555');
    if (hotel.adresse) doc.text(hotel.adresse);
    if (hotel.telephone) doc.text('Tél: ' + hotel.telephone);
    if (hotel.email) doc.text('Email: ' + hotel.email);
    if (hotel.nif) doc.text('NIF: ' + hotel.nif + (hotel.stat ? ' | STAT: ' + hotel.stat : ''));
    doc.moveDown(1);

    // Titre Facture
    doc.moveTo(40, doc.y).lineTo(40 + pageWidth, doc.y).strokeColor('#1a2b4a').lineWidth(2).stroke();
    doc.moveDown(0.5);

    doc.font('Helvetica-Bold').fontSize(14).fillColor('#1a2b4a').text(`FACTURE N° ${facture.num_facture}`);
    doc.font('Helvetica').fontSize(9).fillColor('#333');
    doc.text(`Date de facture : ${new Date(facture.date_facture).toLocaleDateString('fr-FR')}`);
    doc.text(`Statut : ${facture.statut}`);
    doc.moveDown(1);

    // Client & Réservation
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#1a2b4a').text('INFORMATIONS CLIENT & SÉJOUR');
    doc.font('Helvetica').fontSize(9.5).fillColor('#222');
    doc.text(`Client : ${reservation.type_client === 'Morale' ? reservation.client_entreprise : (reservation.client_nom + ' ' + (reservation.client_prenom || ''))}`);
    if (reservation.client_telephone) doc.text(`Téléphone : ${reservation.client_telephone}`);
    doc.text(`Référence réservation : ${reservation.reference}`);
    doc.text(`Chambre : N° ${reservation.num_chambre} (${reservation.type_libelle})`);
    doc.text(`Période : Du ${new Date(reservation.date_arrivee).toLocaleDateString('fr-FR')} au ${new Date(reservation.date_depart).toLocaleDateString('fr-FR')}`);
    doc.moveDown(1);

    // Tableau des prestations
    const nuits = Math.max(Math.round((new Date(reservation.date_depart) - new Date(reservation.date_arrivee)) / 86400000), 1);
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#1a2b4a').text('DÉTAILS DES PRESTATIONS');
    doc.moveDown(0.3);

    doc.font('Helvetica-Bold').fontSize(9).fillColor('#1a2b4a');
    doc.text(`• Hébergement : ${reservation.type_libelle} (${nuits} nuit${nuits > 1 ? 's' : ''} à ${fmt(reservation.prix_nuit)}/nuit) = ${fmt(nuits * reservation.prix_nuit)}`);
    
    if (services && services.length) {
      services.forEach(s => {
        doc.text(`• Service : ${s.nom_service} (Qté: ${s.quantite} × ${fmt(s.prix_unitaire)}) = ${fmt(s.quantite * s.prix_unitaire)}`);
      });
    }
    doc.moveDown(1);

    // Totaux
    doc.moveTo(40, doc.y).lineTo(40 + pageWidth, doc.y).strokeColor('#ccc').lineWidth(0.5).stroke();
    doc.moveDown(0.5);

    doc.font('Helvetica-Bold').fontSize(10).fillColor('#1a2b4a').text(`Montant Total Brut : ${fmt(facture.montant_total)}`, { align: 'right' });
    if (facture.remise > 0) {
      doc.font('Helvetica').fontSize(10).fillColor('#d9534f').text(`Remise : -${fmt(facture.remise)}`, { align: 'right' });
    }
    doc.font('Helvetica-Bold').fontSize(12).fillColor('#1a2b4a').text(`NET À PAYER : ${fmt(facture.montant_net)}`, { align: 'right' });
    doc.moveDown(1);

    // Paiements reçus
    if (paiements && paiements.length) {
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#1a2b4a').text('PAIEMENTS REÇUS');
      doc.font('Helvetica').fontSize(9).fillColor('#333');
      paiements.forEach(p => {
        doc.text(`- ${new Date(p.date_paiement).toLocaleDateString('fr-FR')} | ${p.mode_paiement} (${p.type_paiement}) : ${fmt(p.montant)}`);
      });
      doc.moveDown(1);
    }

    doc.font('Helvetica-Oblique').fontSize(9).fillColor('#666').text(hotel.message_facture || 'Merci de votre confiance !', { align: 'center' });

    doc.end();
  });
}

module.exports = { genererFactureA4 };
