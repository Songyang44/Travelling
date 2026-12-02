/**
 * 地陪多条件过滤（含关键词检索）与评分降序排列纯函数
 */
export const filterAndSortGuides = (guides, { city, lang, tag, maxPrice, keyword = '' }) => {
  const kw = keyword.trim().toLowerCase();
  return guides
    .filter((g) => {
      const matchCity = city === 'all' || g.city === city;
      const matchLang = lang === 'all' || g.languages.includes(lang);
      const matchTag = tag === 'all' || g.tags.includes(tag);
      const matchPrice = g.daily_rate <= maxPrice;
      const matchKeyword =
        !kw ||
        [
          g.full_name,
          g.city,
          g.country,
          g.tagline,
          g.bio,
          g.vehicle_model,
          ...(g.tags || []),
          ...(g.languages || [])
        ]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(kw));

      return matchCity && matchLang && matchTag && matchPrice && matchKeyword;
    })
    .sort((a, b) => b.rating - a.rating);
};

/**
 * 游客悬赏大厅关键词检索纯函数（供地陪搜索符合自身条件的悬赏单）
 */
export const filterBountiesByKeyword = (bounties, keyword = '') => {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return bounties;
  return bounties.filter((b) =>
    [b.title, b.city, b.requirements, b.description, b.traveler_name, b.travel_dates]
      .filter(Boolean)
      .some((field) => String(field).toLowerCase().includes(kw))
  );
};

/**
 * 互动社区帖子关键词检索纯函数（供游客与地陪搜索感兴趣的游记/攻略）
 */
export const filterPostsByKeyword = (posts, keyword = '') => {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return posts;
  return posts.filter((p) =>
    [p.title, p.content, p.city, p.category, p.author_name]
      .filter(Boolean)
      .some((field) => String(field).toLowerCase().includes(kw))
  );
};
