import React from 'react';

export default function Pagination({ page, totalPages, total, pageSize, onPageChange }) {
  if (totalPages <= 1) return null;

  const start = page * pageSize + 1;
  const end = Math.min((page + 1) * pageSize, total);

  return (
    <div className="pagination">
      <button
        className="btn btn--ghost btn--sm"
        disabled={page === 0}
        onClick={() => onPageChange(page - 1)}
      >
        &larr; Précédent
      </button>
      <span className="pagination__info">
        {start}–{end} sur {total}
      </span>
      <button
        className="btn btn--ghost btn--sm"
        disabled={page >= totalPages - 1}
        onClick={() => onPageChange(page + 1)}
      >
        Suivant &rarr;
      </button>
    </div>
  );
}
