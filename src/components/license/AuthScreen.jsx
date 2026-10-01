import React from 'react';
import AppLogo from '../AppLogo';

// Cadre commun des écrans hors application (licence, CGU…) : fond animé + carte + logo.
export default function AuthScreen({ title, subtitle, wide = false, children }) {
  return (
    <div className="lp-root lp-root--ready">
      <div className="lp-bg">
        <div className="lp-blob lp-blob-1" />
        <div className="lp-blob lp-blob-2" />
        <div className="lp-blob lp-blob-3" />
        <div className="lp-rays" />
        <div className="lp-grid" />
        <div className="lp-meteors">
          <div className="lp-meteor lp-meteor-1" /><div className="lp-meteor lp-meteor-2" />
          <div className="lp-meteor lp-meteor-3" /><div className="lp-meteor lp-meteor-4" />
          <div className="lp-meteor lp-meteor-5" /><div className="lp-meteor lp-meteor-6" />
        </div>
      </div>

      <div className={`lp-card ${wide ? 'lp-card--wide' : ''}`}>
        <div className="lp-logo">
          <div className="lp-logo__ring lp-logo__ring-1" />
          <div className="lp-logo__ring lp-logo__ring-2" />
          <AppLogo size={48} className="lp-logo__icon" />
        </div>
        <h1 className="lp-title">{title}</h1>
        {subtitle && <p className="lp-sub">{subtitle}</p>}
        {children}
      </div>
    </div>
  );
}
