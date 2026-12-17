export const INITIAL_DB = {
  guides: [
    {
      id: 'g-101',
      user_id: 'u-001',
      guide_code: 'GD-2026-0101',
      full_name: '陈默 (Ethan)',
      city: '奥克兰',
      country: '新西兰',
      avatar_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&auto=format&fit=crop&q=80',
      rating: 4.9,
      review_count: 48,
      daily_rate: 160,
      has_car: true,
      vehicle_model: '丰田汉兰达 7座 SUV (全险)',
      languages: ['中文', '英语'],
      tags: ['司机兼导游', '摄影达人', '资深吃货'],
      tagline: '奥大研究生 · 旅居新西兰6年',
      bio: '熟悉奥克兰及北岛所有小众黑沙滩与酒庄，自带索尼全画幅微单，免费帮拍旅拍大片，老人小孩出行节奏把控极佳。',
      is_verified: true,
      status: 'active'
    },
    {
      id: 'g-102',
      user_id: 'u-002',
      guide_code: 'GD-2026-0102',
      full_name: '林夏 (Natsu)',
      city: '京都',
      country: '日本',
      avatar_url: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=300&auto=format&fit=crop&q=80',
      rating: 5.0,
      review_count: 62,
      daily_rate: 135,
      has_car: false,
      vehicle_model: '精熟京都电车与巴士路线',
      languages: ['中文', '日语'],
      tags: ['历史文化通', '资深吃货', '摄影达人'],
      tagline: '京都艺术大学在读 · 深度文化向导',
      bio: '带你避开清水寺人潮，深入岚山秘境与本地人排队的老牌怀石料理店，可协助电话预约米其林与和服体验。',
      is_verified: true,
      status: 'active'
    },
    {
      id: 'g-103',
      user_id: 'u-003',
      guide_code: 'GD-2026-0103',
      full_name: 'Marcus 马克',
      city: '皇后镇',
      country: '新西兰',
      avatar_url: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=300&auto=format&fit=crop&q=80',
      rating: 4.8,
      review_count: 35,
      daily_rate: 210,
      has_car: true,
      vehicle_model: '斯巴鲁傲虎四驱越野车',
      languages: ['中文', '英语'],
      tags: ['司机兼导游', '户外探险', '亲子友好'],
      tagline: '持证户外向导 · 冬季滑雪教练',
      bio: '皇后镇、瓦纳卡深度户外玩家，可代订跳伞、滑翔伞协议价，冬季可提供南山雪场一对一陪滑。',
      is_verified: true,
      status: 'active'
    },
    {
      id: 'g-104',
      user_id: 'u-004',
      guide_code: 'GD-2026-0104',
      full_name: 'Sora 苍井',
      city: '雷克雅未克',
      country: '冰岛',
      avatar_url: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=300&auto=format&fit=crop&q=80',
      rating: 4.9,
      review_count: 27,
      daily_rate: 240,
      has_car: true,
      vehicle_model: '路虎发现四驱防滑版',
      languages: ['中文', '英语'],
      tags: ['司机兼导游', '极光猎人', '摄影达人'],
      tagline: '冰岛极光摄影师 · 黄金圈专家',
      bio: '精通冰岛极端天气雪地驾驶，实时追踪太阳风与云层图，带你去无光污染秘境守候欧若拉极光。',
      is_verified: true,
      status: 'active'
    },
    {
      id: 'g-105',
      user_id: 'u-005',
      guide_code: 'GD-2026-0105',
      full_name: '张伟 (低分降权演示)',
      city: '奥克兰',
      country: '新西兰',
      avatar_url: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=300&auto=format&fit=crop&q=80',
      rating: 3.7,
      review_count: 14,
      daily_rate: 95,
      has_car: true,
      vehicle_model: '紧凑型两厢轿车',
      languages: ['中文'],
      tags: ['司机兼导游'],
      tagline: '兼职接送司机',
      bio: '提供机场接送与市区基础代步服务。',
      is_verified: true,
      status: 'suspended_low_rating'
    }
  ],
  bounties: [
    {
      id: 'b-201',
      traveler_name: '王女士 (北京)',
      title: '7月2日奥克兰周边3日游，带父母出行需有车+慢节奏',
      city: '奥克兰',
      travel_dates: '2026-07-02 至 2026-07-04 (3天)',
      budget: 540,
      requirements: '需7座舒适SUV · 司机兼导游 · 熟悉中餐',
      description: '一家四口（含两位60岁老人），不希望行程太赶，想去穆里怀黑沙滩、德文波特小镇和霍比特村，希望地陪耐心细心。',
      status: 'open',
      bids: [
        {
          id: 'bid-1',
          guide_id: 'g-101',
          guide_name: '陈默 (Ethan)',
          guide_rating: 4.9,
          proposed_price: 510,
          pitch: '王女士您好！我有7座汉兰达SUV，上下车非常方便老人，霍比特村门票我也可以提前帮您代订省去排队。'
        }
      ]
    },
    {
      id: 'b-202',
      traveler_name: '阿泽 (上海)',
      title: '京都红叶季双人情侣跟拍 + 小众寺庙一日游',
      city: '京都',
      travel_dates: '2026-11-20 (1天)',
      budget: 180,
      requirements: '摄影技术好 · 懂日语预约餐厅',
      description: '想避开游客拍一组和服写真，顺便找一家当地人常去的和牛烤肉店，需要地陪提前帮忙电话预约。',
      status: 'open',
      bids: []
    }
  ],
  posts: [
    {
      id: 'p-301',
      author_name: '陈默 (Ethan)',
      author_avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&auto=format&fit=crop&q=80',
      author_role: 'guide',
      linked_guide_id: 'g-101',
      city: '奥克兰',
      category: '私藏路线',
      title: '奥克兰本地人私藏！比天空塔更适合看日落的3个免费秘境',
      content: '很多游客来奥克兰只知道去伊甸山和天空塔，其实北岸的 Takapuna 海岸线和西区的 Piha 狮子岩日落才真正让人震撼。建议下午4点出发，顺路还能在当地鱼薯店买一份现炸 Snapper...',
      image_url: 'https://images.unsplash.com/photo-1507699622108-4be3abd695ad?w=800&auto=format&fit=crop&q=80',
      likes_count: 86,
      liked_by_me: false,
      created_at: '2小时前',
      comments: [{ id: 'c-1', user_name: '小鹿乱撞', content: '太实用了！下个月去奥克兰就准备找你带路~' }]
    },
    {
      id: 'p-302',
      author_name: '林夏 (Natsu)',
      author_avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100&auto=format&fit=crop&q=80',
      author_role: 'guide',
      linked_guide_id: 'g-102',
      city: '京都',
      category: '避坑指南',
      title: '京都清水寺早上6点半是什么体验？附最新交通与餐厅预约贴士',
      content: '想要拍出空无一人的二年坂、三年坂，一定要赶在早7点前抵达！另外提醒大家，京都现在很多网红餐厅不支持现场排队，必须提前两周用日语电话预约。',
      image_url: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?w=800&auto=format&fit=crop&q=80',
      likes_count: 124,
      liked_by_me: false,
      created_at: '5小时前',
      comments: []
    }
  ],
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
  bookings: [
    {
      id: 'ord-8803',
      traveler_id: 'u-traveler-88',
      traveler_name: '周小姐 (成都)',
      guide_id: 'g-101',
      guide_name: '陈默 (Ethan)',
      city: '奥克兰',
      start_date: '2026-06-25',
      days: 2,
      total_amount: 320,
      status: 'in_progress', // 'in_progress' (正在进行) | 'escrow_held' (即将进行) | 'completed' (已经完成)
      rating_given: null
    },
    {
      id: 'ord-8801',
      traveler_id: 'u-traveler-01',
      traveler_name: '林小鹿 (自由行旅客)',
      guide_id: 'g-102',
      guide_name: '林夏 (Natsu)',
      city: '京都',
      start_date: '2026-06-18',
      days: 1,
      total_amount: 135,
      status: 'escrow_held',
      rating_given: null
    },
    {
      id: 'ord-8802',
      traveler_id: 'u-traveler-01',
      traveler_name: '林小鹿 (自由行旅客)',
      guide_id: 'g-101',
      guide_name: '陈默 (Ethan)',
      city: '奥克兰',
      start_date: '2026-07-05',
      days: 2,
      total_amount: 320,
      status: 'escrow_held',
      rating_given: null
    },
    {
      id: 'ord-8795',
      traveler_id: 'u-traveler-99',
      traveler_name: '王先生 (杭州)',
      guide_id: 'g-101',
      guide_name: '陈默 (Ethan)',
      city: '奥克兰',
      start_date: '2026-05-12',
      days: 3,
      total_amount: 480,
      status: 'completed',
      rating_given: 5
    },
    {
      id: 'ord-8790',
      traveler_id: 'u-traveler-77',
      traveler_name: '赵女士 (广州)',
      guide_id: 'g-101',
      guide_name: '陈默 (Ethan)',
      city: '奥克兰',
      start_date: '2026-04-18',
      days: 1,
      total_amount: 160,
      status: 'completed',
      rating_given: 5
    }
  ]
};
