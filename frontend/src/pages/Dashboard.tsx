import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { DashboardStats } from '../types';
import { PageHeader } from '../components/Layout';
import { fmtMoney } from '../components/ui';

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<DashboardStats>('/dashboard')
      .then(setStats)
      .catch(() => setStats({
        totalChambres: 0,
        chambresParStatut: [],
        arriveesAujourdhui: 0,
        departsAujourdhui: 0,
        encaisseAujourdhui: 0,
        facturesImpayees: { c: 0, total: 0 },
        reservationsActives: 0,
      }))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="loading-center">Chargement…</div>;
  if (!stats) return null;

  const parStatut = (statut: string) => stats.chambresParStatut.find(s => s.statut === statut)?.c || 0;

  return (
    <>
      <PageHeader title="Tableau de bord" />
      <div className="page-content">
        <div className="stat-grid">
          <div className="stat-card accent">
            <div className="label">Chambres</div>
            <div className="value">{stats.totalChambres}</div>
            <div className="sub">{parStatut('Libre')} libres · {parStatut('Occupée')} occupées</div>
          </div>
          <div className="stat-card">
            <div className="label">Arrivées aujourd'hui</div>
            <div className="value">{stats.arriveesAujourdhui}</div>
            <div className="sub">Réservations attendues</div>
          </div>
          <div className="stat-card">
            <div className="label">Départs aujourd'hui</div>
            <div className="value">{stats.departsAujourdhui}</div>
            <div className="sub">Check-out prévus</div>
          </div>
          <div className="stat-card">
            <div className="label">Encaissé aujourd'hui</div>
            <div className="value">{fmtMoney(stats.encaisseAujourdhui)}</div>
            <div className="sub">Total caisse du jour</div>
          </div>
          <div className="stat-card">
            <div className="label">Réservations actives</div>
            <div className="value">{stats.reservationsActives}</div>
            <div className="sub">En cours ou à venir</div>
          </div>
          <div className="stat-card">
            <div className="label">Factures impayées</div>
            <div className="value">{stats.facturesImpayees.c}</div>
            <div className="sub">{fmtMoney(stats.facturesImpayees.total)} en attente</div>
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h2>Occupation des chambres</h2></div>
          <div className="card-pad">
            <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
              {(['Libre', 'Réservée', 'Occupée', 'Maintenance'] as const).map(s => (
                <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{
                    width: 10, height: 10, borderRadius: '50%',
                    background: s === 'Libre' ? 'var(--success)' : s === 'Occupée' ? 'var(--danger)' : s === 'Réservée' ? 'var(--warning)' : 'var(--text-muted)'
                  }} />
                  <span className="text-muted" style={{ fontSize: 13 }}>{s}: <strong style={{ color: 'var(--text)' }}>{parStatut(s)}</strong></span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
