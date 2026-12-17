import { INITIAL_DB } from './mockData';
// import { supabase } from '../config/supabase';

const delay = (ms = 220) => new Promise((resolve) => setTimeout(resolve, ms));

export const apiService = {
  async fetchGuides() {
    await delay(180);
    // TODO: 接入 Supabase：
    // const { data, error } = await supabase.from('guides').select('*').order('rating', { ascending: false });
    // if (error) throw error;
    // return data;
    return [...INITIAL_DB.guides];
  },

  async createGuide(payload) {
    await delay(300);
    // TODO: 接入 Supabase：
    // const { data, error } = await supabase.from('guides').insert([payload]).select().single();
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

  async createBooking(bookingPayload) {
    await delay(300);
    // TODO: 接入 Supabase：
    // const { data, error } = await supabase.from('bookings').insert([{ ...bookingPayload, status: 'escrow_held' }]).select().single();
    const newOrder = {
      id: `ord-${Math.floor(1000 + Math.random() * 9000)}`,
      status: 'escrow_held',
      rating_given: null,
      ...bookingPayload
    };
    INITIAL_DB.bookings.unshift(newOrder);
    return newOrder;
  },

  async completeAndRateBooking(orderId, guideId, score) {
    await delay(250);
    // TODO: 接入 Supabase RPC 或事务更新
    const order = INITIAL_DB.bookings.find((o) => o.id === orderId);
    if (order) {
      order.status = 'completed';
      order.rating_given = score;
    }
    const guide = INITIAL_DB.guides.find((g) => g.id === guideId);
    if (guide) {
      const updatedRating = (guide.rating * guide.review_count + score) / (guide.review_count + 1);
      guide.rating = Math.round(updatedRating * 10) / 10;
      guide.review_count += 1;
      if (guide.rating < 4.0) {
        guide.status = 'suspended_low_rating';
      }
    }
    return { order, guide };
  },

  async fetchBounties() {
    await delay(180);
    // TODO: 接入 Supabase：
    // const { data, error } = await supabase.from('bounties').select('*, bids:bounty_bids(*)');
    return [...INITIAL_DB.bounties];
  },

  async createBounty(bountyPayload) {
    await delay(250);
    const newBounty = { id: `b-${Date.now()}`, status: 'open', bids: [], ...bountyPayload };
    INITIAL_DB.bounties.unshift(newBounty);
    return newBounty;
  },

  async submitBountyBid(bountyId, bidPayload) {
    await delay(250);
    const bounty = INITIAL_DB.bounties.find((b) => b.id === bountyId);
    const newBid = { id: `bid-${Date.now()}`, ...bidPayload };
    if (bounty) bounty.bids.push(newBid);
    return newBid;
  },

  async fetchPosts() {
    await delay(180);
    return [...INITIAL_DB.posts];
  },

  async createPost(postPayload) {
    await delay(250);
    const newPost = {
      id: `p-${Date.now()}`,
      likes_count: 1,
      liked_by_me: true,
      created_at: '刚刚',
      comments: [],
      ...postPayload
    };
    INITIAL_DB.posts.unshift(newPost);
    return newPost;
  },

  async fetchDestinations() {
    await delay(150);
    return [...INITIAL_DB.destinations];
  }
};
