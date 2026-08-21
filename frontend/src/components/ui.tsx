import { ReactNode } from 'react';

export function Modal({
  title, onClose, children, wide,
}: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal ${wide ? 'wide' : ''}`}>
        <div className="modal-header">
          <h2>{title}</h2>
          <button className="modal-close" onClick={onClose} aria-label="Fermer">✕</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

const STATUT_COLORS: Record<string, string> = {
  Libre: 'success', Occupée: 'danger', Réservée: 'warning', Maintenance: 'neutral',
  Payée: 'success', Impayée: 'danger', Partielle: 'warning',
  CheckIn: 'info', CheckOut: 'success', Confirmée: 'info', Annulée: 'danger',
  Administrateur: 'info', Réceptionniste: 'neutral', Caissier: 'warning',
};

export function StatusBadge({ value }: { value: string }) {
  const color = STATUT_COLORS[value] || 'neutral';
  return <span className={`badge badge-${color}`}>{value}</span>;
}

export function fmtMoney(n: number | undefined, devise = 'Ar') {
  return `${Math.round(n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} ${devise}`;
}

export function fmtDate(d?: string) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('fr-FR');
}

export function fmtDateTime(d?: string) {
  if (!d) return '—';
  return new Date(d).toLocaleString('fr-FR');
}
