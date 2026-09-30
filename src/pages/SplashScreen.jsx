import React from 'react';
import AppLogo from '../components/AppLogo';

export default function SplashScreen() {
  return (
    <div className="splash-screen">
      <div className="splash-blobs">
        <div className="splash-blob splash-blob-1" />
        <div className="splash-blob splash-blob-2" />
        <div className="splash-blob splash-blob-3" />
      </div>
      <div className="splash-content">
        <AppLogo size={96} className="splash-logo" />
        <h1 className="splash-title">StockFlow</h1>
        <p className="splash-sub">Gestion de stock intelligente</p>
        <div className="splash-loader">
          <div className="splash-loader-bar" />
        </div>
      </div>
    </div>
  );
}
