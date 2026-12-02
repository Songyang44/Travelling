import { INITIAL_DB } from './mockData';
import { calculateGuideRating } from '../utils/formatters';
// import { supabase } from '../config/supabase';

const delay = (ms = 220) => new Promise((r) => setTimeout(r, ms));

export const bookingService = {
  async create(payload) {
    await delay();
    // TODO: const { data } = await supabase.from('bookings').insert([{ ...payload, status: 'escrow_held' }]).select().single();
    const order = {
      id: `ord-${Math.floor(1000 + Math.random() * 9000)}`,
      status: 'escrow_held',
      rating_given: null,
      ...payload
    };
    INITIAL_DB.bookings.unshift(order);
    return order;
  },

  async startService(orderId) {
    await delay(180);
    // TODO: await supabase.from('bookings').update({ status: 'in_progress' }).eq('id', orderId);
    const order = INITIAL_DB.bookings.find((o) => o.id === orderId);
    if (order) {
      order.status = 'in_progress';
    }
    return order ? { ...order } : null;
  },

  async completeAndRate(orderId, guideId, score) {
    await delay();
    // TODO: 更新 bookings 表并触发 Supabase Trigger 重算 guides 评分
    const order = INITIAL_DB.bookings.find((o) => o.id === orderId);
    if (order) {
      order.status = 'completed';
      order.rating_given = score;
    }

    const guide = INITIAL_DB.guides.find((g) => g.id === guideId);
    if (guide) {
      const next = calculateGuideRating(guide.rating, guide.review_count, score);
      guide.rating = next.rating;
      guide.review_count = next.review_count;
      guide.status = next.status;
    }
    return { order, guide };
  }
};
