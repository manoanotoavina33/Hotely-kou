import { useEffect, useState, FormEvent } from 'react';
import { api, ApiError } from '../api/client';
import { Client, TypeClient } from '../types';
import { PageHeader } from '../components/Layout';
import { Modal } from '../components/ui';

export default function Clients() {
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'' | TypeClient>('');
  const [modal, setModal] = useState<Client | 'new' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (typeFilter) params.set('type', typeFilter);
    try {
      const data = await api.get<Client[]>(`/clients?${params.toString()}`);
      setClients(data);
    } catch {
      setClients([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [search, typeFilter]);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    const payload = {
      type_client: fd.get('type_client') as string,
      nom: fd.get('nom') as string,
      prenom: fd.get('prenom') as string,
      entreprise: fd.get('entreprise') as string,
      responsable: fd.get('responsable') as string,
      telephone: fd.get('telephone') as string,
      email: fd.get('email') as string,
      adresse: fd.get('adresse') as string,
      nif: fd.get('nif') as string,
      stat: fd.get('stat') as string,
    };
    try {
      if (modal === 'new') await api.post('/clients', payload);
      else if (modal) await api.put(`/clients/${modal.id_client}`, payload);
      setModal(null);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'enregistrement");
    }
  }

  async function remove(c: Client) {
    if (!confirm(`Supprimer le client "${c.type_client === 'Morale' ? c.entreprise : c.nom + ' ' + c.prenom}" ?`)) return;
    try {
      await api.delete(`/clients/${c.id_client}`);
      load();
    } catch (err) {
      alert(err instanceof ApiError ? err.message : 'Erreur de suppression');
    }
  }

  const [typeInModal, setTypeInModal] = useState<TypeClient>(modal !== 'new' && modal ? modal.type_client : 'Physique');
  useEffect(() => {
    if (modal && modal !== 'new') setTypeInModal(modal.type_client);
    else if (modal === 'new') setTypeInModal('Physique');
  }, [modal]);

  return (
    <>
      <PageHeader title="Clients" actions={<button className="btn btn-brass" onClick={() => setModal('new')}>+ Nouveau client</button>} />
      <div className="page-content">
        <div className="toolbar">
          <input className="search-input" placeholder="Rechercher (nom, entreprise, téléphone…)" value={search} onChange={e => setSearch(e.target.value)} />
          <div className="filter-tabs">
            {(['', 'Physique', 'Morale'] as const).map(t => (
              <button key={t} className={`filter-tab ${typeFilter === t ? 'active' : ''}`} onClick={() => setTypeFilter(t)}>{t || 'Tous'}</button>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>Client</th><th>Type</th><th>Téléphone</th><th>Email</th><th></th></tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr className="empty-row"><td colSpan={5}>Chargement…</td></tr>
                ) : clients.length === 0 ? (
                  <tr className="empty-row"><td colSpan={5}>Aucun client trouvé</td></tr>
                ) : clients.map(c => (
                  <tr key={c.id_client}>
                    <td>
                      <strong>{c.type_client === 'Morale' ? c.entreprise : `${c.nom} ${c.prenom || ''}`}</strong>
                      {c.type_client === 'Morale' && c.responsable && <div className="text-muted" style={{ fontSize: 12 }}>Contact: {c.responsable}</div>}
                    </td>
                    <td><span className={`badge ${c.type_client === 'Morale' ? 'badge-info' : 'badge-neutral'}`}>{c.type_client}</span></td>
                    <td>{c.telephone || '—'}</td>
                    <td>{c.email || '—'}</td>
                    <td className="text-right">
                      <button className="btn btn-outline btn-sm" onClick={() => setModal(c)}>Modifier</button>{' '}
                      <button className="btn btn-danger btn-sm" onClick={() => remove(c)}>Suppr.</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {modal && (
        <Modal title={modal === 'new' ? 'Nouveau client' : 'Modifier le client'} onClose={() => setModal(null)} wide>
          {error && <div className="alert alert-danger">{error}</div>}
          <form onSubmit={save}>
            <div className="form-grid">
              <div className="form-field full">
                <label>Type de client</label>
                <select name="type_client" value={typeInModal} onChange={e => setTypeInModal(e.target.value as TypeClient)}>
                  <option value="Physique">Personne physique</option>
                  <option value="Morale">Personne morale (entreprise)</option>
                </select>
              </div>

              {typeInModal === 'Morale' && (
                <>
                  <div className="form-field full">
                    <label>Nom de l'entreprise</label>
                    <input name="entreprise" defaultValue={modal !== 'new' ? modal.entreprise : ''} required />
                  </div>
                  <div className="form-field">
                    <label>Nom du responsable</label>
                    <input name="nom" defaultValue={modal !== 'new' ? modal.nom : ''} required />
                  </div>
                  <div className="form-field">
                    <label>Prénom du responsable</label>
                    <input name="prenom" defaultValue={modal !== 'new' ? modal.prenom : ''} />
                  </div>
                  <input type="hidden" name="responsable" value="" />
                  <div className="form-field"><label>NIF</label><input name="nif" defaultValue={modal !== 'new' ? modal.nif : ''} /></div>
                  <div className="form-field"><label>STAT</label><input name="stat" defaultValue={modal !== 'new' ? modal.stat : ''} /></div>
                </>
              )}

              {typeInModal === 'Physique' && (
                <>
                  <div className="form-field"><label>Nom</label><input name="nom" defaultValue={modal !== 'new' ? modal.nom : ''} required /></div>
                  <div className="form-field"><label>Prénom</label><input name="prenom" defaultValue={modal !== 'new' ? modal.prenom : ''} /></div>
                </>
              )}

              <div className="form-field"><label>Téléphone</label><input name="telephone" defaultValue={modal !== 'new' ? modal.telephone : ''} /></div>
              <div className="form-field"><label>Email</label><input name="email" type="email" defaultValue={modal !== 'new' ? modal.email : ''} /></div>
              <div className="form-field full"><label>Adresse</label><textarea name="adresse" defaultValue={modal !== 'new' ? modal.adresse : ''} /></div>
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
