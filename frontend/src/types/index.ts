export type RoleUtilisateur = 'Administrateur' | 'Réceptionniste' | 'Caissier';

export interface Utilisateur {
  id_utilisateur: number;
  nom: string;
  prenom: string;
  nom_utilisateur: string;
  role: RoleUtilisateur;
  telephone?: string;
  actif: number;
  date_creation?: string;
}

export interface TypeChambre {
  id_type: number;
  libelle: string;
  capacite: number;
  prix_nuit: number;
  description?: string;
}

export type StatutChambre = 'Libre' | 'Réservée' | 'Occupée' | 'Maintenance';

export interface Chambre {
  id_chambre: number;
  num_chambre: string;
  id_type: number;
  etage: number;
  statut: StatutChambre;
  observation?: string;
  type_libelle?: string;
  prix_nuit?: number;
  capacite?: number;
}

export type TypeClient = 'Physique' | 'Morale';

export interface Client {
  id_client: number;
  type_client: TypeClient;
  nom: string;
  prenom?: string;
  entreprise?: string;
  responsable?: string;
  telephone?: string;
  email?: string;
  adresse?: string;
  nif?: string;
  stat?: string;
  date_creation?: string;
}

export interface Service {
  id_service: number;
  nom_service: string;
  prix: number;
  description?: string;
}

export interface ReservationService {
  id_res_service: number;
  id_reservation: number;
  id_service: number;
  quantite: number;
  prix_unitaire: number;
  nom_service?: string;
}

export type StatutReservation = 'Réservée' | 'Confirmée' | 'CheckIn' | 'CheckOut' | 'Annulée';

export interface Reservation {
  id_reservation: number;
  reference: string;
  id_client: number;
  id_chambre: number;
  date_reservation: string;
  date_arrivee: string;
  date_depart: string;
  nb_personne: number;
  canal_reservation: string;
  statut: StatutReservation;
  remarque?: string;
  montant_total: number;
  date_checkin?: string;
  date_checkout?: string;
  num_chambre?: string;
  type_libelle?: string;
  prix_nuit?: number;
  client_nom?: string;
  client_prenom?: string;
  client_entreprise?: string;
  type_client?: TypeClient;
  client_telephone?: string;
  client_email?: string;
  client_nif?: string;
  services?: ReservationService[];
  paiements?: Paiement[];
  total_paye?: number;
  solde?: number;
}

export type ModePaiement = 'Espèces' | 'Carte' | 'Mobile Money' | 'Virement' | 'Chèque';
export type TypePaiement = 'Acompte' | 'Solde' | 'Total';

export interface Paiement {
  id_paiement: number;
  id_reservation: number;
  date_paiement: string;
  montant: number;
  mode_paiement: ModePaiement;
  type_paiement: TypePaiement;
  reference?: string;
  reference_resa?: string;
  num_chambre?: string;
  client_nom?: string;
  client_prenom?: string;
  client_entreprise?: string;
  id_facture?: number;
  num_facture?: string;
  facture_statut?: StatutFacture;
}

export type StatutFacture = 'Payée' | 'Impayée' | 'Partielle' | 'Annulée';

export interface Facture {
  id_facture: number;
  num_facture: string;
  id_reservation: number;
  date_facture: string;
  montant_total: number;
  remise: number;
  montant_net: number;
  statut: StatutFacture;
  reference?: string;
  num_chambre?: string;
  client_nom?: string;
  client_prenom?: string;
  client_entreprise?: string;
  type_client?: TypeClient;
}

export interface ParametreHotel {
  id_hotel?: number;
  nom_hotel: string;
  adresse?: string;
  telephone?: string;
  email?: string;
  site_web?: string;
  devise: string;
  nif?: string;
  stat?: string;
  slogan?: string;
  rcs?: string;
  logo?: string;
  message_facture?: string;
}

export interface DashboardStats {
  totalChambres: number;
  chambresParStatut: { statut: StatutChambre; c: number }[];
  arriveesAujourdhui: number;
  departsAujourdhui: number;
  encaisseAujourdhui: number;
  facturesImpayees: { c: number; total: number };
  reservationsActives: number;
}
