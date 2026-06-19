import { useState, useCallback } from 'react';

export function useDateFilter(storeId = null) {
  const [filterMode, setFilterMode] = useState('all');
  const [filterDate, setFilterDate] = useState(new Date().toISOString().slice(0, 10));
  const [filterMonth, setFilterMonth] = useState(new Date().toISOString().slice(0, 7));

  const getFilters = useCallback(() => {
    const f = {};
    if (filterMode === 'day') { f.period = 'day'; f.date = filterDate; }
    else if (filterMode === 'month') { f.period = 'month'; f.month = filterMonth; }
    if (storeId) f.store_id = storeId;
    return f;
  }, [filterMode, filterDate, filterMonth, storeId]);

  return {
    filterMode, setFilterMode,
    filterDate, setFilterDate,
    filterMonth, setFilterMonth,
    getFilters,
  };
}
