import { useEffect, useState, FormEvent } from 'react';
import { api, ApiError, downloadPdf } from '../api/client';
import { Reservation, Client, Chambre, Service } from '../types';
import { PageHeader } from '../components/Layout';
import { Modal, StatusBadge, fmtMoney, fmtDate, fmtDateTime } from '../components/ui';
import { useAuth } from '../context/AuthContext';

export default function Reservations() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Administrateur';
  const [list, setList] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statut, setStatut] = useState('');
  const [modalNew, setModalNew] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (statut) params.set('statut', statut);
    try {
      setList(await api.get<Reservation[]>(`/reservations?${params.toString()}`));
    } catch {
      setList([]);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [search, statut]);

  function clientLabel(r: Reservation) {
    return r.type_client === 'Morale' ? r.client_entreprise : `${r.client_nom} ${r.client_prenom || ''}`;
  }

  return (
    <>
      <PageHeader title="Réservations" actions={<button className="btn btn-brass" onClick={() => setModalNew(true)}>+ Nouvelle réservation</button>} />
      <div className="page-content">
        <div className="toolbar">
          <input className="search-input" placeholder="Référence, client, chambre…" value={search} onChange={e => setSearch(e.target.value)} />
          <div className="filter-tabs">
            {['', 'Réservée', 'Confirmée', 'CheckIn', 'CheckOut', 'Annulée'].map(s => (
              <button key={s} className={`filter-tab ${statut === s ? 'active' : ''}`} onClick={() => setStatut(s)}>{s || 'Toutes'}</button>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>Réf.</th><th>Client</th><th>Chambre</th><th>Arrivée</th><th>Départ</th><th>Montant</th><th>Statut</th><th></th></tr>
              </thead>
              <tbody>
                {loading ? <tr className="empty-row"><td colSpan={8}>Chargement…</td></tr> :
                  list.length === 0 ? <tr className="empty-row"><td colSpan={8}>Aucune réservation</td></tr> :
                  list.map(r => (
                    <tr key={r.id_reservation} style={{ cursor: 'pointer' }} onClick={() => setDetailId(r.id_reservation)}>
                      <td className="mono">{r.reference}</td>
                      <td>{clientLabel(r)}</td>
                      <td>{r.num_chambre} <span className="text-muted">({r.type_libelle})</span></td>
                      <td>{fmtDate(r.date_arrivee)}</td>
                      <td>{fmtDate(r.date_depart)}</td>
                      <td>{fmtMoney(r.montant_total)}</td>
                      <td><StatusBadge value={r.statut} /></td>
                      <td className="text-right"><button className="btn btn-outline btn-sm">Voir</button></td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {modalNew && <NewReservationModal onClose={() => setModalNew(false)} onCreated={() => { setModalNew(false); load(); }} />}
      {detailId && <ReservationDetailModal id={detailId} onClose={() => setDetailId(null)} onChanged={load} />}
    </>
  );
}

// ---------------------------------------------------------------------------

function NewReservationModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [clients, setClients] = useState<Client[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [clientSearch, setClientSearch] = useState('');
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [dateArrivee, setDateArrivee] = useState('');
  const [dateDepart, setDateDepart] = useState('');
  const [dispo, setDispo] = useState<Chambre[]>([]);
  const [selectedChambre, setSelectedChambre] = useState<number | null>(null);
  const [selectedServices, setSelectedServices] = useState<Record<number, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    api.get<Service[]>('/services').then(setServices);
  }, []);

  useEffect(() => {
    if (clientSearch.length < 1) { setClients([]); return; }
    const t = setTimeout(() => {
      api.get<Client[]>(`/clients?search=${encodeURIComponent(clientSearch)}`).then(setClients);
    }, 200);
    return () => clearTimeout(t);
  }, [clientSearch]);

  async function checkDispo() {
    if (!dateArrivee || !dateDepart) return;
    setChecking(true);
    setSelectedChambre(null);
    try {
      const rooms = await api.get<Chambre[]>(`/chambres/disponibles?date_arrivee=${dateArrivee}&date_depart=${dateDepart}`);
      setDispo(rooms);
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => { if (dateArrivee && dateDepart) checkDispo(); }, [dateArrivee, dateDepart]);

  const nuits = dateArrivee && dateDepart
    ? Math.max(Math.round((new Date(dateDepart).getTime() - new Date(dateArrivee).getTime()) / 86400000), 0)
    : 0;
  const chambreChoisie = dispo.find(c => c.id_chambre === selectedChambre);
  const montantChambre = chambreChoisie ? nuits * (chambreChoisie.prix_nuit || 0) : 0;
  const montantServices = Object.entries(selectedServices).reduce((sum, [id, qte]) => {
    const s = services.find(sv => sv.id_service === Number(id));
    return sum + (s ? s.prix * qte : 0);
  }, 0);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!selectedClient) return setError('Sélectionnez un client');
    if (!selectedChambre) return setError('Sélectionnez une chambre disponible');
    const fd = new FormData(e.currentTarget);
    const servicesPayload = Object.entries(selectedServices).filter(([, q]) => q > 0).map(([id_service, quantite]) => ({ id_service: Number(id_service), quantite }));
    try {
      await api.post('/reservations', {
        id_client: selectedClient.id_client,
        id_chambre: selectedChambre,
        date_arrivee: dateArrivee,
        date_depart: dateDepart,
        nb_personne: Number(fd.get('nb_personne')),
        canal_reservation: fd.get('canal_reservation'),
        remarque: fd.get('remarque'),
        services: servicesPayload,
      });
      onCreated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur lors de la création');
    }
  }

  return (
    <Modal title="Nouvelle réservation" onClose={onClose} wide>
      {error && <div className="alert alert-danger">{error}</div>}
      <form onSubmit={submit}>
        <div className="section-title">Client</div>
        {selectedClient ? (
          <div className="card card-pad" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div>
              <strong>{selectedClient.type_client === 'Morale' ? selectedClient.entreprise : `${selectedClient.nom} ${selectedClient.prenom || ''}`}</strong>
              <div className="text-muted" style={{ fontSize: 12 }}>{selectedClient.telephone}</div>
            </div>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setSelectedClient(null)}>Changer</button>
          </div>
        ) : (
          <div style={{ marginBottom: 14 }}>
            <input placeholder="Rechercher un client par nom, entreprise, téléphone…" value={clientSearch} onChange={e => setClientSearch(e.target.value)} />
            {clients.length > 0 && (
              <div className="card" style={{ marginTop: 6, maxHeight: 180, overflowY: 'auto' }}>
                {clients.map(c => (
                  <div key={c.id_client} style={{ padding: '9px 14px', cursor: 'pointer', borderBottom: '1px solid var(--border)' }}
                    onClick={() => { setSelectedClient(c); setClientSearch(''); setClients([]); }}>
                    <strong>{c.type_client === 'Morale' ? c.entreprise : `${c.nom} ${c.prenom || ''}`}</strong>
                    <span className="text-muted" style={{ marginLeft: 8, fontSize: 12 }}>{c.telephone}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="hint" style={{ marginTop: 6 }}>Aucun client trouvé ? Créez-le d'abord depuis la page Clients.</div>
          </div>
        )}

        <div className="section-title">Séjour</div>
        <div className="form-grid">
          <div className="form-field"><label>Date d'arrivée</label><input type="date" value={dateArrivee} onChange={e => setDateArrivee(e.target.value)} required /></div>
          <div className="form-field"><label>Date de départ</label><input type="date" value={dateDepart} onChange={e => setDateDepart(e.target.value)} required /></div>
          <div className="form-field"><label>Nombre de personnes</label><input name="nb_personne" type="number" min={1} defaultValue={1} /></div>
          <div className="form-field">
            <label>Canal de réservation</label>
            <select name="canal_reservation" defaultValue="Direct">
              <option>Direct</option><option>Téléphone</option><option>Site web</option><option>Agence</option>
            </select>
          </div>
        </div>

        {dateArrivee && dateDepart && (
          <div style={{ marginTop: 14 }}>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink-800)' }}>Chambres disponibles ({nuits} nuit{nuits > 1 ? 's' : ''})</label>
            {checking ? <div className="text-muted" style={{ padding: 10 }}>Vérification…</div> : (
              <div className="room-grid" style={{ marginTop: 8 }}>
                {dispo.map(c => (
                  <div key={c.id_chambre}
                    className={`room-tile libre`}
                    style={{ outline: selectedChambre === c.id_chambre ? '2px solid var(--brass-500)' : 'none', padding: 12 }}
                    onClick={() => setSelectedChambre(c.id_chambre)}>
                    <div className="num" style={{ fontSize: 16 }}>{c.num_chambre}</div>
                    <div className="type">{c.type_libelle}</div>
                    <div className="price">{fmtMoney(c.prix_nuit)}/nuit</div>
                  </div>
                ))}
                {dispo.length === 0 && <div className="text-muted">Aucune chambre disponible sur cette période.</div>}
              </div>
            )}
          </div>
        )}

        {services.length > 0 && (
          <>
            <div className="section-title">Services additionnels (optionnel)</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {services.map(s => (
                <div key={s.id_service} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <input type="checkbox"
                    checked={!!selectedServices[s.id_service]}
                    onChange={e => setSelectedServices(prev => ({ ...prev, [s.id_service]: e.target.checked ? 1 : 0 }))}
                    style={{ width: 'auto' }} />
                  <span style={{ flex: 1 }}>{s.nom_service} — {fmtMoney(s.prix)}</span>
                  {!!selectedServices[s.id_service] && (
                    <input type="number" min={1} value={selectedServices[s.id_service]} style={{ width: 70 }}
                      onChange={e => setSelectedServices(prev => ({ ...prev, [s.id_service]: Number(e.target.value) }))} />
                  )}
                </div>
              ))}
            </div>
          </>
        )}

        <div className="form-field full" style={{ marginTop: 14 }}>
          <label>Remarque</label>
          <textarea name="remarque" />
        </div>

        {selectedChambre && (
          <div className="card card-pad" style={{ marginTop: 16, background: 'var(--ink-50)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Hébergement ({nuits} nuit{nuits > 1 ? 's' : ''})</span><strong>{fmtMoney(montantChambre)}</strong></div>
            {montantServices > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}><span>Services</span><strong>{fmtMoney(montantServices)}</strong></div>}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border)', fontSize: 15 }}>
              <span>Total estimé</span><strong>{fmtMoney(montantChambre + montantServices)}</strong>
            </div>
          </div>
        )}

        <div className="form-actions">
          <button type="button" className="btn btn-outline" onClick={onClose}>Annuler</button>
          <button type="submit" className="btn btn-brass">Créer la réservation</button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------

function ReservationDetailModal({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const [data, setData] = useState<Reservation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      setData(await api.get<Reservation>(`/reservations/${id}`));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, [id]);

  async function doAction(action: string, body?: unknown) {
    setError(null);
    setBusy(true);
    try {
      await api.post(`/reservations/${id}/${action}`, body);
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur');
    } finally {
      setBusy(false);
    }
  }

  if (loading || !data) return <Modal title="Réservation" onClose={onClose}><div className="loading-center">Chargement…</div></Modal>;

  const clientLabel = data.type_client === 'Morale' ? data.client_entreprise : `${data.client_nom} ${data.client_prenom || ''}`;

  return (
    <Modal title={`Réservation ${data.reference}`} onClose={onClose} wide>
      {error && <div className="alert alert-danger">{error}</div>}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
        <StatusBadge value={data.statut} />
        <div className="timeline-actions">
          {data.statut === 'Réservée' && <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => doAction('confirmer')}>Confirmer</button>}
          {(data.statut === 'Réservée' || data.statut === 'Confirmée') && <button className="btn btn-brass btn-sm" disabled={busy} onClick={() => doAction('checkin')}>Check-in</button>}
          {data.statut === 'CheckIn' && <button className="btn btn-brass btn-sm" disabled={busy} onClick={() => doAction('checkout')}>Check-out</button>}
          {data.statut === 'CheckIn' && (data.solde || 0) > 0 && <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => doAction('checkout', { credit: true })}>Check-out (crédit)</button>}
          {data.statut === 'CheckOut' && <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => doAction('undo-checkout')}>Annuler check-out</button>}
          {(data.statut === 'Réservée' || data.statut === 'Confirmée') && <button className="btn btn-danger btn-sm" disabled={busy} onClick={() => doAction('annuler')}>Annuler</button>}
        </div>
      </div>

      <div className="detail-grid">
        <div className="detail-block">
          <div className="k">Client</div><div className="v">{clientLabel} {data.type_client === 'Morale' && <span className="badge badge-info" style={{ marginLeft: 6 }}>Morale</span>}</div>
          <div className="k">Chambre</div><div className="v">{data.num_chambre} — {data.type_libelle}</div>
          <div className="k">Personnes</div><div className="v">{data.nb_personne}</div>
        </div>
        <div className="detail-block">
          <div className="k">Arrivée</div><div className="v">{fmtDate(data.date_arrivee)}</div>
          <div className="k">Départ</div><div className="v">{fmtDate(data.date_depart)}</div>
          <div className="k">Canal</div><div className="v">{data.canal_reservation}</div>
        </div>
      </div>

      {data.services && data.services.length > 0 && (
        <>
          <div className="section-title">Services consommés</div>
          <table className="data-table">
            <tbody>
              {data.services.map(s => (
                <tr key={s.id_res_service}>
                  <td>{s.nom_service}</td>
                  <td className="text-muted">×{s.quantite}</td>
                  <td className="text-right">{fmtMoney(s.quantite * s.prix_unitaire)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <div className="section-title">Paiement</div>
      <div className="detail-grid">
        <div className="detail-block"><div className="k">Montant total</div><div className="v" style={{ fontSize: 18, fontWeight: 700 }}>{fmtMoney(data.montant_total)}</div></div>
        <div className="detail-block"><div className="k">Solde restant</div><div className="v" style={{ fontSize: 18, fontWeight: 700, color: (data.solde || 0) > 0 ? 'var(--danger)' : 'var(--success)' }}>{fmtMoney(data.solde)}</div></div>
      </div>
      {data.paiements && data.paiements.length > 0 && (
        <table className="data-table">
          <tbody>
            {data.paiements.map(p => (
              <tr key={p.id_paiement}>
                <td>{fmtDateTime(p.date_paiement)}</td>
                <td>{p.mode_paiement}</td>
                <td>{p.type_paiement}</td>
                <td className="text-right">{fmtMoney(p.montant)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {data.remarque && (
        <>
          <div className="section-title">Remarque</div>
          <p className="text-muted">{data.remarque}</p>
        </>
      )}
    </Modal>
  );
}
