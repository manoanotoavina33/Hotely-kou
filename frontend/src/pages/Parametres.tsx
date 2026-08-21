import { useEffect, useState, FormEvent, ChangeEvent } from 'react';
import { api, ApiError, downloadBackup, importBackup } from '../api/client';
import { ParametreHotel } from '../types';
import { PageHeader } from '../components/Layout';

export default function Parametres() {
  const [data, setData] = useState<ParametreHotel | null>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    api.get<ParametreHotel>('/parametres').then(res => {
      setData(res);
      if (res.logo) setLogo(res.logo);
    }).finally(() => setLoading(false));
  }, []);

  function handleLogoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('La taille du logo ne doit pas dépasser 2 Mo');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setLogo(reader.result as string);
    };
    reader.readAsDataURL(file);
  }

  function removeLogo() {
    setLogo(null);
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    const fd = new FormData(e.currentTarget);
    const payload = {
      ...Object.fromEntries(fd.entries()),
      logo: logo || ''
    };
    try {
      await api.put('/parametres', payload);
      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        window.location.reload();
      }, 1500);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur');
    }
  }

  async function handleExport() {
    try {
      await downloadBackup();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur lors de la sauvegarde');
    }
  }

  async function handleImport() {
    if (!importFile) return;
    setImporting(true);
    setError(null);
    setSuccess(false);
    try {
      await importBackup(importFile);
      setSuccess(false);
      setImportFile(null);
      setError('Importation réussie. Redémarrez le serveur backend (npm run dev dans le dossier backend) puis actualisez la page.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur lors de l\'importation');
    } finally {
      setImporting(false);
    }
  }

  if (loading || !data) return <div className="loading-center">Chargement…</div>;

  return (
    <>
      <PageHeader title="Paramètres de l'hôtel" />
      <div className="page-content">
        <div className="card" style={{ maxWidth: 720 }}>
          <div className="card-pad">
            {error && <div className="alert alert-danger">{error}</div>}
            {success && <div className="alert alert-success">Opération réussie.</div>}

            <div className="section-title" style={{ marginBottom: 12 }}>Sauvegarde et restauration</div>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 24 }}>
              <button type="button" className="btn btn-outline" onClick={handleExport}>
                Sauvegarder les données
              </button>
              <label className="btn btn-outline" style={{ cursor: 'pointer' }}>
                Choisir un fichier de sauvegarde
                <input
                  type="file"
                  accept=".db"
                  onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                  style={{ display: 'none' }}
                />
              </label>
              <button
                type="button"
                className="btn btn-brass"
                onClick={handleImport}
                disabled={!importFile || importing}
              >
                {importing ? 'Importation…' : 'Importer la sauvegarde'}
              </button>
            </div>
            {importFile && (
              <div style={{ marginBottom: 16, fontSize: 12, color: 'var(--text-muted)' }}>
                Fichier sélectionné : {importFile.name}
              </div>
            )}

            <form onSubmit={save}>
              <div className="section-title">Logo de l'établissement</div>
              <div className="form-grid" style={{ marginBottom: 20 }}>
                <div className="form-field full">
                  <label>Logo officiel (utilisé sur l'application et les factures/tickets)</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginTop: 8 }}>
                    {logo ? (
                      <div style={{ position: 'relative', border: '1px solid var(--border)', borderRadius: 8, padding: 8, background: '#fff' }}>
                        <img src={logo} alt="Logo de l'hôtel" style={{ maxHeight: 80, maxWidth: 180, objectFit: 'contain' }} />
                        <button
                          type="button"
                          onClick={removeLogo}
                          style={{
                            position: 'absolute', top: -8, right: -8, background: '#e53e3e', color: '#fff',
                            border: 'none', borderRadius: '50%', width: 22, height: 22, cursor: 'pointer', fontSize: 12
                          }}
                          title="Supprimer le logo"
                        >
                          ✕
                        </button>
                      </div>
                    ) : (
                      <div style={{ width: 100, height: 80, border: '2px dashed var(--border)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
                        Aucun logo
                      </div>
                    )}
                    <div>
                      <input
                        type="file"
                        accept="image/png, image/jpeg, image/webp, image/svg+xml"
                        onChange={handleLogoUpload}
                        id="logo-input"
                        style={{ display: 'none' }}
                      />
                      <label htmlFor="logo-input" className="btn btn-outline" style={{ cursor: 'pointer' }}>
                        {logo ? 'Changer le logo' : 'Importer un logo'}
                      </label>
                      <div className="text-muted" style={{ fontSize: 12, marginTop: 4 }}>Formats acceptés: PNG, JPG, WEBP, SVG (Max. 2 Mo)</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="section-title">Identité</div>
              <div className="form-grid">
                <div className="form-field full"><label>Nom de l'hôtel</label><input name="nom_hotel" defaultValue={data.nom_hotel} required /></div>
                <div className="form-field full"><label>Slogan</label><input name="slogan" defaultValue={data.slogan} /></div>
                <div className="form-field full"><label>Adresse</label><textarea name="adresse" defaultValue={data.adresse} /></div>
              </div>

              <div className="section-title">Coordonnées</div>
              <div className="form-grid">
                <div className="form-field"><label>Téléphone</label><input name="telephone" defaultValue={data.telephone} /></div>
                <div className="form-field"><label>Email</label><input name="email" type="email" defaultValue={data.email} /></div>
                <div className="form-field full"><label>Site web</label><input name="site_web" defaultValue={data.site_web} /></div>
              </div>

              <div className="section-title">Informations légales</div>
              <div className="form-grid">
                <div className="form-field"><label>NIF</label><input name="nif" defaultValue={data.nif} /></div>
                <div className="form-field"><label>STAT</label><input name="stat" defaultValue={data.stat} /></div>
                <div className="form-field"><label>RCS</label><input name="rcs" defaultValue={data.rcs} /></div>
                <div className="form-field"><label>Devise</label><input name="devise" defaultValue={data.devise} required /></div>
              </div>

              <div className="section-title">Facturation</div>
              <div className="form-grid">
                <div className="form-field full"><label>Message affiché sur les factures</label><textarea name="message_facture" defaultValue={data.message_facture} /></div>
              </div>

              <div className="form-actions">
                <button type="submit" className="btn btn-brass">Enregistrer les modifications</button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </>
  );
}
