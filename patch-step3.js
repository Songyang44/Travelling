/**
 * ============================================================================
 * 带玩 (TripPal) - 第 3 步增量补丁脚本 (patch-step3.js)
 * ----------------------------------------------------------------------------
 * 精准修复第 2 步后遗留的界面中文与词条缺失，不触碰 Supabase 与业务逻辑：
 *   1. 补全 translations.js 缺失键（如 notLoggedIn）及全站页面/弹窗三语词条
 *   2. 在 LanguageContext.jsx 中新增 td() 辅助函数，自动翻译标签/城市/语言名
 *   3. 全面接入 AuthModal.jsx（含带空格标题、身份副标题、邮箱地址、登录密码、按钮）
 *   4. 全面接入 GuidesView.jsx（修复 All城市/All语言/All技能 拼接问题、卡片文案与标签）
 *   5. 同步接入 BountiesView / ForumView / WikiView / Modals 的界面文案
 *
 * 使用方法：
 *   1. 在项目根目录新建 patch-step3.js，粘贴本代码并保存
 *   2. 终端运行：node patch-step3.js && npm run build
 * ============================================================================
 */

import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const BACKUP_DIR = path.join(ROOT, '.patch-backup', 'step3');

function backupFile(relPath) {
  const srcPath = path.join(ROOT, relPath);
  if (!fs.existsSync(srcPath)) return;
  const destPath = path.join(BACKUP_DIR, relPath);
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.copyFileSync(srcPath, destPath);
}

function writeFileSafe(relPath, content) {
  backupFile(relPath);
  const fullPath = path.join(ROOT, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, 'utf8');
  console.log(`  [更新] ${relPath}`);
}

function findFileInSrc(fileName) {
  const srcDir = path.join(ROOT, 'src');
  if (!fs.existsSync(srcDir)) return null;
  const stack = [srcDir];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.name === fileName) {
        return path.relative(ROOT, full).replace(/\\/g, '/');
      }
    }
  }
  return null;
}

// ============================================================================
// 1. 补充全站遗漏的三语词条 (zh / en / ja)
// ============================================================================
const NEW_KEYS = {
  zh: {
    notLoggedIn: '未登录',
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
    guidesSearchPlaceholder: '搜索地陪关键词：如“奥克兰”、“汉兰达”、“摄影”、“滑雪”、“极光”...',
    filterAllCities: '全部城市',
    filterAllLangs: '全部语言',
    filterAllTags: '全部技能',
    filterUnlimitedBudget: '不限预算',
    filterUnder140: '$140 / 天以内',
    filterUnder180: '$180 / 天以内',
    filterUnder220: '$220 / 天以内',
    filterResetBtn: '重置条件',
    guidesOnlineTitle: '在线认证地陪',
    guidesAvailableBadge: '{count} 位可选',
    guidesQualityGuard: '服务质量保障：评分低于 4.0 分的地陪将自动降权并暂停接单',
    guidesReviewsUnit: '条评价',
    guidesLangPrefix: '语言：',
    guidesBookEscrowBtn: '预约托管',
    guidesPreChatBtn: '行前沟通',
    guidesPausedBtn: '暂停接单',
    guidesTransitText: '公共交通/徒步向导',
    bountyBidAsGuideBtn: '我是地陪 · 抢单报价',
    bountyTotalBudgetText: '悬赏总预算',
    forumReadDetail: '点击阅读详情',
    forumPostBtn: '发布动态 / 攻略',
    wikiViewCityBtn: '查看当地地陪',
    modalConfirmBookingBtn: '确认支付并托管资金',
    modalCloseBtn: '关闭'
  },
  en: {
    notLoggedIn: 'Guest',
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
    guidesSearchPlaceholder: 'Search city, guide name, vehicle, photography, skiing...',
    filterAllCities: 'All Cities',
    filterAllLangs: 'All Languages',
    filterAllTags: 'All Specialties',
    filterUnlimitedBudget: 'Any Budget',
    filterUnder140: 'Under $140 / day',
    filterUnder180: 'Under $180 / day',
    filterUnder220: 'Under $220 / day',
    filterResetBtn: 'Reset Filters',
    guidesOnlineTitle: 'Verified Local Guides',
    guidesAvailableBadge: '{count} available',
    guidesQualityGuard: 'Quality Guard: Guides rated below 4.0 are automatically paused from bookings',
    guidesReviewsUnit: 'reviews',
    guidesLangPrefix: 'Languages: ',
    guidesBookEscrowBtn: 'Book Escrow',
    guidesPreChatBtn: 'Chat First',
    guidesPausedBtn: 'Paused',
    guidesTransitText: 'Transit / Walking Guide',
    bountyBidAsGuideBtn: 'Bid as Guide',
    bountyTotalBudgetText: 'Total Budget',
    forumReadDetail: 'Read Details',
    forumPostBtn: 'Post Story / Guide',
    wikiViewCityBtn: 'View Local Guides',
    modalConfirmBookingBtn: 'Confirm & Pay into Escrow',
    modalCloseBtn: 'Close'
  },
  ja: {
    notLoggedIn: '未ログイン',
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
    guidesSearchPlaceholder: '都市、ガイド名、車種、写真撮影、スキーなどで検索...',
    filterAllCities: 'すべての都市',
    filterAllLangs: 'すべての言語',
    filterAllTags: 'すべてのスキル',
    filterUnlimitedBudget: '予算上限なし',
    filterUnder140: '$140 / 日以内',
    filterUnder180: '$180 / 日以内',
    filterUnder220: '$220 / 日以内',
    filterResetBtn: '条件リセット',
    guidesOnlineTitle: 'オンライン認定ガイド',
    guidesAvailableBadge: '{count} 名対応可',
    guidesQualityGuard: '品質保証：評価 4.0 未満のガイドは自動的に予約受付が一時停止されます',
    guidesReviewsUnit: '件の評価',
    guidesLangPrefix: '対応言語：',
    guidesBookEscrowBtn: 'エスクロー予約',
    guidesPreChatBtn: '事前チャット',
    guidesPausedBtn: '受付停止中',
    guidesTransitText: '公共交通・徒歩ガイド',
    bountyBidAsGuideBtn: 'ガイド提案・見積',
    bountyTotalBudgetText: '合計予算',
    forumReadDetail: '詳細を読む',
    forumPostBtn: '体験記・攻略を投稿',
    wikiViewCityBtn: '現地ガイドを見る',
    modalConfirmBookingBtn: '支払いを確定してエスクロー預託',
    modalCloseBtn: '閉じる'
  }
};

