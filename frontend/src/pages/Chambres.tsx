import { useEffect, useState, FormEvent } from 'react';
import { api, ApiError } from '../api/client';
import { Chambre, TypeChambre } from '../types';
import { PageHeader } from '../components/Layout';
import { Modal, fmtMoney } from '../components/ui';
import { useAuth } from '../context/AuthContext';

export default function Chambres() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Administrateur';
  const [chambres, setChambres] = useState<Chambre[]>([]);
  const [types, setTypes] = useState<TypeChambre[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtre, setFiltre] = useState<string>('');
  const [modalChambre, setModalChambre] = useState<Chambre | 'new' | null>(null);
  const [modalTypes, setModalTypes] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const [ch, ty] = await Promise.all([
        api.get<Chambre[]>('/chambres'),
        api.get<TypeChambre[]>('/types-chambre'),
      ]);
      setChambres(ch);
      setTypes(ty);
    } catch {
      setChambres([]);
      setTypes([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const filtered = filtre ? chambres.filter(c => c.statut === filtre) : chambres;

  async function saveChambre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    const payload = {
      num_chambre: fd.get('num_chambre') as string,
      id_type: Number(fd.get('id_type')),
      etage: Number(fd.get('etage')),
      statut: fd.get('statut') as string,
      observation: fd.get('observation') as string,
    };
    try {
      if (modalChambre === 'new') {
        await api.post('/chambres', payload);
      } else if (modalChambre) {
        await api.put(`/chambres/${modalChambre.id_chambre}`, payload);
      }
      setModalChambre(null);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'enregistrement");
    }
  }

  async function deleteChambre(c: Chambre) {
    if (!confirm(`Supprimer la chambre ${c.num_chambre} ?`)) return;
    try {
      await api.delete(`/chambres/${c.id_chambre}`);
      load();
    } catch (err) {
      alert(err instanceof ApiError ? err.message : 'Erreur de suppression');
    }
  }

  return (
    <>
      <PageHeader title="Chambres" actions={
        isAdmin ? (
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-outline" onClick={() => setModalTypes(true)}>Types de chambre</button>
            <button className="btn btn-brass" onClick={() => setModalChambre('new')}>+ Nouvelle chambre</button>
          </div>
        ) : null
      } />
      <div className="page-content">
        <div className="toolbar">
          <div className="filter-tabs">
            {['', 'Libre', 'Réservée', 'Occupée', 'Maintenance'].map(s => (
              <button key={s} className={`filter-tab ${filtre === s ? 'active' : ''}`} onClick={() => setFiltre(s)}>
                {s || 'Toutes'}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="loading-center">Chargement…</div>
        ) : (
          <div className="room-grid">
            {filtered.map(c => (
              <div
                key={c.id_chambre}
                className={`room-tile ${c.statut === 'Libre' ? 'libre' : c.statut === 'Occupée' ? 'occupee' : c.statut === 'Réservée' ? 'reservee' : 'maintenance'}`}
                onClick={() => setModalChambre(c)}
              >
                <div className="num">{c.num_chambre}</div>
                <div className="type">{c.type_libelle} · Étage {c.etage}</div>
                <div className="price">{fmtMoney(c.prix_nuit)}/nuit</div>
                <div style={{ marginTop: 8 }}><span className={`badge badge-${c.statut === 'Libre' ? 'success' : c.statut === 'Occupée' ? 'danger' : c.statut === 'Réservée' ? 'warning' : 'neutral'}`}>{c.statut}</span></div>
              </div>
            ))}
            {filtered.length === 0 && <div className="text-muted">Aucune chambre trouvée.</div>}
          </div>
        )}
      </div>

      {modalChambre && (
        <Modal title={modalChambre === 'new' ? 'Nouvelle chambre' : `Chambre ${modalChambre.num_chambre}`} onClose={() => setModalChambre(null)}>
          {error && <div className="alert alert-danger">{error}</div>}
          <form onSubmit={saveChambre}>
            <div className="form-grid">
              <div className="form-field">
                <label>Numéro de chambre</label>
                <input name="num_chambre" defaultValue={modalChambre !== 'new' ? modalChambre.num_chambre : ''} required disabled={!isAdmin} />
              </div>
              <div className="form-field">
                <label>Type de chambre</label>
                <select name="id_type" defaultValue={modalChambre !== 'new' ? modalChambre.id_type : types[0]?.id_type} disabled={!isAdmin}>
                  {types.map(t => <option key={t.id_type} value={t.id_type}>{t.libelle} — {fmtMoney(t.prix_nuit)}</option>)}
                </select>
              </div>
              <div className="form-field">
                <label>Étage</label>
                <input name="etage" type="number" defaultValue={modalChambre !== 'new' ? modalChambre.etage : 0} disabled={!isAdmin} />
              </div>
              <div className="form-field">
                <label>Statut</label>
                <select name="statut" defaultValue={modalChambre !== 'new' ? modalChambre.statut : 'Libre'}>
                  <option>Libre</option><option>Réservée</option><option>Occupée</option><option>Maintenance</option>
                </select>
              </div>
              <div className="form-field full">
                <label>Observation</label>
                <textarea name="observation" defaultValue={modalChambre !== 'new' ? modalChambre.observation : ''} />
              </div>
            </div>
            <div className="form-actions">
              {isAdmin && modalChambre !== 'new' && (
                <button type="button" className="btn btn-danger" onClick={() => deleteChambre(modalChambre)} style={{ marginRight: 'auto' }}>Supprimer</button>
              )}
              <button type="button" className="btn btn-outline" onClick={() => setModalChambre(null)}>Annuler</button>
              <button type="submit" className="btn btn-brass">Enregistrer</button>
            </div>
          </form>
        </Modal>
      )}

      {modalTypes && <TypesChambreModal types={types} onClose={() => setModalTypes(false)} onSaved={load} />}
    </>
  );
}

function TypesChambreModal({ types, onClose, onSaved }: { types: TypeChambre[]; onClose: () => void; onSaved: () => void }) {
  const [editing, setEditing] = useState<TypeChambre | 'new' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    const payload = {
      libelle: fd.get('libelle') as string,
      capacite: Number(fd.get('capacite')),
      prix_nuit: Number(fd.get('prix_nuit')),
      description: fd.get('description') as string,
    };
    try {
      if (editing === 'new') await api.post('/types-chambre', payload);
      else if (editing) await api.put(`/types-chambre/${editing.id_type}`, payload);
      setEditing(null);
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur');
    }
  }

  async function remove(t: TypeChambre) {
    if (!confirm(`Supprimer le type "${t.libelle}" ?`)) return;
    try {
      await api.delete(`/types-chambre/${t.id_type}`);
      onSaved();
    } catch (err) {
      alert(err instanceof ApiError ? err.message : 'Erreur de suppression');
    }
  }

  return (
    <Modal title="Types de chambre" onClose={onClose} wide>
      {editing ? (
        <>
          {error && <div className="alert alert-danger">{error}</div>}
          <form onSubmit={save}>
            <div className="form-grid">
              <div className="form-field"><label>Libellé</label><input name="libelle" defaultValue={editing !== 'new' ? editing.libelle : ''} required /></div>
              <div className="form-field"><label>Capacité (personnes)</label><input name="capacite" type="number" min={1} defaultValue={editing !== 'new' ? editing.capacite : 2} /></div>
              <div className="form-field"><label>Prix / nuit</label><input name="prix_nuit" type="number" min={0} defaultValue={editing !== 'new' ? editing.prix_nuit : 0} /></div>
              <div className="form-field full"><label>Description</label><textarea name="description" defaultValue={editing !== 'new' ? editing.description : ''} /></div>
            </div>
            <div className="form-actions">
              <button type="button" className="btn btn-outline" onClick={() => setEditing(null)}>Annuler</button>
              <button type="submit" className="btn btn-brass">Enregistrer</button>
            </div>
          </form>
        </>
      ) : (
        <>
          <div className="toolbar"><div className="spacer" /><button className="btn btn-brass btn-sm" onClick={() => setEditing('new')}>+ Nouveau type</button></div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Libellé</th><th>Capacité</th><th>Prix/nuit</th><th></th></tr></thead>
              <tbody>
                {types.map(t => (
                  <tr key={t.id_type}>
                    <td>{t.libelle}</td>
                    <td>{t.capacite} pers.</td>
                    <td>{fmtMoney(t.prix_nuit)}</td>
                    <td style={{ textAlign: 'right' }}>
                      <button className="btn btn-outline btn-sm" onClick={() => setEditing(t)}>Modifier</button>{' '}
                      <button className="btn btn-danger btn-sm" onClick={() => remove(t)}>Suppr.</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Modal>
  );
}
