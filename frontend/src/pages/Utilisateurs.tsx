import { useEffect, useState, FormEvent } from 'react';
import { api, ApiError } from '../api/client';
import { Utilisateur, RoleUtilisateur } from '../types';
import { PageHeader } from '../components/Layout';
import { Modal, StatusBadge } from '../components/ui';

export default function Utilisateurs() {
  const [users, setUsers] = useState<Utilisateur[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<Utilisateur | 'new' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setUsers(await api.get<Utilisateur[]>('/utilisateurs'));
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    const payload: any = {
      nom: fd.get('nom'),
      prenom: fd.get('prenom'),
      nom_utilisateur: fd.get('nom_utilisateur'),
      role: fd.get('role'),
      telephone: fd.get('telephone'),
      actif: fd.get('actif') === 'on',
    };
    const mdp = fd.get('mot_de_passe') as string;
    if (mdp) payload.mot_de_passe = mdp;
    try {
      if (modal === 'new') {
        if (!mdp) { setError('Mot de passe requis pour un nouvel utilisateur'); return; }
        await api.post('/utilisateurs', payload);
      } else if (modal) {
        await api.put(`/utilisateurs/${modal.id_utilisateur}`, payload);
      }
      setModal(null);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur');
    }
  }

  async function remove(u: Utilisateur) {
    if (!confirm(`Supprimer l'utilisateur ${u.nom_utilisateur} ?`)) return;
    try {
      await api.delete(`/utilisateurs/${u.id_utilisateur}`);
      load();
    } catch (err) {
      alert(err instanceof ApiError ? err.message : 'Erreur de suppression');
    }
  }

  return (
    <>
      <PageHeader title="Utilisateurs" actions={<button className="btn btn-brass" onClick={() => setModal('new')}>+ Nouvel utilisateur</button>} />
      <div className="page-content">
        <div className="card">
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Nom</th><th>Identifiant</th><th>Rôle</th><th>Téléphone</th><th>Statut</th><th></th></tr></thead>
              <tbody>
                {loading ? <tr className="empty-row"><td colSpan={6}>Chargement…</td></tr> :
                  users.map(u => (
                    <tr key={u.id_utilisateur}>
                      <td><strong>{u.nom} {u.prenom}</strong></td>
                      <td className="mono">{u.nom_utilisateur}</td>
                      <td><StatusBadge value={u.role} /></td>
                      <td>{u.telephone || '—'}</td>
                      <td>{u.actif ? <span className="badge badge-success">Actif</span> : <span className="badge badge-neutral">Inactif</span>}</td>
                      <td className="text-right">
                        <button className="btn btn-outline btn-sm" onClick={() => setModal(u)}>Modifier</button>{' '}
                        <button className="btn btn-danger btn-sm" onClick={() => remove(u)}>Suppr.</button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {modal && (
        <Modal title={modal === 'new' ? 'Nouvel utilisateur' : "Modifier l'utilisateur"} onClose={() => setModal(null)}>
          {error && <div className="alert alert-danger">{error}</div>}
          <form onSubmit={save}>
            <div className="form-grid">
              <div className="form-field"><label>Nom</label><input name="nom" defaultValue={modal !== 'new' ? modal.nom : ''} required /></div>
              <div className="form-field"><label>Prénom</label><input name="prenom" defaultValue={modal !== 'new' ? modal.prenom : ''} required /></div>
              <div className="form-field"><label>Identifiant</label><input name="nom_utilisateur" defaultValue={modal !== 'new' ? modal.nom_utilisateur : ''} required /></div>
              <div className="form-field">
                <label>Mot de passe {modal !== 'new' && <span className="hint">(laisser vide pour ne pas changer)</span>}</label>
                <input name="mot_de_passe" type="password" />
              </div>
              <div className="form-field">
                <label>Rôle</label>
                <select name="role" defaultValue={modal !== 'new' ? modal.role : 'Réceptionniste'}>
                  <option value="Administrateur">Administrateur</option>
                  <option value="Réceptionniste">Réceptionniste</option>
                  <option value="Caissier">Caissier</option>
                </select>
              </div>
              <div className="form-field"><label>Téléphone</label><input name="telephone" defaultValue={modal !== 'new' ? modal.telephone : ''} /></div>
              <div className="form-field">
                <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input type="checkbox" name="actif" defaultChecked={modal !== 'new' ? !!modal.actif : true} style={{ width: 'auto' }} />
                  Compte actif
                </label>
              </div>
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
