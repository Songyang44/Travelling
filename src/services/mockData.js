export const INITIAL_DB = {
  guides: [],
  bounties: [],
  posts: [],
  destinations: [
    {
      id: 'd-401',
      city: '奥克兰',
      english_name: 'Auckland',
      country: '新西兰 · 北岛',
      cover_url: 'https://images.unsplash.com/photo-1507699622108-4be3abd695ad?w=800&auto=format&fit=crop&q=80',
      best_months: ['12月', '1月', '2月', '3月'],
      season_summary: '12月 - 次年2月为南半球盛夏，阳光充沛、海水温暖，最适合出海观鲸、怀赫科岛品酒与黑沙滩日落徒步。',
      festivals: [
        { name: '奥克兰元宵灯节 (Lantern Festival)', date: '每年 2月', highlight: '南半球规模最大的文化庆典与烟花秀' },
        { name: '海港帆船节 (Anniversary Regatta)', date: '每年 1月底', highlight: '“千帆之都”数百艘帆船同框竞渡' }
      ],
      essential_tips: '市区公交可使用 AT HOP 卡；前往周边黑沙滩、霍比特村建议预约有车地陪，新西兰右舵靠左行驶需格外留意。'
    },
    {
      id: 'd-402',
      city: '京都',
      english_name: 'Kyoto',
      country: '日本 · 关西',
      cover_url: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?w=800&auto=format&fit=crop&q=80',
      best_months: ['3月', '4月', '11月', '12月'],
      season_summary: '3月下旬-4月中旬为樱花季，11月中旬-12月初为红叶季，古刹与自然色彩交融，是京都颜值巅峰。',
      festivals: [
        { name: '京都祇园祭 (Gion Matsuri)', date: '每年 7月1日-31日', highlight: '日本三大祭典之一，华丽山鉾花车巡行' },
        { name: '岚山花灯路', date: '每年 12月', highlight: '竹林小径与渡月桥梦幻夜间点灯' }
      ],
      essential_tips: '怀石料理与人气烧肉店需提前2-4周日语电话预约；京都市内巴士旺季易堵车，建议地铁+步行结合。'
    },
    {
      id: 'd-403',
      city: '皇后镇',
      english_name: 'Queenstown',
      country: '新西兰 · 南岛',
      cover_url: 'https://images.unsplash.com/photo-1589802829985-817e51171b92?w=800&auto=format&fit=crop&q=80',
      best_months: ['6月', '7月', '8月', '12月', '1月'],
      season_summary: '四季皆宜：6-8月为世界级南半球反季滑雪胜地；11-4月适合高空跳伞、喷射快艇与高山徒步。',
      festivals: [
        { name: '皇后镇冬季嘉年华', date: '每年 6月下旬', highlight: '雪山派对、烟花秀与冰上趣味赛' },
        { name: '箭镇金秋节 (Arrowtown Autumn)', date: '每年 4月下旬', highlight: '南半球最绚烂的五彩秋叶盛典' }
      ],
      essential_tips: '跳伞与滑翔伞受高空风速影响大，务必安排在抵达皇后镇的前两天，留出天气改期余地。'
    },
    {
      id: 'd-404',
      city: '雷克雅未克',
      english_name: 'Reykjavik',
      country: '冰岛 · 首都圈',
      cover_url: 'https://images.unsplash.com/photo-1529963183134-61a90db47eaf?w=800&auto=format&fit=crop&q=80',
      best_months: ['9月', '10月', '11月', '2月', '3月'],
      season_summary: '9月至次年3月黑夜漫长，是观测北极光与探秘蓝冰洞的最佳窗口；6-8月则为午夜阳光与自驾环岛季。',
      festivals: [
        { name: '冰岛电波音乐节 (Iceland Airwaves)', date: '每年 11月', highlight: '全球独立音乐人在极光之城狂欢' },
        { name: '雷克雅未克冬季灯光节', date: '每年 2月初', highlight: '全城艺术灯光装置与免费博物馆之夜' }
      ],
      essential_tips: '冬季冰岛路面暗冰多、横风强，强烈建议雇佣熟悉本地路况的四驱车地陪担任司机兼向导。'
    }
  ],
  bookings: []
};
