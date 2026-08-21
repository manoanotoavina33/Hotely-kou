import { useEffect, useState, FormEvent } from 'react';
import { api, ApiError, downloadPdf } from '../api/client';
import { Facture, Reservation } from '../types';
import { PageHeader } from '../components/Layout';
import { Modal, StatusBadge, fmtMoney, fmtDate } from '../components/ui';
import { useAuth } from '../context/AuthContext';

export default function Factures() {
  const { user } = useAuth();
  const canManage = user?.role === 'Administrateur' || user?.role === 'Caissier';
  const [list, setList] = useState<Facture[]>([]);
  const [loading, setLoading] = useState(true);
  const [statut, setStatut] = useState('');
  const [modalNew, setModalNew] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [editId, setEditId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Facture | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Facture | null>(null);

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (statut) params.set('statut', statut);
    setList(await api.get<Facture[]>(`/factures?${params.toString()}`));
    setLoading(false);
  }
  useEffect(() => { load(); }, [statut]);

  function clientLabel(f: Facture) {
    return f.type_client === 'Morale' ? f.client_entreprise : `${f.client_nom} ${f.client_prenom || ''}`;
  }

  async function telechargerA4(f: Facture) {
    try {
      await downloadPdf(`/factures/${f.id_facture}/document/a4`, `Facture_${f.num_facture}.pdf`);
    } catch (err) {
      console.error(err);
    }
  }
  async function telechargerTicket(f: Facture) {
    try {
      await downloadPdf(`/factures/${f.id_facture}/document/ticket`, `Ticket_${f.num_facture}.pdf`);
    } catch (err) {
      console.error(err);
    }
  }

  return (
    <>
      <PageHeader title="Factures" actions={canManage ? <button className="btn btn-brass" onClick={() => setModalNew(true)}>+ Générer une facture</button> : null} />
      <div className="page-content">
        <div className="toolbar">
          <div className="filter-tabs">
            {['', 'Payée', 'Partielle', 'Impayée'].map(s => (
              <button key={s} className={`filter-tab ${statut === s ? 'active' : ''}`} onClick={() => setStatut(s)}>{s || 'Toutes'}</button>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>N° Facture</th><th>Réf. résa</th><th>Client</th><th>Date</th><th>Montant net</th><th>Statut</th><th></th></tr></thead>
              <tbody>
                {loading ? <tr className="empty-row"><td colSpan={7}>Chargement…</td></tr> :
                  list.length === 0 ? <tr className="empty-row"><td colSpan={7}>Aucune facture</td></tr> :
                  list.map(f => (
                    <tr key={f.id_facture}>
                      <td className="mono">{f.num_facture}</td>
                      <td className="mono text-muted">{f.reference}</td>
                      <td>{clientLabel(f)}</td>
                      <td>{fmtDate(f.date_facture)}</td>
                      <td><strong>{fmtMoney(f.montant_net)}</strong></td>
                      <td><StatusBadge value={f.statut} /></td>
                        <td className="text-right">
                          <button className="btn btn-outline btn-sm" onClick={() => setDetailId(f.id_facture)}>Détail</button>{' '}
                          {canManage && <button className="btn btn-outline btn-sm" onClick={() => setEditId(f.id_facture)}>Modifier</button>}{' '}
                          {canManage && f.statut !== 'Annulée' && <button className="btn btn-outline btn-sm" onClick={() => setCancelTarget(f)}>Annuler</button>}{' '}
                          {canManage && <button className="btn btn-danger btn-sm" onClick={() => setDeleteTarget(f)}>Suppr.</button>}{' '}
                          <button className="btn btn-outline btn-sm" onClick={() => telechargerTicket(f)}>Ticket</button>{' '}
                          <button className="btn btn-brass btn-sm" onClick={() => telechargerA4(f)}>PDF A4</button>
                        </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {modalNew && <NewFactureModal onClose={() => setModalNew(false)} onCreated={() => { setModalNew(false); load(); }} />}
      {detailId && <FactureDetailModal id={detailId} onClose={() => setDetailId(null)} onChanged={load} />}
      {editId && <EditFactureModal id={editId} onClose={() => setEditId(null)} onChanged={load} />}
      {deleteTarget && <ConfirmDeleteModal facture={deleteTarget} onClose={() => setDeleteTarget(null)} onDeleted={load} />}
      {cancelTarget && <ConfirmCancelModal facture={cancelTarget} onClose={() => setCancelTarget(null)} onChanged={load} />}
    </>
  );
}

function NewFactureModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<Reservation[]>([]);
  const [selected, setSelected] = useState<Reservation | null>(null);
  const [remise, setRemise] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (search.length < 1) { setResults([]); return; }
    const t = setTimeout(() => {
      api.get<Reservation[]>(`/reservations?search=${encodeURIComponent(search)}`).then(setResults);
    }, 200);
    return () => clearTimeout(t);
  }, [search]);

  async function selectReservation(r: Reservation) {
    const full = await api.get<Reservation>(`/reservations/${r.id_reservation}`);
    setSelected(full);
    setSearch('');
    setResults([]);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!selected) return;
    try {
      await api.post('/factures', { id_reservation: selected.id_reservation, remise });
      onCreated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur lors de la génération');
    }
  }

  const clientLabel = selected ? (selected.type_client === 'Morale' ? selected.client_entreprise : `${selected.client_nom} ${selected.client_prenom || ''}`) : '';

  return (
    <Modal title="Générer une facture" onClose={onClose}>
      {error && <div className="alert alert-danger">{error}</div>}
      {!selected ? (
        <div>
          <input placeholder="Rechercher une réservation (référence, client, chambre)…" value={search} onChange={e => setSearch(e.target.value)} autoFocus />
          {results.length > 0 && (
            <div className="card" style={{ marginTop: 8, maxHeight: 240, overflowY: 'auto' }}>
              {results.map(r => (
                <div key={r.id_reservation} style={{ padding: '10px 14px', cursor: 'pointer', borderBottom: '1px solid var(--border)' }} onClick={() => selectReservation(r)}>
                  <strong className="mono">{r.reference}</strong> — {r.type_client === 'Morale' ? r.client_entreprise : `${r.client_nom} ${r.client_prenom || ''}`}
                  <div className="text-muted" style={{ fontSize: 12 }}>Chambre {r.num_chambre} · {fmtMoney(r.montant_total)} · <StatusBadge value={r.statut} /></div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={submit}>
          <div className="card card-pad" style={{ marginBottom: 16, background: 'var(--ink-50)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <div><strong className="mono">{selected.reference}</strong><div className="text-muted" style={{ fontSize: 13 }}>{clientLabel}</div></div>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setSelected(null)}>Changer</button>
            </div>
          </div>
          <div className="form-grid">
            <div className="form-field"><label>Montant total du séjour</label><input value={fmtMoney(selected.montant_total)} disabled /></div>
            <div className="form-field"><label>Remise éventuelle</label><input type="number" min={0} max={selected.montant_total} value={remise} onChange={e => setRemise(Number(e.target.value))} /></div>
          </div>
          <div className="card card-pad" style={{ marginTop: 12, background: 'var(--brass-100)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15 }}>
              <span>Net à payer</span><strong>{fmtMoney(selected.montant_total - remise)}</strong>
            </div>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Annuler</button>
            <button type="submit" className="btn btn-brass">Générer la facture</button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function FactureDetailModal({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get(`/factures/${id}`).then(setData).finally(() => setLoading(false));
  }, [id]);

  if (loading || !data) return <Modal title="Facture" onClose={onClose}><div className="loading-center">Chargement…</div></Modal>;

  const clientLabel = data.reservation.type_client === 'Morale' ? data.reservation.client_entreprise : `${data.reservation.client_nom} ${data.reservation.client_prenom || ''}`;

  return (
    <Modal title={`Facture ${data.num_facture}`} onClose={onClose} wide>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <StatusBadge value={data.statut} />
        <div>
          <button className="btn btn-outline btn-sm" onClick={() => downloadPdf(`/factures/${id}/document/ticket`, `Ticket-${data.num_facture}.pdf`)}>Télécharger ticket</button>{' '}
          <button className="btn btn-brass btn-sm" onClick={() => downloadPdf(`/factures/${id}/document/a4`, `Facture-${data.num_facture}.pdf`)}>Télécharger PDF A4</button>
        </div>
      </div>
      <div className="detail-grid">
        <div className="detail-block">
          <div className="k">Client</div><div className="v">{clientLabel}</div>
          <div className="k">Réservation</div><div className="v mono">{data.reservation.reference}</div>
          <div className="k">Chambre</div><div className="v">{data.reservation.num_chambre} — {data.reservation.type_libelle}</div>
        </div>
        <div className="detail-block">
          <div className="k">Montant total</div><div className="v">{fmtMoney(data.montant_total)}</div>
          <div className="k">Remise</div><div className="v">{fmtMoney(data.remise)}</div>
          <div className="k">Net à payer</div><div className="v" style={{ fontWeight: 700, fontSize: 17 }}>{fmtMoney(data.montant_net)}</div>
        </div>
      </div>
      {data.services?.length > 0 && (
        <>
          <div className="section-title">Services</div>
          <table className="data-table">
            <tbody>
              {data.services.map((s: any) => (
                <tr key={s.id_res_service}><td>{s.nom_service}</td><td className="text-muted">×{s.quantite}</td><td className="text-right">{fmtMoney(s.quantite * s.prix_unitaire)}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {data.paiements?.length > 0 && (
        <>
          <div className="section-title">Paiements</div>
          <table className="data-table">
            <tbody>
              {data.paiements.map((p: any) => (
                <tr key={p.id_paiement}><td>{fmtDate(p.date_paiement)}</td><td>{p.mode_paiement}</td><td className="text-right">{fmtMoney(p.montant)}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Modal>
  );
}

function EditFactureModal({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const [data, setData] = useState<any>(null);
  const [remise, setRemise] = useState(0);
  const [statut, setStatut] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get(`/factures/${id}`).then((d: any) => {
      setData(d);
      setRemise(d.remise);
      setStatut(d.statut);
    });
  }, [id]);

  if (!data) return <Modal title="Modifier la facture" onClose={onClose}><div className="loading-center">Chargement…</div></Modal>;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.put(`/factures/${id}`, { remise, statut });
      onChanged();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={`Modifier facture ${data.num_facture}`} onClose={onClose}>
      {error && <div className="alert alert-danger">{error}</div>}
      <form onSubmit={submit}>
        <div className="form-grid">
          <div className="form-field"><label>Montant total</label><input value={fmtMoney(data.montant_total)} disabled /></div>
          <div className="form-field"><label>Remise</label><input type="number" min={0} max={data.montant_total} value={remise} onChange={e => setRemise(Number(e.target.value))} /></div>
          <div className="form-field"><label>Net à payer</label><input value={fmtMoney(data.montant_total - remise)} disabled /></div>
            <div className="form-field">
              <label>Statut</label>
              <select value={statut} onChange={e => setStatut(e.target.value)}>
                <option value="Impayée">Impayée</option>
                <option value="Partielle">Partielle</option>
                <option value="Payée">Payée</option>
                <option value="Annulée">Annulée</option>
              </select>
            </div>
        </div>
        <div className="form-actions">
          <button type="button" className="btn btn-outline" onClick={onClose}>Annuler</button>
          <button type="submit" className="btn btn-brass" disabled={saving}>Enregistrer</button>
        </div>
      </form>
    </Modal>
  );
}

function ConfirmDeleteModal({ facture, onClose, onDeleted }: { facture: Facture; onClose: () => void; onDeleted: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await api.delete(`/factures/${facture.id_facture}`);
      onDeleted();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur de suppression');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Supprimer la facture" onClose={onClose}>
      {error && <div className="alert alert-danger">{error}</div>}
      <p>Voulez-vous vraiment supprimer la facture <strong>{facture.num_facture}</strong> ?</p>
      <p className="text-muted">Cette action est irréversible.</p>
      <div className="form-actions">
        <button className="btn btn-outline" onClick={onClose} disabled={busy}>Annuler</button>
        <button className="btn btn-danger" onClick={confirm} disabled={busy}>Supprimer</button>
      </div>
    </Modal>
  );
}

function ConfirmCancelModal({ facture, onClose, onChanged }: { facture: Facture; onClose: () => void; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await api.put(`/factures/${facture.id_facture}`, { statut: 'Annulée' });
      onChanged();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Annuler la facture" onClose={onClose}>
      {error && <div className="alert alert-danger">{error}</div>}
      <p>Voulez-vous annuler la facture <strong>{facture.num_facture}</strong> ?</p>
      <div className="form-actions">
        <button className="btn btn-outline" onClick={onClose} disabled={busy}>Non</button>
        <button className="btn btn-brass" onClick={confirm} disabled={busy}>Oui, annuler</button>
      </div>
    </Modal>
  );
}
