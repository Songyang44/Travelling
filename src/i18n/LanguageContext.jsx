import React, { createContext, useContext, useCallback, useMemo } from 'react';
import { useTranslation as useReactI18nextTranslation } from 'react-i18next';
import { normalizeLocale } from './index';

const DYNAMIC_DICT = {
  en: {
    // 车型与出行方式标签
    '丰田汉兰达 7座 SUV (全险)': 'Toyota Highlander 7-Seat SUV (Full Insurance)',
    '丰田汉兰达 7座 SUV（全险）': 'Toyota Highlander 7-Seat SUV (Full Insurance)',
    'SUV 5座舒适型 (全险)': '5-Seat Comfort SUV (Full Insurance)',
    'SUV 5座舒适型（全险）': '5-Seat Comfort SUV (Full Insurance)',
    'SUV 5座舒适型': '5-Seat Comfort SUV',
    '斯巴鲁傲虎四驱越野车': 'Subaru Outback AWD',
    '路虎发现四驱防滑版': 'Land Rover Discovery 4WD (Winter Spec)',
    '紧凑型两厢轿车': 'Compact Hatchback',
    '自有私家车 (认证通过)': 'Private Car (Verified)',
    '精熟京都电车与巴士路线': 'Kyoto Train & Bus Route Expert',
    '公共交通/徒步向导': 'Transit / Walking Guide',
    '丰田汉兰达': 'Toyota Highlander',
    '斯巴鲁傲虎': 'Subaru Outback',
    '路虎发现': 'Land Rover Discovery',
    '四驱越野车': '4WD Off-Road',
    '两厢轿车': 'Hatchback',
    '7座': '7-Seat',
    '5座': '5-Seat',
    '舒适型': 'Comfort',
    '全险': 'Full Insurance',
    '（全险）': ' (Full Insurance)',
    '私家车': 'Private Car',
    // 地陪认证身份标语与个人简介
    '认证兼职地陪 · 奥克兰本地向导': 'Verified Part-Time Guide · Auckland Local',
    '新晋认证兼职地陪': 'Newly Verified Local Guide',
    '认证兼职地陪': 'Verified Part-Time Guide',
    '奥大研究生 · 旅居新西兰6年': 'UoA Postgraduate · 6 Yrs in NZ',
    '京都艺术大学在读 · 深度文化向导': 'Kyoto Univ. of the Arts · Culture Guide',
    '持证户外向导 · 冬季滑雪教练': 'Certified Outdoor Guide · Ski Instructor',
    '冰岛极光摄影师 · 黄金圈专家': 'Iceland Aurora Photographer · Golden Circle Pro',
    '兼职接送司机': 'Part-Time Transfer Driver',
    '熟悉北岛所有景点及打卡点': 'Familiar with all must-visit spots and hidden gems across the North Island.',
    '熟悉奥克兰及北岛所有小众黑沙滩与酒庄，自带索尼全画幅微单，免费帮拍旅拍大片，老人小孩出行节奏把控极佳。': 'Knows every hidden black-sand beach and winery around Auckland & North Island. Brings a Sony full-frame camera for complimentary travel photos; great pacing for families and seniors.',
    '带你避开清水寺人潮，深入岚山秘境与本地人排队的老牌怀石料理店，可协助电话预约米其林与和服体验。': 'Beat the crowds at Kiyomizu-dera and explore hidden Arashiyama spots & local-favorite kaiseki restaurants. Can assist with Michelin dining & kimono bookings.',
    '皇后镇、瓦纳卡深度户外玩家，可代订跳伞、滑翔伞协议价，冬季可提供南山雪场一对一陪滑。': 'Outdoor expert in Queenstown & Wanaka. Access to partner rates for skydiving & paragliding, plus 1-on-1 ski coaching in winter.',
    '精通冰岛极端天气雪地驾驶，实时追踪太阳风与云层图，带你去无光污染秘境守候欧若拉极光。': 'Experienced in Icelandic winter 4WD driving. Tracks solar wind & cloud forecasts in real time to take you to dark-sky aurora spots.',
    '提供机场接送与市区基础代步服务。': 'Provides airport transfers and basic city transport services.',
    // 技能与语言标签
    '司机兼导游': 'Driver & Guide',
    '摄影达人': 'Photography',
    '资深吃货': 'Local Foodie',
    '历史文化通': 'History & Culture',
    '极光猎人': 'Aurora Hunter',
    '亲子友好': 'Family Friendly',
    '户外探险': 'Outdoor Adventure',
    '中文': 'Chinese',
    '英语': 'English',
    '日语': 'Japanese',
    '法语': 'French',
    // 官方百科：国家/地区与城市
    '新西兰 · 北岛': 'New Zealand · North Island',
    '新西兰 · 南岛': 'New Zealand · South Island',
    '日本 · 关西': 'Japan · Kansai',
    '冰岛 · 首都圈': 'Iceland · Capital Region',
    '法国 · 法兰西岛': 'France · Île-de-France',
    '奥克兰': 'Auckland',
    '皇后镇': 'Queenstown',
    '京都': 'Kyoto',
    '雷克雅未克': 'Reykjavik',
    '巴黎': 'Paris',
    '新西兰': 'New Zealand',
    '日本': 'Japan',
    '冰岛': 'Iceland',
    '法国': 'France',
    // 官方百科：最佳旅行季节说明
    '12月 - 次年2月为南半球盛夏，阳光充沛、海水温暖，最适合出海观鲸、怀赫科岛品酒与黑沙滩日落徒步。': 'Dec to Feb is Southern Hemisphere summer with warm waters and plenty of sunshine — ideal for whale watching, Waiheke Island wine tasting, and sunset hikes on black-sand beaches.',
    '3月下旬-4月中旬为樱花季，11月中旬-12月初为红叶季，古刹与自然色彩交融，是京都颜值巅峰。': 'Late March to mid-April brings cherry blossoms, while mid-November to early December glows with autumn foliage — Kyoto at its most breathtaking.',
    '四季皆宜：6-8月为世界级南半球反季滑雪胜地；11-4月适合高空跳伞、喷射快艇与高山徒步。': 'Great year-round: Jun–Aug offers world-class winter skiing, while Nov–Apr is prime for skydiving, jet boating, and alpine hiking.',
    '9月至次年3月黑夜漫长，是观测北极光与探秘蓝冰洞的最佳窗口；6-8月则为午夜阳光与自驾环岛季。': 'Long nights from Sep to Mar are best for Northern Lights and ice caves; Jun–Aug brings the Midnight Sun and Ring Road drives.',
    // 官方百科：特色节日与盛典
    '奥克兰元宵灯节 (Lantern Festival)': 'Auckland Lantern Festival',
    '南半球规模最大的文化庆典与烟花秀': 'Largest cultural lantern celebration and fireworks show in the Southern Hemisphere',
    '海港帆船节 (Anniversary Regatta)': 'Auckland Anniversary Regatta',
    '“千帆之都”数百艘帆船同框竞渡': 'Hundreds of sailboats racing across the "City of Sails" harbor',
    '京都祇园祭 (Gion Matsuri)': 'Kyoto Gion Matsuri',
    '日本三大祭典之一，华丽山鉾花车巡行': 'One of Japan’s top three festivals featuring grand Yamaboko float processions',
    '岚山花灯路': 'Arashiyama Hanatouro',
    '竹林小径与渡月桥梦幻夜间点灯': 'Magical evening illumination across the Bamboo Grove and Togetsukyo Bridge',
    '皇后镇冬季嘉年华': 'Queenstown Winter Festival',
    '雪山派对、烟花秀与冰上趣味赛': 'Mountain parties, lakeside fireworks, and playful winter competitions',
    '箭镇金秋节 (Arrowtown Autumn)': 'Arrowtown Autumn Festival',
    '南半球最绚烂的五彩秋叶盛典': 'Vibrant autumn foliage celebration in historic Arrowtown',
    '冰岛电波音乐节 (Iceland Airwaves)': 'Iceland Airwaves Music Festival',
    '全球独立音乐人在极光之城狂欢': 'Global indie artists performing across Reykjavik under the northern skies',
    '雷克雅未克冬季灯光节': 'Reykjavik Winter Lights Festival',
    '全城艺术灯光装置与免费博物馆之夜': 'City-wide light art installations and free Museum Night',
    // 官方百科：交通与行前贴士
    '市区公交可使用 AT HOP 卡；前往周边黑沙滩、霍比特村建议预约有车地陪，新西兰右舵靠左行驶需格外留意。': 'Use an AT HOP card for city transit. For black-sand beaches and Hobbiton, booking a driver-guide is recommended (New Zealand drives on the left).',
    '怀石料理与人气烧肉店需提前2-4周日语电话预约；京都市内巴士旺季易堵车，建议地铁+步行结合。': 'Popular kaiseki and yakiniku restaurants require Japanese phone reservations 2–4 weeks ahead. City buses get congested in peak seasons — combine subways with walking.',
    '跳伞与滑翔伞受高空风速影响大，务必安排在抵达皇后镇的前两天，留出天气改期余地。': 'Skydiving and paragliding are weather-dependent; book them in your first two days in Queenstown to leave buffer time for rescheduling.',
    '冬季冰岛路面暗冰多、横风强，强烈建议雇佣熟悉本地路况的四驱车地陪担任司机兼向导。': 'Winter roads in Iceland have black ice and strong crosswinds; hiring a local 4WD driver-guide is strongly recommended.',
    // 官方百科：日期与月份
    '每年 7月1日-31日': 'Jul 1 – 31 (Annual)',
    '每年 1月底': 'Late Jan (Annual)',
    '每年 2月初': 'Early Feb (Annual)',
    '每年 4月下旬': 'Late Apr (Annual)',
    '每年 6月下旬': 'Late Jun (Annual)',
    '每年 2月': 'Every Feb',
    '每年 11月': 'Every Nov',
    '每年 12月': 'Every Dec',
    '12月': 'Dec',
    '11月': 'Nov',
    '10月': 'Oct',
    '9月': 'Sep',
    '8月': 'Aug',
    '7月': 'Jul',
    '6月': 'Jun',
    '5月': 'May',
    '4月': 'Apr',
    '3月': 'Mar',
    '2月': 'Feb',
    '1月': 'Jan',
    // 游客悬赏 & 互动社区内置数据
    '7月2日奥克兰周边3日游，带父母出行需有车+慢节奏': '3-Day Auckland Area Family Trip (Jul 2) · Car Needed & Relaxed Pace',
    '一家四口（含两位60岁老人），不希望行程太赶，想去穆里怀黑沙滩、德文波特小镇和霍比特村，希望地陪耐心细心。': 'Family of 4 (including two seniors in their 60s). Looking for a patient guide with a car for Muriwai Beach, Devonport, and Hobbiton at an easy pace.',
    '需7座舒适SUV · 司机兼导游 · 熟悉中餐': '7-Seat SUV · Driver & Guide · Good Chinese Food Spots',
    '2026-07-02 至 2026-07-04 (3天)': 'Jul 2 – Jul 4, 2026 (3 Days)',
    '王女士 (北京)': 'Ms. Wang (Beijing)',
    '王女士您好！我有7座汉兰达SUV，上下车非常方便老人，霍比特村门票我也可以提前帮您代订省去排队。': 'Hi Ms. Wang! I drive a 7-seat Highlander SUV that is very comfortable for seniors, and I can pre-book Hobbiton tickets to skip the lines.',
    '京都红叶季双人情侣跟拍 + 小众寺庙一日游': 'Kyoto Autumn Foliage Couple Photoshoot + Hidden Temples (1 Day)',
    '想避开游客拍一组和服写真，顺便找一家当地人常去的和牛烤肉店，需要地陪提前帮忙电话预约。': 'Looking to shoot kimono portraits away from crowds and dine at a local-favorite Wagyu BBQ restaurant (need help calling ahead to book).',
    '摄影技术好 · 懂日语预约餐厅': 'Great Photography · Japanese Dining Reservations',
    '2026-11-20 (1天)': 'Nov 20, 2026 (1 Day)',
    '阿泽 (上海)': 'Aze (Shanghai)',
    '冰岛南岸黑沙滩+蓝冰洞2日追极光小团': '2-Day Iceland South Coast Black Sand Beach + Blue Ice Cave & Aurora',
    '两位男生同行，摄影爱好者，希望晚上能追极光，白天沿途打卡斯科加瀑布与维克镇黑沙滩。': 'Two friends who love photography. Hoping to chase the aurora at night and visit Skogafoss & Vik black-sand beach by day.',
    '四驱越野车 · 熟悉雪地驾驶': '4WD SUV · Experienced Snow Driver',
    '2026-12-15 至 2026-12-16 (2天)': 'Dec 15 – Dec 16, 2026 (2 Days)',
    'Kevin (深圳)': 'Kevin (Shenzhen)',
    '奥克兰本地人私藏！比天空塔更适合看日落的3个免费秘境': 'Auckland Locals’ Secrets: 3 Free Sunset Spots Better Than Sky Tower',
    '很多游客来奥克兰只知道去伊甸山和天空塔，其实北岸的 Takapuna 海岸线和西区的 Piha 狮子岩日落才真正让人震撼。建议下午4点出发，顺路还能在当地鱼薯店买一份现炸 Snapper...': 'Most visitors only head to Mt Eden or Sky Tower, but sunset at Takapuna Beach on the North Shore and Lion Rock at Piha is truly unforgettable. Leave around 4 PM and grab fresh Snapper fish & chips along the way...',
    '京都清水寺早上6点半是什么体验？附最新交通与餐厅预约贴士': 'What Is Kiyomizu-dera Like at 6:30 AM? Plus Latest Transit & Dining Tips',
    '想要拍出空无一人的二年坂、三年坂，一定要赶在早7点前抵达！另外提醒大家，京都现在很多网红餐厅不支持现场排队，必须提前两周用日语电话预约。': 'To capture Ninenzaka and Sannenzaka completely empty, arrive before 7 AM! Also note many top Kyoto restaurants no longer take walk-ins and require Japanese phone bookings 2 weeks ahead.',
    '太实用了！下个月去奥克兰就准备找你带路~': 'Super helpful! Planning to book you when we visit Auckland next month~',
    '私藏路线': 'Hidden Gems',
    '日落': 'Sunset',
    '避坑': 'Tips & Traps',
    '避坑指南': 'Avoid Traps',
    '结伴同行': 'Find Buddies',
    '2小时前': '2h ago',
    '5小时前': '5h ago',
    '刚刚': 'Just now',
    '# 新西兰南岛自驾': '# NZ South Island Road Trip',
    '# 京都红叶季避坑': '# Kyoto Autumn Tips',
    '# 冰岛极光摄影机位': '# Iceland Aurora Photo Spots',
    '# 兼职地陪接单日常': '# Local Guide Life',
    '# 亲子出境游攻略': '# Family Travel Guide'
  },
  ja: {
    // 車種・移動手段タグ
    '丰田汉兰达 7座 SUV (全险)': 'トヨタ ハイランダー 7人乗りSUV (フル保険)',
    '丰田汉兰达 7座 SUV（全险）': 'トヨタ ハイランダー 7人乗りSUV (フル保険)',
    'SUV 5座舒适型 (全险)': '5人乗り快適SUV (フル保険)',
    'SUV 5座舒适型（全险）': '5人乗り快適SUV (フル保険)',
    'SUV 5座舒适型': '5人乗り快適SUV',
    '斯巴鲁傲虎四驱越野车': 'スバル アウトバック 4WD',
    '路虎发现四驱防滑版': 'ランドローバー ディスカバリー 4WD (冬仕様)',
    '紧凑型两厢轿车': 'コンパクトハッチバック',
    '自有私家车 (认证通过)': '自家用車 (認証済)',
    '精熟京都电车与巴士路线': '京都の電車・バス路線に精通',
    '公共交通/徒步向导': '公共交通・徒歩ガイド',
    '丰田汉兰达': 'トヨタ ハイランダー',
    '斯巴鲁傲虎': 'スバル アウトバック',
    '路虎发现': 'ランドローバー ディスカバリー',
    '四驱越野车': '4WD SUV',
    '两厢轿车': 'ハッチバック',
    '7座': '7人乗り',
    '5座': '5人乗り',
    '舒适型': '快適仕様',
    '全险': 'フル保険',
    '（全险）': ' (フル保険)',
    '私家车': '自家用車',
    // ガイド肩書き・自己紹介
    '认证兼职地陪 · 奥克兰本地向导': '認定兼業ガイド · オークランド現地案内',
    '新晋认证兼职地陪': '新規認定現地ガイド',
    '认证兼职地陪': '認定兼業ガイド',
    '奥大研究生 · 旅居新西兰6年': 'オークランド大学院生 · NZ在住6年',
    '京都艺术大学在读 · 深度文化向导': '京都芸術大学在学 · 文化ガイド',
    '持证户外向导 · 冬季滑雪教练': '認定アウトドアガイド · スキーコーチ',
    '冰岛极光摄影师 · 黄金圈专家': 'アイスランドオーロラ写真家 · ゴールデンサークル専門',
    '兼职接送司机': '兼業送迎ドライバー',
    '熟悉北岛所有景点及打卡点': 'ニュージーランド北島の観光スポットや絶景ポイントに精通しています。',
    '熟悉奥克兰及北岛所有小众黑沙滩与酒庄，自带索尼全画幅微单，免费帮拍旅拍大片，老人小孩出行节奏把控极佳。': 'オークランドと北島の穴場黒砂ビーチやワイナリーに精通。ソニーのフルサイズカメラで無料撮影可、ご家族やシニアのペースにも柔軟に対応します。',
    '带你避开清水寺人潮，深入岚山秘境与本地人排队的老牌怀石料理店，可协助电话预约米其林与和服体验。': '清水寺の混雑を避け、嵐山の穴場や地元で人気の老舗懐石料理店へご案内。ミシュラン予約や着物体験の手配もお任せください。',
    '皇后镇、瓦纳卡深度户外玩家，可代订跳伞、滑翔伞协议价，冬季可提供南山雪场一对一陪滑。': 'クイーンズタウン・ワナカのアウトドア専門。スカイダイビング等の優待予約や冬のスキーマンツーマン指導も可能です。',
    '精通冰岛极端天气雪地驾驶，实时追踪太阳风与云层图，带你去无光污染秘境守候欧若拉极光。': 'アイスランドの雪道運転に精通。太陽風と雲の動きをリアルタイム追跡し、光害のない絶景スポットでオーロラ観測へご案内します。',
    '提供机场接送与市区基础代步服务。': '空港送迎および市内の移動サポートを提供します。',
    // スキル・言語タグ
    '司机兼导游': 'ドライバー兼ガイド',
    '摄影达人': '写真撮影',
    '资深吃货': 'グルメ通',
    '历史文化通': '歴史・文化ガイド',
    '极光猎人': 'オーロラハンター',
    '亲子友好': 'ファミリー向け',
    '户外探险': 'アウトドア',
    '中文': '中国語',
    '英语': '英語',
    '日语': '日本語',
    '法语': 'フランス語',
    // 公式Wiki：国・地域・都市
    '新西兰 · 北岛': 'ニュージーランド · 北島',
    '新西兰 · 南岛': 'ニュージーランド · 南島',
    '日本 · 关西': '日本 · 関西',
    '冰岛 · 首都圈': 'アイスランド · 首都圏',
    '法国 · 法兰西岛': 'フランス · イル＝ド＝フランス',
    '奥克兰': 'オークランド',
    '皇后镇': 'クイーンズタウン',
    '雷克雅未克': 'レイキャビク',
    '巴黎': 'パリ',
    '新西兰': 'ニュージーランド',
    '冰岛': 'アイスランド',
    '法国': 'フランス',
    // 公式Wiki：ベストシーズン説明
    '12月 - 次年2月为南半球盛夏，阳光充沛、海水温暖，最适合出海观鲸、怀赫科岛品酒与黑沙滩日落徒步。': '12月〜翌年2月は南半球の真夏。日照時間が長く海も暖かいため、ホエールウォッチングやワイヘキ島のワイナリー巡り、黒砂ビーチの夕日ハイキングに最適です。',
    '3月下旬-4月中旬为樱花季，11月中旬-12月初为红叶季，古刹与自然色彩交融，是京都颜值巅峰。': '3月下旬〜4月中旬は桜、11月中旬〜12月初旬は紅葉が見頃。歴史ある寺社と四季の彩りが織りなす最も美しい季節です。',
    '四季皆宜：6-8月为世界级南半球反季滑雪胜地；11-4月适合高空跳伞、喷射快艇与高山徒步。': '通年楽しめます：6〜8月は南半球屈指のスキーシーズン、11〜4月はスカイダイビング、ジェットボート、アルパインハイキングに最適です。',
    '9月至次年3月黑夜漫长，是观测北极光与探秘蓝冰洞的最佳窗口；6-8月则为午夜阳光与自驾环岛季。': '9月〜翌年3月は夜が長くオーロラ観測や氷の洞窟探検のベストシーズン。6〜8月は白夜とリングロードドライブを楽しめます。',
    // 公式Wiki：祭り・イベント
    '奥克兰元宵灯节 (Lantern Festival)': 'オークランド・ランタンフェスティバル',
    '南半球规模最大的文化庆典与烟花秀': '南半球最大級のランタン文化祭典と打ち上げ花火',
    '海港帆船节 (Anniversary Regatta)': 'オークランド・アニバーサリー・レガッタ',
    '“千帆之都”数百艘帆船同框竞渡': '「帆の街」の港を数百隻のヨットが彩る壮観なレース',
    '京都祇园祭 (Gion Matsuri)': '京都 祇園祭',
    '日本三大祭典之一，华丽山鉾花车巡行': '日本三大祭りの一つ。豪華絢爛な山鉾巡行は必見',
    '岚山花灯路': '嵐山花灯路',
    '竹林小径与渡月桥梦幻夜间点灯': '竹林の小径と渡月橋が幻想的にライトアップ',
    '皇后镇冬季嘉年华': 'クイーンズタウン・ウィンターフェスティバル',
    '雪山派对、烟花秀与冰上趣味赛': '雪山パーティー、湖畔の花火、ユニークな冬の競技イベント',
    '箭镇金秋节 (Arrowtown Autumn)': 'アロータウン紅葉祭り',
    '南半球最绚烂的五彩秋叶盛典': '歴史ある街並みが黄金色に染まる南半球屈指の紅葉祭',
    '冰岛电波音乐节 (Iceland Airwaves)': 'アイスランド・エアウェーブズ音楽祭',
    '全球独立音乐人在极光之城狂欢': '世界中のインディーズアーティストがレイキャビクに集結',
    '雷克雅未克冬季灯光节': 'レイキャビク・ウィンターライツ・フェスティバル',
    '全城艺术灯光装置与免费博物馆之夜': '街全体のライトアート展示とミュージアムナイト無料開放',
    // 公式Wiki：交通・旅行のヒント
    '市区公交可使用 AT HOP 卡；前往周边黑沙滩、霍比特村建议预约有车地陪，新西兰右舵靠左行驶需格外留意。': '市内交通は AT HOP カードが便利。郊外の黒砂ビーチやホビット村へは車付きガイドの予約がおすすめです（NZは左側通行）。',
    '怀石料理与人气烧肉店需提前2-4周日语电话预约；京都市内巴士旺季易堵车，建议地铁+步行结合。': '人気の懐石料理や焼肉店は2〜4週間前の電話予約が必要。繁忙期の市バスは渋滞しやすいため、地下鉄と徒歩の組み合わせが快適です。',
    '跳伞与滑翔伞受高空风速影响大，务必安排在抵达皇后镇的前两天，留出天气改期余地。': 'スカイダイビング等は天候に左右されやすいため、予備日を確保できるよう滞在初日〜2日目の予約がおすすめです。',
    '冬季冰岛路面暗冰多、横风强，强烈建议雇佣熟悉本地路况的四驱车地陪担任司机兼向导。': '冬のアイスランドは路面凍結や強風が多いため、現地道路に詳しい4WD車付きガイドの利用を強く推奨します。',
    // 公式Wiki：日程
    '每年 7月1日-31日': '毎年 7月1日〜31日',
    '每年 1月底': '毎年 1月下旬',
    '每年 2月初': '毎年 2月初旬',
    '每年 4月下旬': '毎年 4月下旬',
    '每年 6月下旬': '毎年 6月下旬',
    '每年 2月': '毎年 2月',
    '每年 11月': '毎年 11月',
    '每年 12月': '毎年 12月',
    // 旅程募集・コミュニティ内蔵データ
    '7月2日奥克兰周边3日游，带父母出行需有车+慢节奏': '7月2日 オークランド周辺3日間 親孝行ゆっくり旅（車必須）',
    '一家四口（含两位60岁老人），不希望行程太赶，想去穆里怀黑沙滩、德文波特小镇和霍比特村，希望地陪耐心细心。': '60代の両親を含む家族4人です。ムリワイ海岸、デボンポート、ホビット村をゆったり回れる親切なガイドを探しています。',
    '需7座舒适SUV · 司机兼导游 · 熟悉中餐': '7人乗りSUV必須 · ドライバー兼ガイド · グルメ案内',
    '2026-07-02 至 2026-07-04 (3天)': '2026-07-02 〜 07-04 (3日間)',
    '王女士 (北京)': '王様 (北京)',
    '王女士您好！我有7座汉兰达SUV，上下车非常方便老人，霍比特村门票我也可以提前帮您代订省去排队。': '王様、こんにちは！7人乗りハイランダーSUVを所有しており乗り降りも快適です。ホビット村の事前チケット手配も可能です。',
    '京都红叶季双人情侣跟拍 + 小众寺庙一日游': '京都紅葉シーズン カップル撮影＋穴場寺社1日ツアー',
    '想避开游客拍一组和服写真，顺便找一家当地人常去的和牛烤肉店，需要地陪提前帮忙电话预约。': '人混みを避けて着物写真を撮り、地元で人気の和牛焼肉店にも行きたいです（事前予約サポート希望）。',
    '摄影技术好 · 懂日语预约餐厅': '写真撮影が得意 · レストラン予約対応',
    '2026-11-20 (1天)': '2026-11-20 (1日間)',
    '阿泽 (上海)': 'アゼ様 (上海)',
    '冰岛南岸黑沙滩+蓝冰洞2日追极光小团': 'アイスランド南海岸・黒砂ビーチ＋青い氷の洞窟＆オーロラ2日間',
    '两位男生同行，摄影爱好者，希望晚上能追极光，白天沿途打卡斯科加瀑布与维克镇黑沙滩。': '写真好きの男性2人旅。夜はオーロラ追跡、日中はスコゥガフォスの滝とヴィーク黒砂ビーチを巡りたいです。',
    '四驱越野车 · 熟悉雪地驾驶': '4WD車 · 雪道運転に精通',
    '2026-12-15 至 2026-12-16 (2天)': '2026-12-15 〜 12-16 (2日間)',
    'Kevin (深圳)': 'Kevin (深セン)',
    '奥克兰本地人私藏！比天空塔更适合看日落的3个免费秘境': 'オークランド地元民厳選！スカイタワーより美しい無料夕日スポット3選',
    '很多游客来奥克兰只知道去伊甸山和天空塔，其实北岸的 Takapuna 海岸线和西区的 Piha 狮子岩日落才真正让人震撼。建议下午4点出发，顺路还能在当地鱼薯店买一份现炸 Snapper...': '定番のマウント・イーデン以外にも、タカプナ海岸やピハ・ライオンロックの夕日は圧巻です。16時頃に出発し、地元店のフィッシュ＆チップスを楽しむのがおすすめです。',
    '京都清水寺早上6点半是什么体验？附最新交通与餐厅预约贴士': '朝6時半の京都・清水寺は別世界！最新の交通＆レストラン予約のコツ',
    '想要拍出空无一人的二年坂、三年坂，一定要赶在早7点前抵达！另外提醒大家，京都现在很多网红餐厅不支持现场排队，必须提前两周用日语电话预约。': '誰もいない二年坂・三年坂を撮るなら朝7時前が必須！人気飲食店の多くは事前予約制なので2週間前の手配がおすすめです。',
    '太实用了！下个月去奥克兰就准备找你带路~': 'とても参考になります！来月オークランドへ行く際にぜひお願いしたいです〜',
    '私藏路线': '穴場ルート',
    '日落': '夕日',
    '避坑': '注意点',
    '避坑指南': '旅行の注意点',
    '结伴同行': '旅仲間募集',
    '2小时前': '2時間前',
    '5小时前': '5時間前',
    '刚刚': 'たった今',
    '# 新西兰南岛自驾': '# NZ南島ドライブ',
    '# 京都红叶季避坑': '# 京都紅葉のコツ',
    '# 冰岛极光摄影机位': '# アイスランドオーロラ撮影',
    '# 兼职地陪接单日常': '# 現地ガイドの日常',
    '# 亲子出境游攻略': '# ファミリー海外旅行'
  }
};

