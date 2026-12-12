/**
 * ============================================================================
 * 带玩 (TripPal) - i18next + react-i18next 无缝升级脚本 (patch-i18next.js)
 * ----------------------------------------------------------------------------
 * 核心升级内容（完全保留现有 Supabase 认证、数据库与实时聊天功能）：
 *   1. 在 package.json 中声明 i18next、react-i18next 与 i18next-browser-languagedetector
 *   2. 创建 src/i18n/index.js 初始化 i18next 实例：
 *      - 自动检测浏览器语言并持久化至 localStorage ('trippal_locale')
 *      - 配置 load: 'languageOnly'，自动将 zh-CN / en-US / ja-JP 归一化为 zh / en / ja
 *      - 配置插值符 { prefix: '{', suffix: '}' }，100% 兼容现有词典中的 {count} 等变量
 *      - 关闭 useSuspense 避免切换语言时界面闪烁，实现零延迟无缝切换
 *   3. 升级 src/i18n/LanguageContext.jsx 为 react-i18next 兼容桥接层：
 *      - 既支持直接从 'react-i18next' 导入 useTranslation()
 *      - 也让现有已接入的页面与弹窗自动走 i18next 引擎与 td() 动态标签翻译
 *   4. 更新 src/main.jsx 挂载 I18nextProvider，并修正语言选择器的区域码归一化
 *
 * 使用方法：
 *   1. 在项目根目录新建 patch-i18next.js，粘贴本代码并保存
 *   2. 终端运行：node patch-i18next.js
 *   3. 安装依赖并启动：npm install && npm run dev
 * ============================================================================
 */

import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const ROOT = process.cwd();
const BACKUP_DIR = path.join(ROOT, '.patch-backup', 'i18next');

/**
 * 自动备份原文件，便于随时回滚
 */
function backupFile(relPath) {
  const srcPath = path.join(ROOT, relPath);
  if (!fs.existsSync(srcPath)) return;
  const destPath = path.join(BACKUP_DIR, relPath);
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.copyFileSync(srcPath, destPath);
}

/**
 * 安全写入文件
 */
function writeFileSafe(relPath, content) {
  backupFile(relPath);
  const fullPath = path.join(ROOT, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, 'utf8');
  console.log(`  [更新] ${relPath}`);
}

/**
 * 递归查找 src 下的目标文件
 */
function findFileInSrc(fileName) {
  const srcDir = path.join(ROOT, 'src');
  if (!fs.existsSync(srcDir)) return null;
  const stack = [srcDir];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.name === fileName) {
        return path.relative(ROOT, full).replace(/\\/g, '/');
      }
    }
  }
  return null;
}

// ============================================================================
// 1. 更新 package.json 添加 i18next 相关依赖
// ============================================================================
function updatePackageJson() {
  const pkgPath = path.join(ROOT, 'package.json');
  if (!fs.existsSync(pkgPath)) {
    throw new Error('未在当前目录找到 package.json，请确认在项目根目录运行本脚本。');
  }

  const raw = fs.readFileSync(pkgPath, 'utf8');
  const pkg = JSON.parse(raw);
  pkg.dependencies = pkg.dependencies || {};

  const requiredDeps = {
    i18next: '^24.2.2',
    'react-i18next': '^15.4.0',
    'i18next-browser-languagedetector': '^8.0.2'
  };

  let changed = false;
  for (const [dep, version] of Object.entries(requiredDeps)) {
    if (!pkg.dependencies[dep]) {
      pkg.dependencies[dep] = version;
      changed = true;
    }
  }

  if (changed) {
    writeFileSafe('package.json', JSON.stringify(pkg, null, 2) + '\n');
  } else {
    console.log('  [跳过] package.json 已包含 i18next 相关依赖');
  }
}

// ============================================================================
// 2. 创建 src/i18n/index.js（标准 i18next 核心初始化入口）
// ============================================================================
function createI18nextInstance() {
  const i18nEntryCode = `import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { TRANSLATIONS } from './translations';

export const SUPPORTED_LOCALES = ['zh', 'en', 'ja'];
export const LOCALE_STORAGE_KEY = 'trippal_locale';

/**
 * 将浏览器或检测到的区域语言码归一化为受支持的短语言码（如 en-US -> en, zh-CN -> zh）
 */
export function normalizeLocale(lng) {
  if (!lng || typeof lng !== 'string') return 'zh';
  const short = lng.toLowerCase().split('-')[0];
  return SUPPORTED_LOCALES.includes(short) ? short : 'zh';
}

const resources = {
  zh: { translation: TRANSLATIONS.zh || {} },
  en: { translation: TRANSLATIONS.en || {} },
  ja: { translation: TRANSLATIONS.ja || {} }
};

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'zh',
    supportedLngs: SUPPORTED_LOCALES,
    load: 'languageOnly',
    nonExplicitSupportedLngs: true,
    detection: {
      order: ['localStorage', 'navigator', 'htmlTag'],
      lookupLocalStorage: LOCALE_STORAGE_KEY,
      caches: ['localStorage']
    },
    interpolation: {
      escapeValue: false,
      // 兼容词典中已有的 {count}、{last4}、{city} 等单大括号占位符
      prefix: '{',
      suffix: '}'
    },
    react: {
      // 关闭 Suspense，确保切换语言时页面零白屏、零闪烁
      useSuspense: false
    }
  });

/**
 * 同步更新浏览器标签页标题与 <html lang="..."> 属性
 */
function syncDocumentMeta(lng) {
  if (typeof document === 'undefined') return;
  const active = normalizeLocale(lng);
  document.documentElement.lang = active === 'zh' ? 'zh-CN' : active;
  const nextTitle = i18n.t('pageTitle', { lng: active });
  if (nextTitle && nextTitle !== 'pageTitle') {
    document.title = nextTitle;
  }
}

syncDocumentMeta(i18n.resolvedLanguage || i18n.language);
i18n.on('languageChanged', syncDocumentMeta);

export default i18n;
`;

  writeFileSafe('src/i18n/index.js', i18nEntryCode);
}

