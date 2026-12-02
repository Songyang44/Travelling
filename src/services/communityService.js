import { INITIAL_DB } from './mockData';
// import { supabase } from '../config/supabase';

const delay = (ms = 200) => new Promise((r) => setTimeout(r, ms));

export const bountyService = {
  async getAll() {
    await delay();
    // TODO: const { data } = await supabase.from('bounties').select('*, bids:bounty_bids(*)');
    return [...INITIAL_DB.bounties];
  },
  async create(payload) {
    await delay();
    const item = { id: `b-${Date.now()}`, status: 'open', bids: [], ...payload };
    INITIAL_DB.bounties.unshift(item);
    return item;
  },
  async addBid(bountyId, bidPayload) {
    await delay();
    const bounty = INITIAL_DB.bounties.find((b) => b.id === bountyId);
    const bid = { id: `bid-${Date.now()}`, ...bidPayload };
    if (bounty) bounty.bids.push(bid);
    return bid;
  }
};

export const forumService = {
  async getAll() {
    await delay();
    // TODO: const { data } = await supabase.from('forum_posts').select('*, comments:post_comments(*)');
    return [...INITIAL_DB.posts];
  },
  async create(payload) {
    await delay();
    const post = {
      id: `p-${Date.now()}`,
      likes_count: 1,
      liked_by_me: true,
      created_at: '刚刚',
      comments: [],
      ...payload
    };
    INITIAL_DB.posts.unshift(post);
    return post;
  }
};

export const wikiService = {
  async getAll() {
    await delay(150);
    // TODO: const { data } = await supabase.from('official_destinations').select('*');
    return [...INITIAL_DB.destinations];
  }
};
