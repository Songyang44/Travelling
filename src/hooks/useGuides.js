import { useState, useMemo, useCallback } from 'react';
import { guideService } from '../services/guideService';
import { filterAndSortGuides } from '../utils/filters';

export function useGuides(notify) {
  const [guides, setGuides] = useState([]);
  const [filters, setFilters] = useState({
    city: 'all',
    lang: 'all',
    tag: 'all',
    maxPrice: 9999,
    keyword: ''
  });

  const updateFilter = useCallback((key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }, []);

  const resetFilters = useCallback(() => {
    setFilters({ city: 'all', lang: 'all', tag: 'all', maxPrice: 9999, keyword: '' });
  }, []);

  const filteredGuides = useMemo(
    () => filterAndSortGuides(guides, filters),
    [guides, filters]
  );

  const registerGuide = async (formData) => {
    const created = await guideService.create(formData);
    setGuides((prev) => [created, ...prev]);
    notify(`欢迎加入！地陪主页【${created.full_name}】已同步上架。`, 'success');
    return created;
  };

  const syncUpdatedGuide = useCallback((updatedGuide) => {
    if (!updatedGuide) return;
    setGuides((prev) => prev.map((g) => (g.id === updatedGuide.id ? { ...updatedGuide } : g)));
  }, []);

  return {
    guides,
    setGuides,
    filters,
    updateFilter,
    resetFilters,
    filteredGuides,
    registerGuide,
    syncUpdatedGuide
  };
}