// ============================================================================
// 3. 升级 src/i18n/LanguageContext.jsx：底层完全驱动自 react-i18next
// ============================================================================
function upgradeLanguageContext() {
  const ctxCode = `import React, { createContext, useContext, useCallback, useMemo } from 'react';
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
`;

  writeFileSafe('src/i18n/LanguageContext.jsx', ctxCode);
}

// ============================================================================
// 4. 更新 src/main.jsx 挂载 I18nextProvider
// ============================================================================
function updateMainJsx() {
  const mainCode = `import React from 'react';
import ReactDOM from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import i18n from './i18n';
import { LanguageProvider } from './i18n/LanguageContext';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <I18nextProvider i18n={i18n}>
      <LanguageProvider>
        <App />
      </LanguageProvider>
    </I18nextProvider>
  </React.StrictMode>
);
`;

  writeFileSafe('src/main.jsx', mainCode);
}

// ============================================================================
// 5. 确保 UtilityBar.jsx 中的语言下拉框兼容区域码归一化 (如 en-US -> en)
// ============================================================================
function patchUtilityBarSelect() {
  const utilRel = findFileInSrc('UtilityBar.jsx');
  if (!utilRel) return;

  let code = fs.readFileSync(path.join(ROOT, utilRel), 'utf8');
  const orig = code;

  // 若 value={locale} 存在，确保传入归一化后的短语言码
  code = code.replace(
    /value=\{locale\}/g,
    "value={(locale || 'zh').split('-')[0]}"
  );

  // 将切换语言时的提示 Toast 也接入多语言
  code = code.replace(
    /`UI 语言接口已切换至:\s*\$\{([^}]+)\}`/g,
    "t('langSwitched', { lang: $1 })"
  );

  if (code !== orig) {
    writeFileSafe(utilRel, code);
  }
}

