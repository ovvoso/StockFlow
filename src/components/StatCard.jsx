import React from 'react';
export default function StatCard({ icon, label, value, accent, subtitle }) {
  return (
    <div className={`stat-card ${accent ? 'stat-card--accent' : ''}`}>
      <div className="stat-card__icon">{icon}</div>
      <div className="stat-card__body">
        <span className="stat-card__value">{value}</span>
        <span className="stat-card__label">{label}</span>
        {subtitle && <span className="stat-card__sub">{subtitle}</span>}
      </div>
    </div>
  );
}