function normalizeQuotes(str) {
  return String(str).trim().replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
}

const NORMALIZED_LOOKUP = Object.fromEntries(
  Object.entries(DYNAMIC_DICT).map(([lng, dict]) => [
    lng,
    Object.fromEntries(Object.entries(dict).map(([k, v]) => [normalizeQuotes(k), v]))
  ])
);

export const LanguageContext = createContext({
  locale: 'zh',
  setLocale: () => {},
  t: (key) => key,
  td: (text) => text,
  i18n: null
});

export function LanguageProvider({ children }) {
  const { t: i18nT, i18n } = useReactI18nextTranslation();
  const locale = normalizeLocale(i18n.resolvedLanguage || i18n.language);

  const setLocale = useCallback(
    (nextLocale) => {
      const normalized = normalizeLocale(nextLocale);
      i18n.changeLanguage(normalized);
    },
    [i18n]
  );

  const t = useCallback(
    (key, params) => {
      return i18nT(key, params || {});
    },
    [i18nT]
  );

  // 动态短语/段落/标签翻译（先精确匹配含引号归一化，再按词组长度降序替换）
  const td = useCallback(
    (raw) => {
      if (!raw || locale === 'zh') return raw;
      const dict = DYNAMIC_DICT[locale];
      if (!dict) return raw;
      const str = String(raw);
      if (dict[str]) return dict[str];
      const norm = normalizeQuotes(str);
      if (NORMALIZED_LOOKUP[locale] && NORMALIZED_LOOKUP[locale][norm]) {
        return NORMALIZED_LOOKUP[locale][norm];
      }
      let out = str;
      const sortedEntries = Object.entries(dict).sort((a, b) => b[0].length - a[0].length);
      for (const [zhTerm, targetTerm] of sortedEntries) {
        if (zhTerm === targetTerm) continue;
        if (out.includes(zhTerm)) {
          out = out.split(zhTerm).join(targetTerm);
        }
      }
      return out;
    },
    [locale]
  );

  const value = useMemo(
    () => ({
      locale,
      setLocale,
      t,
      td,
      i18n
    }),
    [locale, setLocale, t, td, i18n]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useTranslation() {
  return useContext(LanguageContext);
}

export default LanguageContext;