// ============================================================================
// 6. 按语言独立合并完整三语词典 (彻底修复此前 en / ja 漏写导致回退中文的 Bug)
// ============================================================================
async function enrichTranslationsDict() {
  const transPath = path.join(ROOT, 'src/i18n/translations.js');
  if (!fs.existsSync(transPath)) return;

  // 动态加载现有词典对象，确保按 zh / en / ja 各自独立合并，互不干扰
  const mod = await import(pathToFileURL(transPath).href + '?v=' + Date.now());
  const current = mod.TRANSLATIONS || {};

  const FULL_FIX_KEYS = {
    zh: {
      notLoggedIn: '未登录',
      profileNotLoggedInShort: '未登录',
      langSwitched: '界面语言已切换为 {lang}',
      // 登录注册弹窗词条
      authSupabaseLive: '让我们探索世界',
      authDemoMode: '世界另一头是什么呢？',
      authRoleTravelerDesc: '约地陪 · 发悬赏 · 评价',
      authRoleGuideDesc: '专属地陪编号 · 接单提现',
      authEmailAddrLabel: '邮箱地址',
      authLoginPwdLabel: '登录密码',
      authSetPwdLabel: '设置密码',
      authGuideCodeShortLabel: '地陪专属编号',
      authSubmitRegisterBtn: '立即注册',
      authLoggingIn: '登录中...',
      authRegistering: '注册中...',
      authDemoTravelerBtn: '一键填入演示游客',
      authDemoGuideBtn: '一键填入演示地陪',
      // 搜索栏与下拉筛选词条
      guidesSearchPlaceholder: '搜索地陪关键词：如“奥克兰”、“汉兰达”、“摄影”、“滑雪”、“极光”...',
      bountiesSearchPlaceholder: '搜索目的地、悬赏标题或需求关键词...',
      forumSearchPlaceholder: '搜索攻略标题、城市或作者...',
      filterAllCities: '全部城市',
      filterAllLangs: '全部语言',
      filterAllTags: '全部技能',
      filterUnlimitedBudget: '不限预算',
      filterUnder140: '$140 / 天以内',
      filterUnder180: '$180 / 天以内',
      filterUnder220: '$220 / 天以内',
      filterResetBtn: '重置条件',
      optAllCities: '全部城市',
      optCityAuckland: '新西兰 · 奥克兰',
      optCityQueenstown: '新西兰 · 皇后镇',
      optCityKyoto: '日本 · 京都',
      optCityReykjavik: '冰岛 · 雷克雅未克',
      optCityParis: '法国 · 巴黎',
      optAllLangs: '全部语言',
      optLangZh: '普通话 / 粤语',
      optLangEn: '英语 (English)',
      optLangJa: '日语 (日本語)',
      optLangFr: '法语 (Français)',
      optAllTags: '全部技能',
      optTagDriver: '🚗 司机兼导游 (有车)',
      optTagPhoto: '📸 摄影达人',
      optTagFoodie: '🍜 资深吃货',
      optTagHistory: '🏛️ 历史文化通',
      optTagAurora: '🌌 极光猎人',
      optTagFamily: '👨‍👩‍👧‍👦 亲子友好',
      optBudgetUnlimited: '不限预算',
      optBudget140: '$140 / 天以内',
      optBudget180: '$180 / 天以内',
      optBudget220: '$220 / 天以内',
      btnResetFilters: '重置条件',
      // 列表标题与卡片词条
      guidesOnlineTitle: '在线认证地陪',
      onlineGuidesTitle: '在线认证地陪',
      guidesAvailableBadge: '{count} 位可选',
      guidesAvailableCount: '{count} 位可选',
      guidesQualityGuard: '服务质量保障：评分低于 4.0 分的地陪将自动降权并暂停接单',
      qualityGuaranteeBanner: '服务质量保障：评分低于 4.0 分的地陪将自动降权并暂停接单',
      guidesReviewsUnit: '条评价',
      reviewsUnit: '条评价',
      guidesLangPrefix: '语言：',
      languagesPrefix: '语言：',
      guidesBookEscrowBtn: '预约托管',
      guidesPreChatBtn: '行前沟通',
      guidesPausedBtn: '暂停接单',
      guidesTransitText: '公共交通/徒步向导',
      // 其他视图补充
      bountyBidAsGuideBtn: '我是地陪 · 抢单报价',
      bountyTotalBudgetText: '悬赏总预算',
      bountyC2bTag: 'C2B 反向定制需求大厅',
      bountyDatesLabel: '出行日期：',
      bountyReqLabel: '角色要求：',
      bountyAuthorLabel: '发布旅客：',
      receivedBidsTitle: '已收到的地陪抢单方案 ({count})',
      quotePricePrefix: '报价 ',
      bidsCountSummary: '已有 {count} 位当地地陪投标',
      forumSubtitle: '分享真实自由行见闻，认证地陪可直接在帖子挂载预约名片',
      forumRoleGuide: '认证地陪',
      forumRoleTraveler: '旅行达人',
      forumLikesUnit: '赞',
      forumCommentsUnit: '评论',
      forumHotTopics: '热门目的地话题',
      forumContentCardTitle: '内容即服务名片',
      forumContentCardDesc: '成为平台认证地陪后，您发布的每篇本地攻略都会自动挂载“预约带玩”入口，将阅读流量转化为真实订单。',
      forumApplyGuideBtn: '立即入驻兼职地陪',
      forumCommentPlaceholder: '写下你的评论或向地陪提问...',
      forumSendBtn: '发送',
      forumReadDetail: '点击阅读详情',
      forumPostBtn: '发布动态 / 攻略',
      // 官方百科 (Wiki) 完整词条
      wikiViewCityBtn: '查看当地地陪',
      btnViewCityGuides: '查看 {city} 地陪',
      wikiLocalGuidesPrefix: '当地认证地陪：',
      wikiOnlineCount: '{count} 位在线',
      bestSeasonTitle: '最佳旅行季节',
      festivalsTitle: '当地特色节日与盛典日历',
      tipsTitle: '交通与行前贴士',
      sidebarCardTitle: '闲暇时间赚取收益',
      sidebarCardDesc: '上传本地生活技能，开启兼职地陪接单。',
      modalConfirmBookingBtn: '确认支付并托管资金',
      modalCloseBtn: '关闭',
      profileCardBoundShort: '已绑卡',
      profileJoinedPrefix: '加入于 ',
      profileStatusEscrow: '资金平台托管中',
      profileOrderDatePrefix: '出发日期：',
      profileOrderTravelerPrefix: '预约旅客：',
      profileOrderGuidePrefix: '服务地陪：'
    },
    en: {
      notLoggedIn: 'Guest',
      profileNotLoggedInShort: 'Guest',
      langSwitched: 'Language switched to {lang}',
      // Auth Modal
      authSupabaseLive: "Let's Explore the World",
      authDemoMode: "What's on the Other Side of the World?",
      authRoleTravelerDesc: 'Book Guides · Post Bounties · Review',
      authRoleGuideDesc: 'Unique Guide ID · Accept Orders & Payout',
      authEmailAddrLabel: 'Email Address',
      authLoginPwdLabel: 'Password',
      authSetPwdLabel: 'Create Password',
      authGuideCodeShortLabel: 'Unique Guide Code',
      authSubmitRegisterBtn: 'Sign Up Now',
      authLoggingIn: 'Signing in...',
      authRegistering: 'Creating account...',
      authDemoTravelerBtn: 'Fill Demo Traveler',
      authDemoGuideBtn: 'Fill Demo Guide',
      // Search & Filters
      guidesSearchPlaceholder: 'Search keywords: e.g. "Auckland", "Highlander", "Photography", "Skiing", "Aurora"...',
      bountiesSearchPlaceholder: 'Search destination, bounty title, or trip keywords...',
      forumSearchPlaceholder: 'Search travel stories, cities, or authors...',
      filterAllCities: 'All Cities',
      filterAllLangs: 'All Languages',
      filterAllTags: 'All Specialties',
      filterUnlimitedBudget: 'Any Budget',
      filterUnder140: 'Under $140 / day',
      filterUnder180: 'Under $180 / day',
      filterUnder220: 'Under $220 / day',
      filterResetBtn: 'Reset Filters',
      optAllCities: 'All Cities',
      optCityAuckland: 'New Zealand · Auckland',
      optCityQueenstown: 'New Zealand · Queenstown',
      optCityKyoto: 'Japan · Kyoto',
      optCityReykjavik: 'Iceland · Reykjavik',
      optCityParis: 'France · Paris',
      optAllLangs: 'All Languages',
      optLangZh: 'Mandarin / Cantonese',
      optLangEn: 'English',
      optLangJa: 'Japanese',
      optLangFr: 'French',
      optAllTags: 'All Specialties',
      optTagDriver: '🚗 Driver & Guide (With Car)',
      optTagPhoto: '📸 Photography',
      optTagFoodie: '🍜 Local Foodie',
      optTagHistory: '🏛️ History & Culture',
      optTagAurora: '🌌 Aurora Hunter',
      optTagFamily: '👨‍👩‍👧‍👦 Family Friendly',
      optBudgetUnlimited: 'Any Budget',
      optBudget140: 'Under $140 / day',
      optBudget180: 'Under $180 / day',
      optBudget220: 'Under $220 / day',
      btnResetFilters: 'Reset Filters',
      // List & Guide Cards
      guidesOnlineTitle: 'Verified Local Guides',
      onlineGuidesTitle: 'Verified Local Guides',
      guidesAvailableBadge: '{count} available',
      guidesAvailableCount: '{count} available',
      guidesQualityGuard: 'Quality Guard: Guides rated below 4.0 are automatically paused from bookings',
      qualityGuaranteeBanner: 'Quality Guard: Guides rated below 4.0 are automatically paused from bookings',
      guidesReviewsUnit: 'reviews',
      reviewsUnit: 'reviews',
      guidesLangPrefix: 'Languages: ',
      languagesPrefix: 'Languages: ',
      guidesBookEscrowBtn: 'Book Escrow',
      guidesPreChatBtn: 'Chat First',
      guidesPausedBtn: 'Paused',
      guidesTransitText: 'Transit / Walking Guide',
      // Other Views
      bountyBidAsGuideBtn: 'Bid as Guide',
      bountyTotalBudgetText: 'Total Budget',
      bountyC2bTag: 'C2B Custom Trip Requests',
      bountyDatesLabel: 'Travel Dates: ',
      bountyReqLabel: 'Requirements: ',
      bountyAuthorLabel: 'Posted by: ',
      receivedBidsTitle: 'Received Guide Proposals ({count})',
      quotePricePrefix: 'Quote ',
      bidsCountSummary: '{count} local guide bids',
      forumSubtitle: 'Share real travel tips — verified guides automatically attach booking cards to posts',
      forumRoleGuide: 'Verified Guide',
      forumRoleTraveler: 'Traveler',
      forumLikesUnit: 'likes',
      forumCommentsUnit: 'comments',
      forumHotTopics: 'Trending Destination Topics',
      forumContentCardTitle: 'Content as Your Storefront',
      forumContentCardDesc: 'Once verified as a TripPal Guide, every local guide post you share automatically links a booking button.',
      forumApplyGuideBtn: 'Apply as a Guide',
      forumCommentPlaceholder: 'Write a comment or ask a question...',
      forumSendBtn: 'Send',
      forumReadDetail: 'Read Details',
      forumPostBtn: 'Post Story / Guide',
      // Official Wiki
      wikiViewCityBtn: 'View Local Guides',
      btnViewCityGuides: 'View {city} Guides',
      wikiLocalGuidesPrefix: 'Verified Local Guides: ',
      wikiOnlineCount: '{count} online',
      bestSeasonTitle: 'Best Time to Visit',
      festivalsTitle: 'Local Festivals & Events',
      tipsTitle: 'Transport & Travel Tips',
      sidebarCardTitle: 'Earn in Your Free Time',
      sidebarCardDesc: 'Share local knowledge and start hosting travelers as a verified guide.',
      modalConfirmBookingBtn: 'Confirm & Pay into Escrow',
      modalCloseBtn: 'Close',
      profileCardBoundShort: 'Card Linked',
      profileJoinedPrefix: 'Joined ',
      profileStatusEscrow: 'Escrow Held',
      profileOrderDatePrefix: 'Start Date: ',
      profileOrderTravelerPrefix: 'Traveler: ',
      profileOrderGuidePrefix: 'Guide: '
    },
    ja: {
      notLoggedIn: '未ログイン',
      profileNotLoggedInShort: '未ログイン',
      langSwitched: '表示言語を {lang} に切り替えました',
      // Auth Modal
      authSupabaseLive: 'さあ、世界を探索しよう',
      authDemoMode: '世界の向こう側には何があるんだろう？',
      authRoleTravelerDesc: 'ガイド予約 · 旅程募集 · 評価',
      authRoleGuideDesc: '専用ガイド番号 · 受注・出金',
      authEmailAddrLabel: 'メールアドレス',
      authLoginPwdLabel: 'パスワード',
      authSetPwdLabel: 'パスワード設定',
      authGuideCodeShortLabel: '専用ガイド番号',
      authSubmitRegisterBtn: '今すぐ登録',
      authLoggingIn: 'ログイン中...',
      authRegistering: '登録中...',
      authDemoTravelerBtn: 'デモ旅行者を入力',
      authDemoGuideBtn: 'デモガイドを入力',
      // Search & Filters
      guidesSearchPlaceholder: 'キーワード検索：例「オークランド」「ハイランダー」「写真」「スキー」「オーロラ」...',
      bountiesSearchPlaceholder: '目的地、タイトル、希望条件で検索...',
      forumSearchPlaceholder: '攻略タイトル、都市、投稿者で検索...',
      filterAllCities: 'すべての都市',
      filterAllLangs: 'すべての言語',
      filterAllTags: 'すべてのスキル',
      filterUnlimitedBudget: '予算上限なし',
      filterUnder140: '$140 / 日以内',
      filterUnder180: '$180 / 日以内',
      filterUnder220: '$220 / 日以内',
      filterResetBtn: '条件リセット',
      optAllCities: 'すべての都市',
      optCityAuckland: 'ニュージーランド · オークランド',
      optCityQueenstown: 'ニュージーランド · クイーンズタウン',
      optCityKyoto: '日本 · 京都',
      optCityReykjavik: 'アイスランド · レイキャビク',
      optCityParis: 'フランス · パリ',
      optAllLangs: 'すべての言語',
      optLangZh: '中国語（普通話・広東語）',
      optLangEn: '英語 (English)',
      optLangJa: '日本語',
      optLangFr: 'フランス語',
      optAllTags: 'すべてのスキル',
      optTagDriver: '🚗 ドライバー兼ガイド (車あり)',
      optTagPhoto: '📸 写真撮影',
      optTagFoodie: '🍜 グルメ通',
      optTagHistory: '🏛️ 歴史・文化ガイド',
      optTagAurora: '🌌 オーロラハンター',
      optTagFamily: '👨‍👩‍👧‍👦 ファミリー向け',
      optBudgetUnlimited: '予算上限なし',
      optBudget140: '$140 / 日以内',
      optBudget180: '$180 / 日以内',
      optBudget220: '$220 / 日以内',
      btnResetFilters: '条件リセット',
      // List & Guide Cards
      guidesOnlineTitle: 'オンライン認定ガイド',
      onlineGuidesTitle: 'オンライン認定ガイド',
      guidesAvailableBadge: '{count} 名対応可',
      guidesAvailableCount: '{count} 名対応可',
      guidesQualityGuard: '品質保証：評価 4.0 未満のガイドは自動的に予約受付が一時停止されます',
      qualityGuaranteeBanner: '品質保証：評価 4.0 未満のガイドは自動的に予約受付が一時停止されます',
      guidesReviewsUnit: '件の評価',
      reviewsUnit: '件の評価',
      guidesLangPrefix: '対応言語：',
      languagesPrefix: '対応言語：',
      guidesBookEscrowBtn: 'エスクロー予約',
      guidesPreChatBtn: '事前チャット',
      guidesPausedBtn: '受付停止中',
      guidesTransitText: '公共交通・徒歩ガイド',
      // Other Views
      bountyBidAsGuideBtn: 'ガイド提案・見積',
      bountyTotalBudgetText: '合計予算',
      bountyC2bTag: 'C2B オーダーメイド旅程募集',
      bountyDatesLabel: '日程：',
      bountyReqLabel: '希望条件：',
      bountyAuthorLabel: '投稿者：',
      receivedBidsTitle: '届いたガイド提案 ({count})',
      quotePricePrefix: '見積 ',
      bidsCountSummary: '{count} 名の現地ガイドが提案中',
      forumSubtitle: 'リアルな旅の体験をシェア。認定ガイドの投稿には予約カードが自動表示されます',
      forumRoleGuide: '認定ガイド',
      forumRoleTraveler: '旅行者',
      forumLikesUnit: 'いいね',
      forumCommentsUnit: 'コメント',
      forumHotTopics: '人気の旅行トピック',
      forumContentCardTitle: '記事がそのまま予約窓口に',
      forumContentCardDesc: '認定ガイドに登録すると、投稿した攻略記事に予約ボタンが自動表示され、そのまま受注につながります。',
      forumApplyGuideBtn: '認定ガイドに申し込む',
      forumCommentPlaceholder: 'コメントや質問を入力...',
      forumSendBtn: '送信',
      forumReadDetail: '詳細を読む',
      forumPostBtn: '体験記・攻略を投稿',
      // Official Wiki
      wikiViewCityBtn: '現地ガイドを見る',
      btnViewCityGuides: '{city} のガイドを見る',
      wikiLocalGuidesPrefix: '現地認定ガイド：',
      wikiOnlineCount: '{count} 名オンライン',
      bestSeasonTitle: 'ベストシーズン',
      festivalsTitle: '現地の祭り・イベントカレンダー',
      tipsTitle: '交通・旅行のヒント',
      sidebarCardTitle: '空き時間で収入アップ',
      sidebarCardDesc: '現地の知識を活かして、兼業ガイドとして活動しましょう。',
      modalConfirmBookingBtn: '支払いを確定してエスクロー預託',
      modalCloseBtn: '閉じる',
      profileCardBoundShort: 'カード登録済',
      profileJoinedPrefix: '登録日：',
      profileStatusEscrow: 'エスクロー決済中',
      profileOrderDatePrefix: '開始日：',
      profileOrderTravelerPrefix: '旅行者：',
      profileOrderGuidePrefix: '担当ガイド：'
    }
  };

  const merged = {
    zh: { ...(current.zh || {}), ...FULL_FIX_KEYS.zh },
    en: { ...(current.en || {}), ...FULL_FIX_KEYS.en },
    ja: { ...(current.ja || {}), ...FULL_FIX_KEYS.ja }
  };

  const nextContent =
    '// 自动生成：带玩 TripPal 全站多语言词典 (zh / en / ja)\n' +
    'export const TRANSLATIONS = ' +
    JSON.stringify(merged, null, 2) +
    ';\n';

  writeFileSafe('src/i18n/translations.js', nextContent);
}

