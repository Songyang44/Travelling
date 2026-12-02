import { INITIAL_DB } from './mockData';
import { supabase, isSupabaseConfigured } from '../config/supabase';

const delay = (ms = 200) => new Promise((r) => setTimeout(r, ms));

export const guideService = {
  async getAll() {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('guides')
        .select('*')
        .order('rating', { ascending: false });

      if (!error && Array.isArray(data)) {
        // 将云端真实注册的地陪与本地演示数据合并展示（避免刚建库时列表过空）
        const cloudCodes = new Set(data.map((g) => g.guide_code));
        const fallbackGuides = INITIAL_DB.guides.filter((g) => !cloudCodes.has(g.guide_code));
        return [...data, ...fallbackGuides];
      }
    }

    await delay();
    return [...INITIAL_DB.guides];
  },

  async create(payload) {
    if (isSupabaseConfigured && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData?.session?.user?.id || null;
      const guideCode = payload.guide_code || `GD-2026-${Math.floor(1000 + Math.random() * 9000)}`;

      const { data, error } = await supabase
        .from('guides')
        .insert([{ ...payload, user_id: userId, guide_code: guideCode }])
        .select()
        .single();

      if (!error && data) return data;
    }

    await delay(280);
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
    if (isSupabaseConfigured && supabase && !String(guideId).startsWith('g-')) {
      const { data, error } = await supabase
        .from('guides')
        .update(updates)
        .eq('id', guideId)
        .select()
        .single();

      if (!error && data) return data;
    }

    await delay(220);
    const target = INITIAL_DB.guides.find((g) => g.id === guideId);
    if (!target) return null;
    Object.assign(target, updates);
    return { ...target };
  }
};
