import React from 'react';
import logo from '../assets/logo.png';

// Logo officiel StockFlow (même visuel que l'icône Windows de l'exécutable).
export default function AppLogo({ size = 32, className = '' }) {
  return (
    <img
      src={logo}
      width={size}
      height={size}
      alt="StockFlow"
      draggable={false}
      className={`app-logo ${className}`.trim()}
    />
  );
}