/**
 * 扫描并确保文件内所有使用到 t() 或 td() 的 React 组件（包括 CommentInputForm 等独立子组件）
 * 都已正确调用 useTranslation()，避免出现 ReferenceError: t is not defined 导致白屏
 */
function ensureHookInAllComponents(code, importRelPath) {
  let next = code;

  // 1) 确保已导入 useTranslation
  if (!next.includes('useTranslation')) {
    const stmt = `import { useTranslation } from '${importRelPath}';\n`;
    const lastImp = [...next.matchAll(/^import\s.+?;?\s*$/gm)].pop();
    if (lastImp) {
      const pos = lastImp.index + lastImp[0].length;
      next = next.slice(0, pos) + '\n' + stmt + next.slice(pos);
    } else {
      next = stmt + next;
    }
  }

  // 2) 确保已有的 useTranslation() 解构包含 t 和 td（保留如 locale: activeLocale 等已有字段）
  next = next.replace(/const\s*\{([^}]*)\}\s*=\s*useTranslation\s*\(\s*\)/g, (m, inner) => {
    const parts = inner.split(',').map((s) => s.trim()).filter(Boolean);
    const hasT = parts.some((p) => p === 't' || p.startsWith('t:') || p.startsWith('t '));
    const hasTd = parts.some((p) => p === 'td' || p.startsWith('td:') || p.startsWith('td '));
    if (!hasT) parts.unshift('t');
    if (!hasTd) parts.push('td');
    return `const { ${parts.join(', ')} } = useTranslation()`;
  });

  // 3) 扫描文件中所有顶层 React 组件函数（含 export default / 普通 function / 箭头函数组件）
  const startRegex = /(?:^|\n)(?:export\s+default\s+|export\s+)?(?:function\s+[A-Z][A-Za-z0-9_]*\s*\(|const\s+[A-Z][A-Za-z0-9_]*\s*=\s*\()/g;
  const insertions = [];
  let match;

  while ((match = startRegex.exec(next)) !== null) {
    const parenIdx = match.index + match[0].length - 1;
    let pDepth = 0;
    let closeParenIdx = -1;
    for (let i = parenIdx; i < next.length; i++) {
      if (next[i] === '(') pDepth++;
      else if (next[i] === ')') {
        pDepth--;
        if (pDepth === 0) {
          closeParenIdx = i;
          break;
        }
      }
    }
    if (closeParenIdx === -1) continue;

    const afterParen = next.slice(closeParenIdx + 1);
    const bodyMatch = afterParen.match(/^\s*(?:=>\s*)?\{/);
    if (!bodyMatch) continue;

    const openBraceIdx = closeParenIdx + 1 + bodyMatch[0].length - 1;
    let bDepth = 0;
    let endIdx = openBraceIdx;
    for (let i = openBraceIdx; i < next.length; i++) {
      if (next[i] === '{') bDepth++;
      else if (next[i] === '}') {
        bDepth--;
        if (bDepth === 0) {
          endIdx = i;
          break;
        }
      }
    }

    const body = next.slice(openBraceIdx + 1, endIdx);
    const usesI18n = /\b(?:t|td)\s*\(/.test(body);
    const hasHook = /useTranslation\s*\(/.test(body);
    if (usesI18n && !hasHook) {
      insertions.push(openBraceIdx + 1);
    }
  }

  for (let i = insertions.length - 1; i >= 0; i--) {
    const pos = insertions[i];
    next = next.slice(0, pos) + '\n  const { t, td } = useTranslation();' + next.slice(pos);
  }

  return next;
}

// ============================================================================
// 7. 升级 GuidesView / GuideModals / BountiesView / ForumView：接入车型三元表达式与搜索选项翻译
// ============================================================================
function patchViewsSearchFiltersAndTags() {
  const guidesRel = findFileInSrc('GuidesView.jsx');
  if (guidesRel) {
    let code = fs.readFileSync(path.join(ROOT, guidesRel), 'utf8');
    const orig = code;

    // 1) 搜索框、下拉选项、列表标题及卡片内容全量接入 i18next / td()
    code = code
      .replace(/placeholder="搜索地陪关键词[^"]*"/g, "placeholder={t('guidesSearchPlaceholder')}")
      .replace(/\{t\('filterAll'\)\}城市/g, "{t('optAllCities')}")
      .replace(/\{t\('filterAll'\)\}语言/g, "{t('optAllLangs')}")
      .replace(/\{t\('filterAll'\)\}技能/g, "{t('optAllTags')}")
      .replace(/>\s*全部城市\s*</g, ">{t('optAllCities')}<")
      .replace(/>\s*全部语言\s*</g, ">{t('optAllLangs')}<")
      .replace(/>\s*全部技能\s*</g, ">{t('optAllTags')}<")
      .replace(/>\s*新西兰 · 奥克兰\s*</g, ">{t('optCityAuckland')}<")
      .replace(/>\s*新西兰 · 皇后镇\s*</g, ">{t('optCityQueenstown')}<")
      .replace(/>\s*日本 · 京都\s*</g, ">{t('optCityKyoto')}<")
      .replace(/>\s*冰岛 · 雷克雅未克\s*</g, ">{t('optCityReykjavik')}<")
      .replace(/>\s*法国 · 巴黎\s*</g, ">{t('optCityParis')}<")
      .replace(/>\s*普通话 \/ 粤语\s*</g, ">{t('optLangZh')}<")
      .replace(/>\s*英语 \(English\)\s*</g, ">{t('optLangEn')}<")
      .replace(/>\s*日语 \(日本語\)\s*</g, ">{t('optLangJa')}<")
      .replace(/>\s*法语 \(Français\)\s*</g, ">{t('optLangFr')}<")
      .replace(/>\s*🚗 司机兼导游 \(有车\)\s*</g, ">{t('optTagDriver')}<")
      .replace(/>\s*📸 摄影达人\s*</g, ">{t('optTagPhoto')}<")
      .replace(/>\s*🍜 资深吃货\s*</g, ">{t('optTagFoodie')}<")
      .replace(/>\s*🏛️ 历史文化通\s*</g, ">{t('optTagHistory')}<")
      .replace(/>\s*🌌 极光猎人\s*</g, ">{t('optTagAurora')}<")
      .replace(/>\s*👨‍👩‍👧‍👦 亲子友好\s*</g, ">{t('optTagFamily')}<")
      .replace(/>\s*不限预算\s*</g, ">{t('optBudgetUnlimited')}<")
      .replace(/>\s*\$140\s*(?:USD|\/ ?天)\s*以内\s*</g, ">{t('optBudget140')}<")
      .replace(/>\s*\$180\s*(?:USD|\/ ?天)\s*以内\s*</g, ">{t('optBudget180')}<")
      .replace(/>\s*\$220\s*(?:USD|\/ ?天)\s*以内\s*</g, ">{t('optBudget220')}<")
      .replace(/>\s*重置条件\s*</g, ">{t('btnResetFilters')}<")
      .replace(/>\s*在线认证地陪\s*</g, ">{t('guidesOnlineTitle')}<")
      .replace(/\{filteredGuides\.length\}\s*位可选/g, "{t('guidesAvailableBadge', { count: filteredGuides.length })}")
      .replace(/>\s*服务质量保障：评分低于 4\.0 分的地陪将自动降权并暂停接单\s*</g, ">{t('guidesQualityGuard')}<")
      .replace(/\{guide\.review_count\}\s*条评价/g, "{guide.review_count} {t('guidesReviewsUnit')}")
      .replace(/语言：/g, "{t('guidesLangPrefix')}")
      .replace(
        /\{guide\.has_car\s*\?\s*guide\.vehicle_model\s*:\s*['"]公共交通\/徒步向导['"]\}/g,
        "{guide.has_car ? td(guide.vehicle_model) : t('guidesTransitText')}"
      )
      .replace(/\{guide\.vehicle_model\}/g, '{td(guide.vehicle_model)}')
      .replace(/\{guide\.tagline\}/g, '{td(guide.tagline)}')
      .replace(/\{guide\.bio\}/g, '{td(guide.bio)}')
      .replace(/\{guide\.country\}\s*·\s*\{guide\.city\}/g, '{td(guide.country)} · {td(guide.city)}')
      .replace(/\{guide\.languages\.join\(' \/ '\)\}/g, "{guide.languages.map((l) => td(l)).join(' / ')}")
      .replace(/>\{tag\}</g, '>{td(tag)}<')
      .replace(/>\s*评分低于 4\.0 分，系统已限制接单以保障服务质量\s*</g, ">{t('suspendedBanner')}<");

    code = ensureHookInAllComponents(code, '../i18n/LanguageContext');

    if (code !== orig) {
      writeFileSafe(guidesRel, code);
    }
  }

  // 同步处理弹窗中的车型显示
  const guideModalsRel = findFileInSrc('GuideModals.jsx');
  if (guideModalsRel) {
    let code = fs.readFileSync(path.join(ROOT, guideModalsRel), 'utf8');
    const orig = code;
    code = code
      .replace(/\{guide\.vehicle_model\}/g, '{td(guide.vehicle_model)}')
      .replace(/\{guide\.country\}\s*·\s*\{guide\.city\}/g, '{td(guide.country)} · {td(guide.city)}');
    code = ensureHookInAllComponents(code, '../../i18n/LanguageContext');
    if (code !== orig) {
      writeFileSafe(guideModalsRel, code);
    }
  }

  // 同步替换游客悬赏与社区页面的搜索框和城市下拉选项
  const otherViews = [
    { file: 'BountiesView.jsx', searchKey: 'bountiesSearchPlaceholder' },
    { file: 'ForumView.jsx', searchKey: 'forumSearchPlaceholder' }
  ];

  for (const item of otherViews) {
    const rel = findFileInSrc(item.file);
    if (!rel) continue;
    let code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const orig = code;

    code = code
      .replace(/placeholder="搜索[^"]*"/g, `placeholder={t('${item.searchKey}')}`)
      .replace(/>\s*全部城市\s*</g, ">{t('optAllCities')}<")
      .replace(/>\s*奥克兰\s*</g, ">{td('奥克兰')}<")
      .replace(/>\s*皇后镇\s*</g, ">{td('皇后镇')}<")
      .replace(/>\s*京都\s*</g, ">{td('京都')}<")
      .replace(/>\s*雷克雅未克\s*</g, ">{td('雷克雅未克')}<")
      .replace(/>\s*巴黎\s*</g, ">{td('巴黎')}<");

    // 悬赏大厅数据字段与静态标签全量接入
    if (item.file === 'BountiesView.jsx') {
      code = code
        .replace(/const\s*\{\s*t\s*\}\s*=\s*useTranslation\s*\(\)/g, 'const { t, td } = useTranslation()')
        .replace(/>\s*C2B 反向定制需求大厅\s*</g, ">{t('bountyC2bTag')}<")
        .replace(/>\s*出行日期：\s*</g, ">{t('bountyDatesLabel')}<")
        .replace(/>\s*角色要求：\s*</g, ">{t('bountyReqLabel')}<")
        .replace(/发布旅客：/g, "{t('bountyAuthorLabel')}")
        .replace(/已收到的地陪抢单方案\s*\(\{bounty\.bids\.length\}\)/g, "{t('receivedBidsTitle', { count: bounty.bids.length })}")
        .replace(/>\s*报价\s*\$\{bid\.proposed_price\}\s*</g, ">{t('quotePricePrefix')}${bid.proposed_price}<")
        .replace(/已有\s*<strong[^>]*>\{bounty\.bids\.length\}<\/strong>\s*位当地地陪投标/g, "{t('bidsCountSummary', { count: bounty.bids.length })}")
        .replace(/\{bounty\.city\}/g, '{td(bounty.city)}')
        .replace(/\{bounty\.title\}/g, '{td(bounty.title)}')
        .replace(/\{bounty\.description\}/g, '{td(bounty.description)}')
        .replace(/\{bounty\.travel_dates\}/g, '{td(bounty.travel_dates)}')
        .replace(/\{bounty\.requirements\}/g, '{td(bounty.requirements)}')
        .replace(/\{bounty\.traveler_name\}/g, '{td(bounty.traveler_name)}')
        .replace(/\{bid\.pitch\}/g, '{td(bid.pitch)}');
    }

    // 互动社区数据字段与静态标签全量接入
    if (item.file === 'ForumView.jsx') {
      code = code
        .replace(/const\s*\{\s*t\s*\}\s*=\s*useTranslation\s*\(\)/g, 'const { t, td } = useTranslation()')
        .replace(/>\s*分享真实自由行见闻，认证地陪可直接在帖子挂载预约名片\s*</g, ">{t('forumSubtitle')}<")
        .replace(/'认证地陪'/g, "t('forumRoleGuide')")
        .replace(/'旅行达人'/g, "t('forumRoleTraveler')")
        .replace(/\{post\.likes_count\}\s*赞/g, "{post.likes_count} {t('forumLikesUnit')}")
        .replace(/\{post\.comments\.length\}\s*评论/g, "{post.comments.length} {t('forumCommentsUnit')}")
        .replace(/>\s*热门目的地话题\s*</g, ">{t('forumHotTopics')}<")
        .replace(/>\s*内容即服务名片\s*</g, ">{t('forumContentCardTitle')}<")
        .replace(/>\s*成为平台认证地陪后，您发布的每篇本地攻略都会自动挂载“预约带玩”入口，将阅读流量转化为真实订单。\s*</g, ">{t('forumContentCardDesc')}<")
        .replace(/>\s*立即入驻兼职地陪\s*</g, ">{t('forumApplyGuideBtn')}<")
        .replace(/placeholder="写下你的评论或向地陪提问\.\.\."/g, "placeholder={t('forumCommentPlaceholder')}")
        .replace(/>\s*发送\s*</g, ">{t('forumSendBtn')}<")
        .replace(/\{post\.title\}/g, '{td(post.title)}')
        .replace(/\{post\.content\}/g, '{td(post.content)}')
        .replace(/\{post\.city\}/g, '{td(post.city)}')
        .replace(/\{post\.category\}/g, '{td(post.category)}')
        .replace(/\{post\.created_at\}/g, '{td(post.created_at)}')
        .replace(/\{c\.content\}/g, '{td(c.content)}')
        .replace(/>\{tag\}</g, '>{td(tag)}<');
    }

    // 关键修复：确保主组件及所有子组件（如 ForumView.jsx 中的 CommentInputForm）均已注入 useTranslation()
    code = ensureHookInAllComponents(code, '../i18n/LanguageContext');

    if (code !== orig) {
      writeFileSafe(rel, code);
    }
  }

  // 同步兜底替换 AuthModal.jsx 中可能残留的硬编码连接状态文案
  const authModalRel = findFileInSrc('AuthModal.jsx');
  if (authModalRel) {
    let code = fs.readFileSync(path.join(ROOT, authModalRel), 'utf8');
    const orig = code;
    code = code
      .replace(/['"]Supabase Auth 实时云端连接已激活['"]/g, "t('authSupabaseLive')")
      .replace(/>\s*Supabase Auth 实时云端连接已激活\s*</g, ">{t('authSupabaseLive')}<")
      .replace(/['"]当前为本地演示模式（配置[^'"]*）['"]/g, "t('authDemoMode')")
      .replace(/>\s*当前为本地演示模式（配置[^<]*）\s*</g, ">{t('authDemoMode')}<");
    if (code !== orig) {
      writeFileSafe(authModalRel, code);
    }
  }
}

// ============================================================================
// 8. 升级官方百科 WikiView.jsx 与侧边栏 Sidebar.jsx 实现全量三语切换
// ============================================================================
function patchWikiAndSidebar() {
  // 8.1 官方百科 WikiView.jsx（卡片地区、城市、月份、季节说明、节日日历、贴士、页脚与按钮）
  const wikiRel = findFileInSrc('WikiView.jsx');
  if (wikiRel) {
    let code = fs.readFileSync(path.join(ROOT, wikiRel), 'utf8');
    const orig = code;

    if (!code.includes('useTranslation')) {
      code = `import { useTranslation } from '../i18n/LanguageContext';\n` + code;
    }
    if (/const\s*\{[^}]*\}\s*=\s*useTranslation\s*\(\)/.test(code)) {
      code = code.replace(
        /const\s*\{[^}]*\}\s*=\s*useTranslation\s*\(\)/,
        'const { t, td, locale: activeLocale } = useTranslation()'
      );
    } else {
      code = code.replace(
        /(export\s+default\s+function\s+[A-Za-z0-9_]+\s*\([^)]*\)\s*\{)/,
        '$1\n  const { t, td, locale: activeLocale } = useTranslation();'
      );
    }

    // 静态标题与底部按钮（优先替换含 dest.city 的按钮，避免后续替换冲突）
    code = code
      .replace(/>\s*查看\s*\{(?:td\()?dest\.city(?:\))?\}\s*地陪\s*</g, ">{t('btnViewCityGuides', { city: td(dest.city) })}<")
      .replace(/>\s*当地特色节日与盛典日历\s*</g, ">{t('festivalsTitle')}<")
      .replace(/>\s*当地特色节日与盛典\s*</g, ">{t('festivalsTitle')}<")
      .replace(/>\s*最佳旅行季节\s*</g, ">{t('bestSeasonTitle')}<")
      .replace(/>\s*交通与行前贴士\s*</g, ">{t('tipsTitle')}<")
      .replace(/当地认证地陪[：:]/g, "{t('wikiLocalGuidesPrefix')}")
      .replace(/\{localGuides\.length\}\s*位在线/g, "{t('wikiOnlineCount', { count: localGuides.length })}");

    // 先自动修复因重复运行补丁产生的嵌套 {activeLocale !== 'en' && ...}，再做幂等单层包装
    code = code.replace(
      /(?:\{\s*activeLocale\s*!==\s*'en'\s*&&\s*)+<span className="([^"]*)">\{dest\.english_name\}<\/span>(?:\s*\})+/g,
      '<span className="$1">{dest.english_name}</span>'
    );
    // 英文模式下隐藏重复的 english_name（避免出现 "Auckland Auckland"）
    code = code.replace(
      /<span className="([^"]*)">\{dest\.english_name\}<\/span>/g,
      "{activeLocale !== 'en' && <span className=\"$1\">{dest.english_name}</span>}"
    );

    // 动态数据字段全量接入 td()
    code = code
      .replace(/\{dest\.country\}/g, '{td(dest.country)}')
      .replace(/\{dest\.city\}/g, '{td(dest.city)}')
      .replace(/>\{m\}</g, '>{td(m)}<')
      .replace(/\{dest\.season_summary\}/g, '{td(dest.season_summary)}')
      .replace(/\{dest\.essential_tips\}/g, '{td(dest.essential_tips)}')
      .replace(/\{fest\.name\}/g, '{td(fest.name)}')
      .replace(/\{fest\.highlight\}/g, '{td(fest.highlight)}')
      .replace(/\{fest\.date\}/g, '{td(fest.date)}');

    if (code !== orig) {
      writeFileSafe(wikiRel, code);
    }
  }

  // 8.2 侧边栏 Sidebar.jsx 底部引导卡片多语言
  const sidebarRel = findFileInSrc('Sidebar.jsx');
  if (sidebarRel) {
    let code = fs.readFileSync(path.join(ROOT, sidebarRel), 'utf8');
    const orig = code;
    code = code
      .replace(/>\s*闲暇时间赚取收益\s*</g, ">{t('sidebarCardTitle')}<")
      .replace(/>\s*上传本地生活技能，开启兼职地陪接单。\s*</g, ">{t('sidebarCardDesc')}<");
    if (code !== orig) {
      writeFileSafe(sidebarRel, code);
    }
  }
}

// ============================================================================
// 执行主流程
// ============================================================================
async function main() {
  console.log('============================================================');
  console.log('🚀 开始迁移至 i18next + react-i18next 国际化架构');
  console.log('============================================================');

  try {
    updatePackageJson();
    createI18nextInstance();
    upgradeLanguageContext();
    updateMainJsx();
    patchUtilityBarSelect();
    await enrichTranslationsDict();
    patchViewsSearchFiltersAndTags();
    patchWikiAndSidebar();

    console.log('\n✅ i18next + react-i18next 全站三语切换（含官方百科/地陪/悬赏/社区）已完成！');
    console.log('📁 原文件已备份至：.patch-backup/i18next/');
    console.log('👉 接下来请在终端运行：npm run dev 查看全站切换效果\n');
  } catch (err) {
    console.error('❌ 迁移过程中发生错误：', err);
    process.exit(1);
  }
}

main();