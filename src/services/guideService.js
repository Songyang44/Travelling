import { INITIAL_DB } from './mockData';
// import { supabase } from '../config/supabase';

const delay = (ms = 200) => new Promise((r) => setTimeout(r, ms));

export const guideService = {
  async getAll() {
    await delay();
    // TODO: const { data } = await supabase.from('guides').select('*').order('rating', { ascending: false });
    return [...INITIAL_DB.guides];
  },

  async create(payload) {
    await delay(280);
    // TODO: const { data } = await supabase.from('guides').insert([payload]).select().single();
    const newGuide = {
      id: `g-${Date.now()}`,
      user_id: 'u-current',
      rating: 5.0,
      review_count: 1,
      is_verified: true,
      status: 'active',
      ...payload
    };
    INITIAL_DB.guides.unshift(newGuide);
    return newGuide;
  },

  async update(guideId, updates) {
    await delay(220);
    // TODO: const { data } = await supabase.from('guides').update(updates).eq('id', guideId).select().single();
    const target = INITIAL_DB.guides.find((g) => g.id === guideId);
    if (!target) return null;
    Object.assign(target, updates);
    return { ...target };
  }
};
