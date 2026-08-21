import { useEffect, useState, useRef } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import { ParametreHotel } from '../types';

const NAV_ITEMS = [
  { to: '/', icon: '◈', label: 'Tableau de bord', end: true },
  { to: '/chambres', icon: '🛏', label: 'Chambres' },
  { to: '/reservations', icon: '📖', label: 'Réservations' },
  { to: '/clients', icon: '👤', label: 'Clients' },
  { to: '/caisse', icon: '💰', label: 'Caisse' },
  { to: '/factures', icon: '🧾', label: 'Factures' },
  { to: '/services', icon: '🛎', label: 'Services', adminOnly: true },
  { to: '/utilisateurs', icon: '🔑', label: 'Utilisateurs', adminOnly: true },
  { to: '/parametres', icon: '⚙', label: 'Paramètres', adminOnly: true },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [hotel, setHotel] = useState<ParametreHotel | null>(null);
  const [showSyncBanner, setShowSyncBanner] = useState(false);
  const versionRef = useRef(0);

  useEffect(() => {
    api.get<ParametreHotel>('/parametres').then(setHotel).catch(() => {});
  }, []);

  useEffect(() => {
    let mounted = true;
    const check = async () => {
      try {
        const { version } = await api.get<{ version: number }>('/sync/version');
        if (mounted && versionRef.current > 0 && version !== versionRef.current) {
          setShowSyncBanner(true);
        }
        versionRef.current = version;
      } catch {}
    };
    check();
    const interval = setInterval(check, 5000);
    const onFocus = () => { check(); };
    window.addEventListener('focus', onFocus);
    return () => {
      mounted = false;
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  function handleRefresh() {
    setShowSyncBanner(false);
    window.location.reload();
  }

  function handleLogout() {
    logout();
    navigate('/login');
  }

  const nomHotel = hotel?.nom_hotel || 'Gestion Hôtel';

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {hotel?.logo ? (
            <img
              src={hotel.logo}
              alt="Logo"
              style={{ width: 42, height: 42, objectFit: 'contain', borderRadius: 6, background: '#fff', padding: 2 }}
            />
          ) : (
            <span className="mark">{nomHotel.charAt(0)}</span>
          )}
          <span className="name" style={{ lineHeight: 1.2 }}>{nomHotel}</span>
        </div>
        <nav className="sidebar-nav">
          {NAV_ITEMS.filter(item => !item.adminOnly || user?.role === 'Administrateur').map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
            >
              <span className="icon">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="sidebar-user">
            <span className="name">{user?.prenom} {user?.nom}</span>
            <span className="role">{user?.role}</span>
          </div>
          <button className="btn-logout" onClick={handleLogout}>Se déconnecter</button>
        </div>
      </aside>
      <div className="main-area">
        {showSyncBanner && (
          <div className="sync-banner">
            Données modifiées par un autre utilisateur.
            <button className="btn btn-sm btn-outline sync-banner-btn" onClick={handleRefresh}>Actualiser</button>
          </div>
        )}
        <Outlet />
      </div>
    </div>
  );
}

export function PageHeader({ title, actions }: { title: string; actions?: React.ReactNode }) {
  return (
    <div className="topbar">
      <h1>{title}</h1>
      <div>{actions}</div>
    </div>
  );
}
