import { useEffect, useState, FormEvent } from 'react';
import { api, ApiError } from '../api/client';
import { Paiement, Reservation, ModePaiement, TypePaiement } from '../types';
import { PageHeader } from '../components/Layout';
import { Modal, StatusBadge, fmtMoney, fmtDateTime } from '../components/ui';
import { useAuth } from '../context/AuthContext';

interface CaisseResume {
  date: string;
  parMode: { mode_paiement: string; total: number; nb: number }[];
  total: number;
}

export default function Caisse() {
  const { user } = useAuth();
  const canManage = user?.role === 'Administrateur' || user?.role === 'Caissier';
  const [paiements, setPaiements] = useState<Paiement[]>([]);
  const [resume, setResume] = useState<CaisseResume | null>(null);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Paiement | null>(null);

  async function load() {
    setLoading(true);
    const today = new Date().toISOString().slice(0, 10);
    try {
      const [p, r] = await Promise.all([
        api.get<Paiement[]>(`/paiements?date=${today}`),
        api.get<CaisseResume>(`/paiements/caisse/resume?date=${today}`),
      ]);
      setPaiements(p);
      setResume(r);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []);

  async function genererFacture(id_reservation: number) {
    try {
      await api.post('/factures', { id_reservation, remise: 0 });
      load();
    } catch (err) {
      console.error(err);
    }
  }

  return (
    <>
      <PageHeader title="Caisse" actions={<button className="btn btn-brass" onClick={() => setModal(true)}>+ Nouvel encaissement</button>} />
      <div className="page-content">
        {resume && (
          <div className="stat-grid">
            <div className="stat-card accent">
              <div className="label">Total encaissé aujourd'hui</div>
              <div className="value">{fmtMoney(resume.total)}</div>
            </div>
            {resume.parMode.map(m => (
              <div className="stat-card" key={m.mode_paiement}>
                <div className="label">{m.mode_paiement}</div>
                <div className="value" style={{ fontSize: 20 }}>{fmtMoney(m.total)}</div>
                <div className="sub">{m.nb} transaction{m.nb > 1 ? 's' : ''}</div>
              </div>
            ))}
          </div>
        )}

        <div className="card">
          <div className="card-header"><h2>Paiements du jour</h2></div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Heure</th><th>Réf. réservation</th><th>Client</th><th>Chambre</th><th>Mode</th><th>Type</th><th className="text-right">Montant</th><th>Facture</th><th></th></tr></thead>
              <tbody>
                {loading ? <tr className="empty-row"><td colSpan={9}>Chargement…</td></tr> :
                  paiements.length === 0 ? <tr className="empty-row"><td colSpan={9}>Aucun paiement aujourd'hui</td></tr> :
                  paiements.map(p => (
                    <tr key={p.id_paiement}>
                      <td>{fmtDateTime(p.date_paiement)}</td>
                      <td className="mono">{p.reference_resa}</td>
                      <td>{p.client_entreprise || `${p.client_nom} ${p.client_prenom || ''}`}</td>
                      <td>{p.num_chambre}</td>
                      <td>{p.mode_paiement}</td>
                      <td>{p.type_paiement}</td>
                      <td className="text-right"><strong>{fmtMoney(p.montant)}</strong></td>
                      <td className="text-right">
                        {p.id_facture ? <span className="text-muted" style={{ fontSize: 12 }}>{p.num_facture} <StatusBadge value={p.facture_statut || 'Impayée'} /></span> : <button className="btn btn-brass btn-sm" onClick={() => genererFacture(p.id_reservation)}>Générer</button>}
                      </td>
                      <td className="text-right">
                        {canManage && <button className="btn btn-outline btn-sm" onClick={() => setEditId(p.id_paiement)}>Modifier</button>}{' '}
                        {canManage && <button className="btn btn-danger btn-sm" onClick={() => setCancelTarget(p)}>Annuler</button>}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {modal && <NewPaiementModal onClose={() => setModal(false)} onSaved={() => { setModal(false); load(); }} />}
      {editId && <EditPaiementModal id={editId} onClose={() => setEditId(null)} onSaved={() => { setEditId(null); load(); }} />}
      {cancelTarget && <ConfirmCancelPaiementModal paiement={cancelTarget} onClose={() => setCancelTarget(null)} onChanged={load} />}
    </>
  );
}

function NewPaiementModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<Reservation[]>([]);
  const [selected, setSelected] = useState<Reservation | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (search.length < 1) { setResults([]); return; }
    const t = setTimeout(() => {
      api.get<Reservation[]>(`/reservations?search=${encodeURIComponent(search)}`).then(rs =>
        setResults(rs.filter(r => !['CheckOut', 'Annulée'].includes(r.statut)))
      );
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
    const fd = new FormData(e.currentTarget);
    try {
      await api.post('/paiements', {
        id_reservation: selected.id_reservation,
        montant: Number(fd.get('montant')),
        mode_paiement: fd.get('mode_paiement'),
        type_paiement: fd.get('type_paiement'),
        reference: fd.get('reference'),
      });
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'encaissement");
    }
  }

  const clientLabel = selected ? (selected.type_client === 'Morale' ? selected.client_entreprise : `${selected.client_nom} ${selected.client_prenom || ''}`) : '';

  return (
    <Modal title="Nouvel encaissement" onClose={onClose}>
      {error && <div className="alert alert-danger">{error}</div>}
      {!selected ? (
        <div>
          <input placeholder="Rechercher une réservation (référence, client, chambre)…" value={search} onChange={e => setSearch(e.target.value)} autoFocus />
          {results.length > 0 && (
            <div className="card" style={{ marginTop: 8, maxHeight: 240, overflowY: 'auto' }}>
              {results.map(r => (
                <div key={r.id_reservation} style={{ padding: '10px 14px', cursor: 'pointer', borderBottom: '1px solid var(--border)' }} onClick={() => selectReservation(r)}>
                  <strong className="mono">{r.reference}</strong> — {r.type_client === 'Morale' ? r.client_entreprise : `${r.client_nom} ${r.client_prenom || ''}`}
                  <div className="text-muted" style={{ fontSize: 12 }}>Chambre {r.num_chambre} · {fmtMoney(r.montant_total)}</div>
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
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
              <span className="text-muted">Solde restant</span>
              <strong style={{ color: (selected.solde || 0) > 0 ? 'var(--danger)' : 'var(--success)' }}>{fmtMoney(selected.solde)}</strong>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-field"><label>Montant</label><input name="montant" type="number" min={1} max={selected.solde} defaultValue={selected.solde} required /></div>
            <div className="form-field">
              <label>Mode de paiement</label>
              <select name="mode_paiement" defaultValue="Espèces">
                <option>Espèces</option><option>Carte</option><option>Mobile Money</option><option>Virement</option><option>Chèque</option>
              </select>
            </div>
            <div className="form-field">
              <label>Type</label>
              <select name="type_paiement" defaultValue={selected.solde === selected.montant_total ? 'Total' : 'Solde'}>
                <option value="Acompte">Acompte</option><option value="Solde">Solde</option><option value="Total">Total</option>
              </select>
            </div>
            <div className="form-field"><label>Référence (optionnel)</label><input name="reference" placeholder="N° transaction…" /></div>
          </div>

          <div className="form-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Annuler</button>
            <button type="submit" className="btn btn-brass">Encaisser</button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function EditPaiementModal({ id, onClose, onSaved }: { id: number; onClose: () => void; onSaved: () => void }) {
  const [data, setData] = useState<any>(null);
  const [montant, setMontant] = useState(0);
  const [mode, setMode] = useState('Espèces');
  const [typeP, setTypeP] = useState('Solde');
  const [reference, setReference] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get(`/paiements/${id}`).then((d: any) => {
      setData(d);
      setMontant(d.montant);
      setMode(d.mode_paiement);
      setTypeP(d.type_paiement);
      setReference(d.reference || '');
    });
  }, [id]);

  if (!data) return <Modal title="Modifier le paiement" onClose={onClose}><div className="loading-center">Chargement…</div></Modal>;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.put(`/paiements/${id}`, { montant, mode_paiement: mode, type_paiement: typeP, reference });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Modifier le paiement" onClose={onClose}>
      {error && <div className="alert alert-danger">{error}</div>}
      <form onSubmit={submit}>
        <div className="form-grid">
          <div className="form-field"><label>Montant</label><input type="number" min={1} value={montant} onChange={e => setMontant(Number(e.target.value))} required /></div>
          <div className="form-field">
            <label>Mode de paiement</label>
            <select value={mode} onChange={e => setMode(e.target.value)}>
              <option>Espèces</option><option>Carte</option><option>Mobile Money</option><option>Virement</option><option>Chèque</option>
            </select>
          </div>
          <div className="form-field">
            <label>Type</label>
            <select value={typeP} onChange={e => setTypeP(e.target.value)}>
              <option value="Acompte">Acompte</option><option value="Solde">Solde</option><option value="Total">Total</option>
            </select>
          </div>
          <div className="form-field"><label>Référence</label><input value={reference} onChange={e => setReference(e.target.value)} /></div>
        </div>
        <div className="form-actions">
          <button type="button" className="btn btn-outline" onClick={onClose}>Annuler</button>
          <button type="submit" className="btn btn-brass" disabled={saving}>Enregistrer</button>
        </div>
      </form>
    </Modal>
  );
}

function ConfirmCancelPaiementModal({ paiement, onClose, onChanged }: { paiement: Paiement; onClose: () => void; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await api.delete(`/paiements/${paiement.id_paiement}`);
      onChanged();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Annuler le paiement" onClose={onClose}>
      {error && <div className="alert alert-danger">{error}</div>}
      <p>Voulez-vous annuler le paiement de <strong>{fmtMoney(paiement.montant)}</strong> du {fmtDateTime(paiement.date_paiement)} ?</p>
      <div className="form-actions">
        <button className="btn btn-outline" onClick={onClose} disabled={busy}>Non</button>
        <button className="btn btn-brass" onClick={confirm} disabled={busy}>Oui, annuler</button>
      </div>
    </Modal>
  );
}
