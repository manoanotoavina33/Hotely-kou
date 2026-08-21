import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../api/client';

export default function Login() {
  const { login, loading } = useAuth();
  const navigate = useNavigate();
  const [nomUtilisateur, setNomUtilisateur] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await login(nomUtilisateur, motDePasse);
      navigate('/');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur de connexion');
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-mark">H</div>
        <div className="login-sub">Gestion Hôtel — Connexion</div>
        {error && <div className="alert alert-danger">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-field">
            <label>Identifiant</label>
            <input
              value={nomUtilisateur}
              onChange={(e) => setNomUtilisateur(e.target.value)}
              autoFocus
              required
            />
          </div>
          <div className="form-field">
            <label>Mot de passe</label>
            <div style={{ position: 'relative' }}>
              <input
                type={showPassword ? 'text' : 'password'}
                value={motDePasse}
                onChange={(e) => setMotDePasse(e.target.value)}
                required
                style={{ width: '100%', paddingRight: 40 }}
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                style={{
                  position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)',
                  background: 'none', border: 'none', cursor: 'pointer', fontSize: 18, color: 'var(--ink-600)'
                }}
                aria-label={showPassword ? 'Masquer le mot de passe' : 'Voir le mot de passe'}
              >
                {showPassword ? '🙈' : '👁'}
              </button>
            </div>
          </div>
          <button className="btn btn-brass" type="submit" disabled={loading}>
            {loading ? 'Connexion…' : 'Se connecter'}
          </button>
        </form>
      </div>
    </div>
  );
}