function updateTranslationsAndContext() {
  const transPath = path.join(ROOT, 'src/i18n/translations.js');
  if (fs.existsSync(transPath)) {
    let code = fs.readFileSync(transPath, 'utf8');
    let changed = false;
    for (const [lang, entries] of Object.entries(NEW_KEYS)) {
      const marker = `"${lang}": {`;
      const idx = code.indexOf(marker);
      if (idx === -1) continue;
      const insertPos = idx + marker.length;
      const lines = [];
      for (const [k, v] of Object.entries(entries)) {
        if (!code.includes(`"${k}":`)) {
          lines.push(`\n    ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
        }
      }
      if (lines.length > 0) {
        code = code.slice(0, insertPos) + lines.join('') + code.slice(insertPos);
        changed = true;
      }
    }
    if (changed) writeFileSafe('src/i18n/translations.js', code);
  }

  // 升级 LanguageContext.jsx：增加 td() 动态词条翻译器（技能标签、语言、城市名）
  const ctxContent = `import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { TRANSLATIONS } from './translations';

const STORAGE_KEY = 'trippal_locale';

const DYNAMIC_DICT = {
  en: {
    '司机兼导游': 'Driver & Guide',
    '摄影达人': 'Photography',
    '资深吃货': 'Local Foodie',
    '历史文化通': 'History & Culture',
    '极光猎人': 'Aurora Hunter',
    '亲子友好': 'Family Friendly',
    '户外探险': 'Outdoor Adventure',
    '公共交通/徒步向导': 'Transit / Walking Guide',
    '中文': 'Chinese',
    '英语': 'English',
    '日语': 'Japanese',
    '法语': 'French',
    '奥克兰': 'Auckland',
    '皇后镇': 'Queenstown',
    '京都': 'Kyoto',
    '雷克雅未克': 'Reykjavik',
    '巴黎': 'Paris',
    '新西兰': 'New Zealand',
    '日本': 'Japan',
    '冰岛': 'Iceland',
    '法国': 'France'
  },
  ja: {
    '司机兼导游': 'ドライバー兼ガイド',
    '摄影达人': '写真撮影',
    '资深吃货': 'グルメ通',
    '历史文化通': '歴史・文化ガイド',
    '极光猎人': 'オーロラハンター',
    '亲子友好': 'ファミリー向け',
    '户外探险': 'アウトドア',
    '公共交通/徒步向导': '公共交通・徒歩ガイド',
    '中文': '中国語',
    '英语': '英語',
    '日语': '日本語',
    '法语': 'フランス語',
    '奥克兰': 'オークランド',
    '皇后镇': 'クイーンズタウン',
    '京都': '京都',
    '雷克雅未克': 'レイキャビク',
    '巴黎': 'パリ',
    '新西兰': 'ニュージーランド',
    '日本': '日本',
    '冰岛': 'アイスランド',
    '法国': 'フランス'
  }
};

export const LanguageContext = createContext({
  locale: 'zh',
  setLocale: () => {},
  t: (key) => key,
  td: (text) => text
});

export function LanguageProvider({ children }) {
  const [locale, setLocaleState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && TRANSLATIONS[saved]) return saved;
    } catch {}
    return 'zh';
  });

  const setLocale = useCallback((nextLocale) => {
    if (!TRANSLATIONS[nextLocale]) return;
    setLocaleState(nextLocale);
    try {
      localStorage.setItem(STORAGE_KEY, nextLocale);
    } catch {}
  }, []);

  const t = useCallback(
    (key, params) => {
      let text =
        (TRANSLATIONS[locale] && TRANSLATIONS[locale][key]) ||
        (TRANSLATIONS.zh && TRANSLATIONS.zh[key]) ||
        key;
      if (params && typeof text === 'string') {
        Object.entries(params).forEach(([k, v]) => {
          text = text.replace(new RegExp('\\\\{' + k + '\\\\}', 'g'), String(v));
        });
      }
      return text;
    },
    [locale]
  );

  // 动态短语/标签翻译（用于技能标签、语言列表、城市名）
  const td = useCallback(
    (raw) => {
      if (!raw || locale === 'zh') return raw;
      const dict = DYNAMIC_DICT[locale];
      if (!dict) return raw;
      if (dict[raw]) return dict[raw];
      let out = String(raw);
      for (const [zhTerm, targetTerm] of Object.entries(dict)) {
        if (out.includes(zhTerm)) {
          out = out.split(zhTerm).join(targetTerm);
        }
      }
      return out;
    },
    [locale]
  );

  useEffect(() => {
    document.title = t('pageTitle');
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : locale;
  }, [locale, t]);

  return (
    <LanguageContext.Provider value={{ locale, setLocale, t, td }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useTranslation() {
  return useContext(LanguageContext);
}

export default LanguageContext;
`;
  writeFileSafe('src/i18n/LanguageContext.jsx', ctxContent);
}

// ============================================================================
// 2. 通用 Hook 注入与安全文本替换工具
// ============================================================================
function injectHook(code, importRelPath) {
  let next = code;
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
  if (!/const\s*\{[^}]*\bt\b[^}]*\}\s*=\s*useTranslation\s*\(/.test(next)) {
    next = next.replace(
      /(export\s+default\s+function\s+[A-Za-z0-9_]+\s*\([^)]*\)\s*\{)/,
      '$1\n  const { t, td } = useTranslation();'
    );
  } else if (!/const\s*\{[^}]*\btd\b[^}]*\}\s*=\s*useTranslation\s*\(/.test(next)) {
    next = next.replace(
      /const\s*\{\s*t\s*\}\s*=\s*useTranslation\s*\(\)/,
      'const { t, td } = useTranslation()'
    );
  }
  return next;
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function applyPairs(code, pairs) {
  let next = code;
  for (const [zhText, key] of pairs) {
    const esc = escapeRegExp(zhText);
    // 1) placeholder="中文" -> placeholder={t('key')}
    next = next.replace(new RegExp(`placeholder="${esc}"`, 'g'), `placeholder={t('${key}')}`);
    // 2) >中文< 或 >中文 *< -> >{t('key')}<
    next = next.replace(new RegExp(`>\\s*${esc}\\s*<`, 'g'), `>{t('${key}')}<`);
    next = next.replace(new RegExp(`>\\s*${esc}\\s*\\*\\s*<`, 'g'), `>{t('${key}')} *<`);
    // 3) JS 单引号字符串 '中文' -> t('key')
    next = next.replace(new RegExp(`'${esc}'`, 'g'), `t('${key}')`);
  }
  return next;
}

// ============================================================================
// 3. 修复 AuthModal.jsx（截图 2 中的全部中文）
// ============================================================================
function patchAuthModal() {
  const rel = findFileInSrc('AuthModal.jsx');
  if (!rel) return;
  let code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const orig = code;

  code = injectHook(code, '../../i18n/LanguageContext');

  const pairs = [
    ['登录 带玩 TripPal', 'authLoginTitle'],
    ['登录带玩 TripPal', 'authLoginTitle'],
    ['注册 带玩 TripPal', 'authRegisterTitle'],
    ['注册带玩新账号', 'authRegisterTitle'],
    ['带玩游客', 'roleTraveler'],
    ['自由行游客', 'roleTraveler'],
    ['认证兼职地陪', 'roleGuide'],
    ['约地陪 · 发悬赏 · 评价', 'authRoleTravelerDesc'],
    ['专属地陪编号 · 接单提现', 'authRoleGuideDesc'],
    ['邮箱地址', 'authEmailAddrLabel'],
    ['电子邮箱', 'authEmailLabel'],
    ['登录密码', 'authLoginPwdLabel'],
    ['设置密码', 'authSetPwdLabel'],
    ['地陪专属编号', 'authGuideCodeShortLabel'],
    ['专属地陪编号', 'authGuideCodeLabel'],
    ['立即登录', 'authSubmitLogin'],
    ['立即注册', 'authSubmitRegisterBtn'],
    ['创建账号', 'authSubmitRegister'],
    ['登录中...', 'authLoggingIn'],
    ['注册中...', 'authRegistering'],
    ['正在处理...', 'authSubmitting'],
    ['一键填入演示游客', 'authDemoTravelerBtn'],
    ['一键填入演示地陪', 'authDemoGuideBtn'],
    ['填入演示游客', 'authDemoFillTraveler'],
    ['填入演示地陪', 'authDemoFillGuide'],
    ['进入带玩主页', 'authEnterSite']
  ];

  code = applyPairs(code, pairs);
  // 处理 邮箱地址 * 这种带星号 span 的标签
  code = code
    .replace(/邮箱地址\s*(<span[^>]*>\*<\/span>)/g, "{t('authEmailAddrLabel')} $1")
    .replace(/登录密码\s*(<span[^>]*>\*<\/span>)/g, "{t('authLoginPwdLabel')} $1")
    .replace(/设置密码\s*(<span[^>]*>\*<\/span>)/g, "{t('authSetPwdLabel')} $1")
    .replace(/地陪专属编号\s*(<span[^>]*>\*<\/span>)/g, "{t('authGuideCodeShortLabel')} $1");

  if (code !== orig) writeFileSafe(rel, code);
}

// ============================================================================
// 4. 修复 GuidesView.jsx（截图 1 中的搜索栏、下拉选项与地陪卡片）
// ============================================================================
function patchGuidesView() {
  const rel = findFileInSrc('GuidesView.jsx');
  if (!rel) return;
  let code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const orig = code;

  code = injectHook(code, '../i18n/LanguageContext');

  // 修复 {t('filterAll')}城市 / {t('filterAll')}语言 / {t('filterAll')}技能 的尴尬拼接
  code = code
    .replace(/\{t\('filterAll'\)\}城市/g, "{t('filterAllCities')}")
    .replace(/\{t\('filterAll'\)\}语言/g, "{t('filterAllLangs')}")
    .replace(/\{t\('filterAll'\)\}技能/g, "{t('filterAllTags')}")
    .replace(/全部城市/g, "{t('filterAllCities')}")
    .replace(/全部语言/g, "{t('filterAllLangs')}")
    .replace(/全部技能/g, "{t('filterAllTags')}");

  // 修复预算选项
  code = code
    .replace(/>\s*不限预算\s*</g, ">{t('filterUnlimitedBudget')}<")
    .replace(/>\s*\$140\s*\/?\s*天以内\s*</g, ">{t('filterUnder140')}<")
    .replace(/>\s*\$180\s*\/?\s*天以内\s*</g, ">{t('filterUnder180')}<")
    .replace(/>\s*\$220\s*\/?\s*天以内\s*</g, ">{t('filterUnder220')}<")
    .replace(/>\s*\$140 USD 以内\s*</g, ">{t('filterUnder140')}<")
    .replace(/>\s*\$180 USD 以内\s*</g, ">{t('filterUnder180')}<")
    .replace(/>\s*\$220 USD 以内\s*</g, ">{t('filterUnder220')}<");

  // 修复搜索占位符（匹配任意“搜索地陪关键词...”开头）
  code = code.replace(
    /placeholder="搜索地陪关键词[^"]*"/g,
    "placeholder={t('guidesSearchPlaceholder')}"
  );

  // 修复统计徽章与评价数表达式
  code = code
    .replace(/\{filteredGuides\.length\}\s*位可选/g, "{t('guidesAvailableBadge', { count: filteredGuides.length })}")
    .replace(/\{guide\.review_count\}\s*条评价/g, "{guide.review_count} {t('guidesReviewsUnit')}")
    .replace(/语言：/g, "{t('guidesLangPrefix')}")
    .replace(/\{guide\.languages\.join\(' \/ '\)\}/g, "{guide.languages.map((l) => td(l)).join(' / ')}")
    .replace(/\{guide\.country\}\s*·\s*\{guide\.city\}/g, "{td(guide.country)} · {td(guide.city)}")
    .replace(/\{tag\}/g, '{td(tag)}');

  const pairs = [
    ['重置条件', 'filterResetBtn'],
    ['重置筛选', 'filterResetBtn'],
    ['在线认证地陪', 'guidesOnlineTitle'],
    ['服务质量保障：评分低于 4.0 分的地陪将自动降权并暂停接单', 'guidesQualityGuard'],
    ['预约托管', 'guidesBookEscrowBtn'],
    ['行前沟通', 'guidesPreChatBtn'],
    ['暂停接单', 'guidesPausedBtn'],
    ['公共交通/徒步向导', 'guidesTransitText'],
    ['暂无完全匹配的地陪', 'noGuidesTitle'],
    ['去发布行程悬赏', 'btnGoBounties']
  ];
  code = applyPairs(code, pairs);

  if (code !== orig) writeFileSafe(rel, code);
}

// ============================================================================
// 5. 同步接入其他页面与弹窗 (Bounties / Forum / Wiki / Modals)
// ============================================================================
function patchRemainingViews() {
  const targets = [
    {
      file: 'BountiesView.jsx',
      imp: '../i18n/LanguageContext',
      pairs: [
        ['悬赏总预算', 'bountyTotalBudgetText'],
        ['我是地陪 · 抢单报价', 'bountyBidAsGuideBtn'],
        ['地陪抢单报价', 'btnBidBounty'],
        ['发布行程悬赏', 'btnPostBounty']
      ]
    },
    {
      file: 'ForumView.jsx',
      imp: '../i18n/LanguageContext',
      pairs: [
        ['带玩互动社区', 'forumTitle'],
        ['发布动态 / 攻略', 'forumPostBtn'],
        ['发布攻略', 'btnPostForum'],
        ['预约TA带玩', 'btnBookAuthor'],
        ['点击阅读详情', 'forumReadDetail'],
        ['已计入浏览历史', 'viewedRecorded'],
        ['热门旅行话题', 'hotTopicsTitle'],
        ['内容即服务名片', 'contentCardTitle']
      ]
    },
    {
      file: 'WikiView.jsx',
      imp: '../i18n/LanguageContext',
      pairs: [
        ['官方全球目的地百科', 'wikiTitle'],
        ['最佳旅行季节', 'bestSeasonTitle'],
        ['当地特色节日与盛典', 'festivalsTitle'],
        ['交通与行前贴士', 'tipsTitle'],
        ['查看当地地陪', 'wikiViewCityBtn']
      ]
    },
    {
      file: 'GuideModals.jsx',
      imp: '../../i18n/LanguageContext',
      pairs: [
        ['确认支付并托管资金', 'modalConfirmBookingBtn'],
        ['关闭', 'modalCloseBtn']
      ]
    },
    {
      file: 'OrdersEscrowModal.jsx',
      imp: '../../i18n/LanguageContext',
      pairs: [
        ['满意 (5.0分)', 'profileRateGood'],
        ['差评 (1.0分)', 'profileRateBad'],
        ['关闭', 'modalCloseBtn']
      ]
    }
  ];

  for (const item of targets) {
    const rel = findFileInSrc(item.file);
    if (!rel) continue;
    let code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const orig = code;
    code = injectHook(code, item.imp);
    code = applyPairs(code, item.pairs);
    if (code !== orig) writeFileSafe(rel, code);
  }
}

// ============================================================================
// 执行第 3 步补丁
// ============================================================================
console.log('============================================================');
console.log('🚀 开始执行 第 3 步增量补丁：全站页面与登录注册弹窗多语言深度补全');
console.log('============================================================');

try {
  updateTranslationsAndContext();
  patchAuthModal();
  patchGuidesView();
  patchRemainingViews();

  console.log('\n✅ 第 3 步增量补丁执行完成！');
  console.log('📁 原文件已自动备份至：.patch-backup/step3/');
  console.log('👉 请运行 npm run build 检查编译，随后刷新页面切换 EN / 日本語 / 中文 验证！\n');
} catch (err) {
  console.error('❌ 执行第 3 步补丁时发生错误：', err);
  process.exit(1);
}