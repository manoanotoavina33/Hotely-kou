import { useEffect, useState, FormEvent } from 'react';
import { api, ApiError } from '../api/client';
import { Service } from '../types';
import { PageHeader } from '../components/Layout';
import { Modal, fmtMoney } from '../components/ui';
import { useAuth } from '../context/AuthContext';

export default function Services() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Administrateur';
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<Service | 'new' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setServices(await api.get<Service[]>('/services'));
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    const payload = {
      nom_service: fd.get('nom_service') as string,
      prix: Number(fd.get('prix')),
      description: fd.get('description') as string,
    };
    try {
      if (modal === 'new') await api.post('/services', payload);
      else if (modal) await api.put(`/services/${modal.id_service}`, payload);
      setModal(null);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur');
    }
  }

  async function remove(s: Service) {
    if (!confirm(`Supprimer le service "${s.nom_service}" ?`)) return;
    await api.delete(`/services/${s.id_service}`);
    load();
  }

  return (
    <>
      <PageHeader title="Services additionnels" actions={isAdmin ? <button className="btn btn-brass" onClick={() => setModal('new')}>+ Nouveau service</button> : null} />
      <div className="page-content">
        <div className="card">
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Service</th><th>Prix</th><th>Description</th><th></th></tr></thead>
              <tbody>
                {loading ? <tr className="empty-row"><td colSpan={4}>Chargement…</td></tr> :
                  services.length === 0 ? <tr className="empty-row"><td colSpan={4}>Aucun service</td></tr> :
                  services.map(s => (
                    <tr key={s.id_service}>
                      <td><strong>{s.nom_service}</strong></td>
                      <td>{fmtMoney(s.prix)}</td>
                      <td className="text-muted">{s.description || '—'}</td>
                      <td className="text-right">
                        {isAdmin && <button className="btn btn-outline btn-sm" onClick={() => setModal(s)}>Modifier</button>}{' '}
                        {isAdmin && <button className="btn btn-danger btn-sm" onClick={() => remove(s)}>Suppr.</button>}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {modal && (
        <Modal title={modal === 'new' ? 'Nouveau service' : 'Modifier le service'} onClose={() => setModal(null)}>
          {error && <div className="alert alert-danger">{error}</div>}
          <form onSubmit={save}>
            <div className="form-grid">
              <div className="form-field full"><label>Nom du service</label><input name="nom_service" defaultValue={modal !== 'new' ? modal.nom_service : ''} required /></div>
              <div className="form-field"><label>Prix</label><input name="prix" type="number" min={0} defaultValue={modal !== 'new' ? modal.prix : 0} /></div>
              <div className="form-field full"><label>Description</label><textarea name="description" defaultValue={modal !== 'new' ? modal.description : ''} /></div>
            </div>
            <div className="form-actions">
              <button type="button" className="btn btn-outline" onClick={() => setModal(null)}>Annuler</button>
              <button type="submit" className="btn btn-brass">Enregistrer</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
