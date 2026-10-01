import React from 'react';
import { CGU_SECTIONS } from '../../data/cgu';

// Texte complet des CGU, affiché à l'acceptation et dans Paramètres > Licence.
export default function CguText() {
  return (
    <div className="cgu-box">
      {CGU_SECTIONS.map((s) => (
        <section key={s.title} className="cgu-section">
          <h3 className="cgu-section__title">{s.title}</h3>
          <p className="cgu-section__body">{s.content}</p>
        </section>
      ))}
    </div>
  );
}
