/**
 * ============================================================================
 * 带玩 (TripPal) - 第 1 步增量优化补丁脚本 (patch-step1.js)
 * ----------------------------------------------------------------------------
 * 本脚本仅做精准增量更新，不触碰 Supabase 配置、Services、Hooks 与数据库逻辑：
 *   1. 全站品牌更名：中文名「带玩」、英文名「TripPal」
 *   2. 升级完整多语言词典 (src/i18n/translations.js & LanguageContext.jsx)
 *      支持 zh / en / ja、参数插值 t('key', { count }) 与本地持久化记忆
 *   3. 修复手机端切换英文后顶部导航栏向右偏移、头像移出屏幕的响应式 Bug
 *   4. 所有被修改的文件都会自动备份至 .patch-backup/step1/
 *
 * 使用方式：
 *   1. 将本文件保存到项目根目录，命名为 patch-step1.js
 *   2. 在终端运行：node patch-step1.js
 * ============================================================================
 */

import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const BACKUP_DIR = path.join(ROOT, '.patch-backup', 'step1');

/**
 * 备份原文件（确保可随时回滚）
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
 * 递归查找 src 目录下的指定文件名（防止路径细微差异）
 */
function findFileInSrc(fileName) {
  const srcDir = path.join(ROOT, 'src');
  if (!fs.existsSync(srcDir)) return null;

  const stack = [srcDir];
  while (stack.length > 0) {
    const current = stack.pop();
    const entries = fs.readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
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
// 1. 全站中 / 英 / 日三语完整词典（涵盖主页、导航、登录注册弹窗、个人主页等）
// ============================================================================
const TRANSLATIONS_DATA = {
  zh: {
    pageTitle: '带玩 TripPal - 全球兼职地陪与自由行共享平台',
    brandName: '带玩',
    brandSub: 'TripPal',
    navGuides: '地陪共享',
    navGuidesShort: '地陪',
    navBounties: '游客悬赏',
    navBountiesShort: '悬赏',
    navForum: '互动社区',
    navForumShort: '社区',
    navWiki: '官方百科',
    navWikiShort: '百科',
    navProfile: '我的主页',
    navProfileShort: '我的',
    switchLayoutTip: '切换导航栏布局',
    layoutTop: '顶部导航',
    layoutSide: '侧边导航',
    langLabel: '简体中文',
    langSwitched: '界面语言已切换为 {lang}',
    btnBecomeGuide: '成为地陪',
    btnOrders: '托管订单',
    btnSupabase: '云端接口',
    btnLogin: '登录 / 注册',
    btnLoginShort: '登录',
    btnLogout: '退出登录',
    btnSave: '保存修改',
    btnSaving: '保存中...',
    btnSubmit: '提交',
    btnCancel: '取消',
    btnSend: '发送',
    btnClose: '关闭',
    btnBack: '返回上一页',
    btnCopy: '复制编号',
    copied: '已复制',
    roleTraveler: '自由行游客',
    roleGuide: '认证兼职地陪',
    roleGuideShort: '认证地陪',
    roleTravelerShort: '游客',
    heroBadge: '实名资质认证 · 银行卡资金托管 · 低分自动淘汰',
    heroTitle: '与当地人同行，发现有温度的旅程',
    heroDesc: '在「带玩 TripPal」直接预约全球华人留学生、当地司机与资深玩家，跳过传统旅行社套路，享受纯粹的本地深度体验。',
    searchGuidesPlaceholder: '搜索城市、地陪名字、车型或技能标签...',
    searchBountiesPlaceholder: '搜索目的地、标题或需求关键词...',
    searchForumPlaceholder: '搜索攻略标题、城市或作者...',
    filterCity: '目的地城市',
    filterLang: '沟通语言',
    filterTag: '服务标签',
    filterBudget: '日薪预算上限',
    filterAll: '全部',
    filterReset: '重置条件',
    onlineGuidesTitle: '在线认证地陪',
    guidesCountBadge: '{count} 位可选',
    qualityNotice: '信用保障：综合评分低于 4.0 分的地陪将自动降权并暂停接单',
    noGuidesTitle: '暂无完全匹配的地陪',
    noGuidesDesc: '您可以放宽筛选条件，或前往“游客悬赏”发布定制需求让地陪主动抢单。',
    btnGoBounties: '去发布行程悬赏',
    reviewsCount: '{count} 条评价',
    suspendedBanner: '评分低于 4.0 分，系统已暂停其接单权限',
    publicTransitGuide: '公共交通/徒步向导',
    languagesLabel: '语言：',
    perDay: '/ 天',
    btnChat: '行前沟通',
    btnBook: '预约托管',
    btnSuspended: '暂停接单',
    bountyC2bTag: 'C2B 反向定制需求大厅',
    bountyTitle: '游客行程悬赏大厅',
    bountyDesc: '发布你的定制出行想法与预算，让当地认证地陪主动为你规划路线并抢单报价。',
    btnPostBounty: '发布行程悬赏',
    bountyBudgetLabel: '悬赏总预算',
    bountyDatesLabel: '出行日期：',
    bountyReqLabel: '核心要求：',
    bountyAuthorLabel: '发布旅客：',
    receivedBidsTitle: '已收到的地陪方案 ({count})',
    quotePrice: '报价 {price}',
    bidsCountText: '已有 {count} 位地陪投标',
    btnBidBounty: '地陪抢单报价',
    forumTitle: '带玩互动社区',
    forumSubtitle: '分享旅途见闻与避坑指南，点击任意作者可查看主页或发起私聊',
    btnPostForum: '发布攻略',
    btnBookAuthor: '预约TA带玩',
    likesLabel: '{count} 赞',
    commentsLabel: '{count} 评论',
    viewedRecorded: '已计入浏览历史',
    clickToRead: '点击阅读详情',
    commentPlaceholder: '写下评论或向地陪提问...',
    hotTopicsTitle: '热门旅行话题',
    contentCardTitle: '内容即服务名片',
    contentCardDesc: '完成严格实名认证升级为认证地陪后，你发布的每篇攻略都会自动挂载预约入口，直接转化订单。',
    btnUpgradeGuideNow: '申请成为认证地陪',
    wikiBadge: 'Official Destination Knowledge Base',
    wikiTitle: '官方全球目的地百科',
    wikiDesc: '行前必看：最佳旅行季节、当地特色节日日历、避坑贴士与关联认证地陪。',
    bestSeasonTitle: '最佳旅行季节',
    festivalsTitle: '当地特色节日与盛典',
    tipsTitle: '交通与行前贴士',
    localGuidesCount: '当地认证地陪：{count} 位在线',
    btnViewCityGuides: '查看 {city} 地陪',
    // 登录 / 注册弹窗 (AuthModal)
    authLoginTitle: '登录带玩 TripPal',
    authRegisterTitle: '注册带玩新账号',
    authSupabaseLive: 'Supabase Auth 实时云端连接已激活',
    authDemoMode: '当前为本地演示模式（配置环境变量后自动连云端）',
    authTabLogin: '账号登录',
    authTabRegister: '注册账号',
    authSelectRole: '选择身份类型',
    authGuideRuleTip: '认证地陪请使用专属唯一编号登录（已升级地陪的账号不可再以游客身份登录）',
    authRegisterGuideTip: '注册为兼职地陪后，系统将自动颁发全站唯一地陪编号（GD-2026-XXXX）',
    authEmailLabel: '电子邮箱',
    authEmailPlaceholder: '请输入您的邮箱地址',
    authPasswordLabel: '密码',
    authPasswordPlaceholder: '请输入至少 6 位密码',
    authNameLabel: '您的称呼',
    authNamePlaceholder: '例如：林同学 / Alex',
    authCityLabel: '常驻城市',
    authGuideCodeLabel: '专属地陪编号 (Guide Code)',
    authGuideCodePlaceholder: '例如：GD-2026-0101',
    authDemoFillTraveler: '填入演示游客',
    authDemoFillGuide: '填入演示地陪',
    authSubmitLogin: '立即登录',
    authSubmitRegister: '创建账号',
    authSubmitting: '正在处理...',
    authCodeIssuedTitle: '恭喜！认证地陪账号注册成功',
    authCodeIssuedDesc: '请务必妥善保存您的全站唯一地陪编号，后续登录与身份核验均需使用：',
    authEnterSite: '进入带玩主页',
    // 个人主页 (ProfileView)
    profileNotLoggedIn: '请先登录以查看您的个人主页',
    profileGuideCodeLabel: '地陪编号',
    profileCardBound: '已绑卡 · 尾号 {last4}',
    profileCardUnbound: '未绑定银行卡',
    profileJoinedAt: '加入于 {date}',
    profileTabGuideOrders: '我的接单',
    profileTabMyTrips: '我的出行',
    profileTabBankCard: '银行卡支付',
    profileTabWallet: '账户与提现',
    profileTabContacts: '联系人',
    profileTabHistory: '浏览历史',
    profileTabEdit: '编辑资料',
    profileOrderInProgress: '正在进行',
    profileOrderUpcoming: '即将进行',
    profileOrderCompleted: '已经完成',
    profileStatusInProgress: '正在进行中',
    profileStatusUpcoming: '即将进行 (已托管)',
    profileStatusCompleted: '已经完成',
    profileBtnStartService: '签到并开始服务',
    profileEmptyOrders: '该状态下暂无订单记录',
    profileOrderTraveler: '预约旅客：{name}',
    profileOrderGuide: '服务地陪：{name}',
    profileOrderDateDays: '出发日期：{date}（共 {days} 天）',
    profileOrderAmount: '订单金额',
    profileWaitTravelerRate: '等待旅客确认行程并评分后自动结算至可提现余额',
    profileRatePrompt: '行程结束？确认并评分：',
    profileRateGood: '满意 (5.0分)',
    profileRateBad: '差评 (1.0分)',
    profileRatedText: '已评分：★ {score}.0 分',
    profileAvailBalance: '可提现余额 (USD)',
    profilePayoutTo: '提现至：{method}',
    profileBtnWithdrawAll: '全部提现至银行卡',
    profileBtnBindCardFirst: '请先绑定收款银行卡',
    profileBtnNoBalance: '暂无可提现余额',
    profileEscrowPending: '平台托管待结算',
    profileEscrowPendingDesc: '旅客确认行程满意后将自动转入可提现余额',
    profileTotalEarned: '累计带玩收入',
    profileBankManageTitle: '银行卡绑定与管理 (TripPal Pay)',
    profileCurrentCard: '当前绑定银行卡',
    profileNotBound: '尚未绑定银行卡',
    profileCardHolder: '持卡人姓名',
    profileBankName: '发卡银行',
    profileCardNumber: '银行卡号',
    profileBtnBindCard: '保存 / 更新银行卡',
    profileTransactionsTitle: '账户资金与提现流水',
    profileNoTransactions: '暂无资金流水记录',
    profileTravelerCardTip: '绑定本人借记卡或信用卡后，可在带玩平台一键完成地陪托管支付，资金由平台全程担保。',
    profileContactsTitle: '站内实时联系人',
    profileContactsEmpty: '暂无聊天联系人，去地陪大厅或社区找人聊聊吧！',
    profileBtnOpenChat: '发消息',
    profileUnreadCount: '{count} 条未读',
    profileHistoryTitle: '浏览过的社区帖子',
    profileHistoryEmpty: '暂无浏览记录，在互动社区点击帖子后会自动记录在这里。',
    profileEditTitle: '编辑地陪名片与个人资料',
    profileEditName: '对外展示称呼',
    profileEditCity: '常驻城市',
    profileEditTagline: '亮点标语',
    profileEditRate: '日薪报价 (USD/天)',
    profileEditCar: '是否提供车辆',
    profileEditVehicle: '车型信息',
    profileEditLangs: '沟通语言 (逗号分隔)',
    profileEditTags: '技能标签 (逗号分隔)',
    profileEditBio: '个人简介与带玩特色',
    profileUpgradeTitle: '想利用闲暇时间在当地兼职带玩吗？',
    profileUpgradeDesc: '通过严格实名资质与收款银行卡认证后，即可永久升级为认证地陪并获发唯一地陪编号。'
  },

  en: {
    pageTitle: 'TripPal - Global Local Guides & Travel Companion Platform',
    brandName: 'TripPal',
    brandSub: 'Local Guide',
    navGuides: 'Guides',
    navGuidesShort: 'Guides',
    navBounties: 'Bounties',
    navBountiesShort: 'Bounties',
    navForum: 'Community',
    navForumShort: 'Forum',
    navWiki: 'Wiki',
    navWikiShort: 'Wiki',
    navProfile: 'My Profile',
    navProfileShort: 'Me',
    switchLayoutTip: 'Switch Navigation Layout',
    layoutTop: 'Top Nav',
    layoutSide: 'Sidebar',
    langLabel: 'English',
    langSwitched: 'Language switched to {lang}',
    btnBecomeGuide: 'Become a Guide',
    btnOrders: 'Orders',
    btnSupabase: 'Cloud API',
    btnLogin: 'Sign In / Up',
    btnLoginShort: 'Sign In',
    btnLogout: 'Sign Out',
    btnSave: 'Save Changes',
    btnSaving: 'Saving...',
    btnSubmit: 'Submit',
    btnCancel: 'Cancel',
    btnSend: 'Send',
    btnClose: 'Close',
    btnBack: 'Go Back',
    btnCopy: 'Copy Code',
    copied: 'Copied',
    roleTraveler: 'Traveler',
    roleGuide: 'Verified Local Guide',
    roleGuideShort: 'Guide',
    roleTravelerShort: 'Traveler',
    heroBadge: 'ID Verified · Bank Escrow Protection · Auto Quality Guard',
    heroTitle: 'Travel Like a Local, Anywhere You Go',
    heroDesc: 'Book verified local students, drivers, and insiders directly on TripPal. Skip rigid tour groups and explore authentically.',
    searchGuidesPlaceholder: 'Search city, guide name, vehicle, or skills...',
    searchBountiesPlaceholder: 'Search destination, title, or trip keywords...',
    searchForumPlaceholder: 'Search stories, cities, or authors...',
    filterCity: 'Destination',
    filterLang: 'Language',
    filterTag: 'Specialty',
    filterBudget: 'Max Daily Rate',
    filterAll: 'All',
    filterReset: 'Reset',
    onlineGuidesTitle: 'Verified Local Guides',
    guidesCountBadge: '{count} available',
    qualityNotice: 'Quality Guard: Guides rated below 4.0 are automatically paused from bookings',
    noGuidesTitle: 'No exact matching guides found',
    noGuidesDesc: 'Try loosening your filters, or post a custom request in Trip Bounties for local guides to bid.',
    btnGoBounties: 'Post a Trip Bounty',
    reviewsCount: '{count} reviews',
    suspendedBanner: 'Rating below 4.0 — bookings temporarily paused',
    publicTransitGuide: 'Transit / Walking Guide',
    languagesLabel: 'Languages: ',
    perDay: '/ day',
    btnChat: 'Chat',
    btnBook: 'Book Now',
    btnSuspended: 'Paused',
    bountyC2bTag: 'C2B Custom Trip Requests',
    bountyTitle: 'Traveler Trip Bounties',
    bountyDesc: 'Post your custom itinerary and budget so verified local guides can pitch plans and quote directly.',
    btnPostBounty: 'Post a Bounty',
    bountyBudgetLabel: 'Total Budget',
    bountyDatesLabel: 'Dates: ',
    bountyReqLabel: 'Requirements: ',
    bountyAuthorLabel: 'Posted by: ',
    receivedBidsTitle: 'Received Guide Proposals ({count})',
    quotePrice: 'Quote {price}',
    bidsCountText: '{count} guide bids',
    btnBidBounty: 'Bid as Guide',
    forumTitle: 'TripPal Community',
    forumSubtitle: 'Share real travel tips and click any author to view their profile or start a live chat',
    btnPostForum: 'New Post',
    btnBookAuthor: 'Book Guide',
    likesLabel: '{count} likes',
    commentsLabel: '{count} comments',
    viewedRecorded: 'Saved to history',
    clickToRead: 'Read more',
    commentPlaceholder: 'Write a comment or ask a question...',
    hotTopicsTitle: 'Trending Topics',
    contentCardTitle: 'Content as Your Storefront',
    contentCardDesc: 'Once verified as a TripPal Guide, every story you publish automatically links your booking card.',
    btnUpgradeGuideNow: 'Apply as a Guide',
    wikiBadge: 'Official Destination Knowledge Base',
    wikiTitle: 'Official Destination Wiki',
    wikiDesc: 'Pre-trip essentials: best seasons, local festivals, transport tips, and verified local guides.',
    bestSeasonTitle: 'Best Time to Visit',
    festivalsTitle: 'Local Festivals & Events',
    tipsTitle: 'Transport & Travel Tips',
    localGuidesCount: 'Verified guides online: {count}',
    btnViewCityGuides: 'Explore {city} Guides',
    // AuthModal
    authLoginTitle: 'Sign In to TripPal',
    authRegisterTitle: 'Create TripPal Account',
    authSupabaseLive: 'Supabase Auth Cloud Connection Active',
    authDemoMode: 'Local Demo Mode (Set env vars to connect cloud)',
    authTabLogin: 'Sign In',
    authTabRegister: 'Sign Up',
    authSelectRole: 'Select Account Role',
    authGuideRuleTip: 'Verified guides must sign in with their unique Guide Code (upgraded guides cannot sign in as travelers).',
    authRegisterGuideTip: 'New guides automatically receive a unique global Guide Code (GD-2026-XXXX).',
    authEmailLabel: 'Email Address',
    authEmailPlaceholder: 'you@example.com',
    authPasswordLabel: 'Password',
    authPasswordPlaceholder: 'At least 6 characters',
    authNameLabel: 'Display Name',
    authNamePlaceholder: 'e.g. Alex Chen',
    authCityLabel: 'Home City',
    authGuideCodeLabel: 'Unique Guide Code',
    authGuideCodePlaceholder: 'e.g. GD-2026-0101',
    authDemoFillTraveler: 'Fill Demo Traveler',
    authDemoFillGuide: 'Fill Demo Guide',
    authSubmitLogin: 'Sign In',
    authSubmitRegister: 'Create Account',
    authSubmitting: 'Processing...',
    authCodeIssuedTitle: 'Welcome! Guide Account Registered',
    authCodeIssuedDesc: 'Please save your unique Guide Code safely. It is required every time you sign in:',
    authEnterSite: 'Enter TripPal',
    // ProfileView
    profileNotLoggedIn: 'Please sign in to view your profile',
    profileGuideCodeLabel: 'Guide Code',
    profileCardBound: 'Card **** {last4}',
    profileCardUnbound: 'No Card Linked',
    profileJoinedAt: 'Joined {date}',
    profileTabGuideOrders: 'Guide Orders',
    profileTabMyTrips: 'My Trips',
    profileTabBankCard: 'Bank Card',
    profileTabWallet: 'Wallet & Payout',
    profileTabContacts: 'Contacts',
    profileTabHistory: 'History',
    profileTabEdit: 'Edit Profile',
    profileOrderInProgress: 'In Progress',
    profileOrderUpcoming: 'Upcoming',
    profileOrderCompleted: 'Completed',
    profileStatusInProgress: 'In Progress',
    profileStatusUpcoming: 'Upcoming (Escrow)',
    profileStatusCompleted: 'Completed',
    profileBtnStartService: 'Check In & Start',
    profileEmptyOrders: 'No orders in this category yet',
    profileOrderTraveler: 'Traveler: {name}',
    profileOrderGuide: 'Guide: {name}',
    profileOrderDateDays: 'Start Date: {date} ({days} days)',
    profileOrderAmount: 'Amount',
    profileWaitTravelerRate: 'Awaiting traveler completion & rating to release escrow payout',
    profileRatePrompt: 'Trip finished? Confirm & rate:',
    profileRateGood: 'Great (5.0★)',
    profileRateBad: 'Poor (1.0★)',
    profileRatedText: 'Rated: ★ {score}.0',
    profileAvailBalance: 'Available Balance (USD)',
    profilePayoutTo: 'Payout Card: {method}',
    profileBtnWithdrawAll: 'Withdraw All to Bank Card',
    profileBtnBindCardFirst: 'Link a Bank Card First',
    profileBtnNoBalance: 'No Balance Available',
    profileEscrowPending: 'Pending in Escrow',
    profileEscrowPendingDesc: 'Automatically moves to available balance once traveler confirms',
    profileTotalEarned: 'Total Earnings',
    profileBankManageTitle: 'Bank Card Management (TripPal Pay)',
    profileCurrentCard: 'Linked Bank Card',
    profileNotBound: 'No card linked yet',
    profileCardHolder: 'Cardholder Name',
    profileBankName: 'Issuing Bank',
    profileCardNumber: 'Card Number',
    profileBtnBindCard: 'Save / Update Card',
    profileTransactionsTitle: 'Wallet & Payout History',
    profileNoTransactions: 'No transactions yet',
    profileTravelerCardTip: 'Link your debit or credit card to book guides seamlessly with full TripPal Pay escrow protection.',
    profileContactsTitle: 'Live Chat Contacts',
    profileContactsEmpty: 'No contacts yet. Start chatting with a guide or traveler!',
    profileBtnOpenChat: 'Message',
    profileUnreadCount: '{count} unread',
    profileHistoryTitle: 'Recently Viewed Forum Posts',
    profileHistoryEmpty: 'No browsing history yet. Click any community post to save it here.',
    profileEditTitle: 'Edit Guide Profile & Card',
    profileEditName: 'Display Name',
    profileEditCity: 'Base City',
    profileEditTagline: 'Tagline',
    profileEditRate: 'Daily Rate (USD/day)',
    profileEditCar: 'Vehicle Available',
    profileEditVehicle: 'Vehicle Model',
    profileEditLangs: 'Languages (comma-separated)',
    profileEditTags: 'Skill Tags (comma-separated)',
    profileEditBio: 'Bio & Specialties',
    profileUpgradeTitle: 'Want to earn income hosting travelers locally?',
    profileUpgradeDesc: 'Complete ID, residency, and payout card verification to permanently upgrade to a Verified Guide with a unique code.'
  },

  ja: {
    pageTitle: 'TripPal (帯玩) - 世界の現地ガイド＆自由旅行プラットフォーム',
    brandName: '帯玩',
    brandSub: 'TripPal',
    navGuides: '現地ガイド',
    navGuidesShort: 'ガイド',
    navBounties: '旅程募集',
    navBountiesShort: '募集',
    navForum: 'コミュニティ',
    navForumShort: '広場',
    navWiki: '観光百科',
    navWikiShort: '百科',
    navProfile: 'マイページ',
    navProfileShort: 'マイ',
    switchLayoutTip: 'ナビゲーション切替',
    layoutTop: '上部ナビ',
    layoutSide: 'サイドバー',
    langLabel: '日本語',
    langSwitched: '表示言語を {lang} に切り替えました',
    btnBecomeGuide: 'ガイド登録',
    btnOrders: '予約注文',
    btnSupabase: 'クラウドAPI',
    btnLogin: 'ログイン / 登録',
    btnLoginShort: 'ログイン',
    btnLogout: 'ログアウト',
    btnSave: '変更を保存',
    btnSaving: '保存中...',
    btnSubmit: '送信',
    btnCancel: 'キャンセル',
    btnSend: '送信',
    btnClose: '閉じる',
    btnBack: '戻る',
    btnCopy: '番号をコピー',
    copied: 'コピー済',
    roleTraveler: '個人旅行者',
    roleGuide: '認定現地ガイド',
    roleGuideShort: '認定ガイド',
    roleTravelerShort: '旅行者',
    heroBadge: '本人確認済 · エスクロー決済保護 · 低評価自動制限',
    heroTitle: '現地の暮らしに溶け込む、新しい自由旅行',
    heroDesc: 'TripPal で世界中の現地ガイド・ドライバーを直接予約。旅行会社を介さない自由で深い旅を体験しましょう。',
    searchGuidesPlaceholder: '都市、ガイド名、車種、スキルで検索...',
    searchBountiesPlaceholder: '目的地、タイトル、キーワードで検索...',
    searchForumPlaceholder: '記事タイトル、都市、投稿者で検索...',
    filterCity: '目的地',
    filterLang: '対応言語',
    filterTag: 'スキルタグ',
    filterBudget: '日額上限',
    filterAll: 'すべて',
    filterReset: 'リセット',
    onlineGuidesTitle: '認定現地ガイド一覧',
    guidesCountBadge: '{count} 名対応可',
    qualityNotice: '品質保証：評価 4.0 未満のガイドは自動的に予約受付が一時停止されます',
    noGuidesTitle: '条件に合うガイドが見つかりません',
    noGuidesDesc: '条件を緩めるか、「旅程募集」から希望プランを投稿してください。',
    btnGoBounties: '旅程を募集する',
    reviewsCount: '{count} 件の評価',
    suspendedBanner: '評価が 4.0 未満のため受付停止中です',
    publicTransitGuide: '公共交通・徒歩ガイド',
    languagesLabel: '言語：',
    perDay: '/ 日',
    btnChat: 'チャット',
    btnBook: '予約する',
    btnSuspended: '受付停止',
    bountyC2bTag: 'C2B オーダーメイド旅程募集',
    bountyTitle: '旅行者リクエスト広場',
    bountyDesc: '希望のプランと予算を投稿すると、認定ガイドから提案と見積もりが届きます。',
    btnPostBounty: 'リクエスト投稿',
    bountyBudgetLabel: '合計予算',
    bountyDatesLabel: '日程：',
    bountyReqLabel: '希望条件：',
    bountyAuthorLabel: '投稿者：',
    receivedBidsTitle: '届いたガイド提案 ({count})',
    quotePrice: '見積 {price}',
    bidsCountText: '{count} 名のガイドが提案中',
    btnBidBounty: 'ガイド提案する',
    forumTitle: 'TripPal コミュニティ',
    forumSubtitle: '旅の体験や攻略をシェア。投稿者名をクリックするとプロフィール閲覧やチャットが可能です',
    btnPostForum: '記事を投稿',
    btnBookAuthor: 'このガイドを予約',
    likesLabel: '{count} いいね',
    commentsLabel: '{count} コメント',
    viewedRecorded: '閲覧履歴に保存済',
    clickToRead: '詳細を読む',
    commentPlaceholder: 'コメントや質問を入力...',
    hotTopicsTitle: '人気トピック',
    contentCardTitle: '記事がそのまま予約窓口に',
    contentCardDesc: '認定ガイドにアップグレードすると、投稿記事に予約ボタンが自動表示されます。',
    btnUpgradeGuideNow: '認定ガイドを申請',
    wikiBadge: 'Official Destination Knowledge Base',
    wikiTitle: '公式観光スポット百科',
    wikiDesc: 'ベストシーズン、現地の祭り、交通情報、おすすめ認定ガイドをまとめました。',
    bestSeasonTitle: 'ベストシーズン',
    festivalsTitle: '現地の祭り・イベント',
    tipsTitle: '交通・旅行のヒント',
    localGuidesCount: 'オンライン認定ガイド：{count} 名',
    btnViewCityGuides: '{city} のガイドを見る',
    // AuthModal
    authLoginTitle: 'TripPal にログイン',
    authRegisterTitle: 'TripPal 新規登録',
    authSupabaseLive: 'Supabase Auth クラウド接続有効',
    authDemoMode: 'ローカルデモモード（環境変数設定でクラウド接続）',
    authTabLogin: 'ログイン',
    authTabRegister: '新規登録',
    authSelectRole: 'アカウント種別を選択',
    authGuideRuleTip: '認定ガイドは専用のガイド番号でログインしてください（ガイド昇格後は旅行者としてログイン不可）。',
    authRegisterGuideTip: 'ガイド登録すると一意のガイド番号（GD-2026-XXXX）が自動発行されます。',
    authEmailLabel: 'メールアドレス',
    authEmailPlaceholder: 'you@example.com',
    authPasswordLabel: 'パスワード',
    authPasswordPlaceholder: '6文字以上を入力',
    authNameLabel: '表示名',
    authNamePlaceholder: '例：佐藤 / Alex',
    authCityLabel: '拠点都市',
    authGuideCodeLabel: '専用ガイド番号 (Guide Code)',
    authGuideCodePlaceholder: '例：GD-2026-0101',
    authDemoFillTraveler: 'デモ旅行者を入力',
    authDemoFillGuide: 'デモガイドを入力',
    authSubmitLogin: 'ログイン',
    authSubmitRegister: 'アカウント作成',
    authSubmitting: '処理中...',
    authCodeIssuedTitle: '認定ガイド登録が完了しました',
    authCodeIssuedDesc: '以下の専用ガイド番号を大切に保管してください。次回ログイン時に必要です：',
    authEnterSite: 'TripPal へ進む',
    // ProfileView
    profileNotLoggedIn: 'マイページを表示するにはログインしてください',
    profileGuideCodeLabel: 'ガイド番号',
    profileCardBound: 'カード登録済 · 下4桁 {last4}',
    profileCardUnbound: 'カード未登録',
    profileJoinedAt: '登録日：{date}',
    profileTabGuideOrders: '受注管理',
    profileTabMyTrips: '自分の旅行',
    profileTabBankCard: '銀行カード',
    profileTabWallet: '口座・出金',
    profileTabContacts: '連絡先',
    profileTabHistory: '閲覧履歴',
    profileTabEdit: 'プロフィール編集',
    profileOrderInProgress: '進行中',
    profileOrderUpcoming: '予定あり',
    profileOrderCompleted: '完了済',
    profileStatusInProgress: 'サービス進行中',
    profileStatusUpcoming: '実施予定 (エスクロー)',
    profileStatusCompleted: '完了済',
    profileBtnStartService: 'チェックインして開始',
    profileEmptyOrders: '該当する注文はありません',
    profileOrderTraveler: '旅行者：{name}',
    profileOrderGuide: '担当ガイド：{name}',
    profileOrderDateDays: '開始日：{date}（{days} 日間）',
    profileOrderAmount: '金額',
    profileWaitTravelerRate: '旅行者の完了確認・評価後に自動で出金可能残高へ反映されます',
    profileRatePrompt: '旅行終了後、サービスを評価してください：',
    profileRateGood: '満足 (5.0★)',
    profileRateBad: '不満 (1.0★)',
    profileRatedText: '評価済：★ {score}.0',
    profileAvailBalance: '出金可能残高 (USD)',
    profilePayoutTo: '振込先：{method}',
    profileBtnWithdrawAll: '全額を銀行カードへ出金',
    profileBtnBindCardFirst: '先に受取用カードを登録してください',
    profileBtnNoBalance: '出金可能な残高がありません',
    profileEscrowPending: 'エスクロー保留中',
    profileEscrowPendingDesc: '旅行者の確認後に自動で出金可能残高へ移動します',
    profileTotalEarned: '累計ガイド収入',
    profileBankManageTitle: '銀行カード管理 (TripPal Pay)',
    profileCurrentCard: '登録済みカード',
    profileNotBound: 'カード未登録',
    profileCardHolder: 'カード名義人',
    profileBankName: '発行銀行',
    profileCardNumber: 'カード番号',
    profileBtnBindCard: 'カードを保存 / 更新',
    profileTransactionsTitle: '入出金履歴',
    profileNoTransactions: '取引履歴はありません',
    profileTravelerCardTip: '銀行カードを登録すると、TripPal Pay の安全なエスクロー保護付きでスムーズに予約決済できます。',
    profileContactsTitle: 'リアルタイム連絡先',
    profileContactsEmpty: '連絡先はまだありません。ガイドや旅行者とチャットしてみましょう！',
    profileBtnOpenChat: 'メッセージ',
    profileUnreadCount: '未読 {count} 件',
    profileHistoryTitle: '最近閲覧したコミュニティ記事',
    profileHistoryEmpty: '閲覧履歴はありません。コミュニティの記事を開くと自動で記録されます。',
    profileEditTitle: 'ガイドプロフィール編集',
    profileEditName: '表示名',
    profileEditCity: '拠点都市',
    profileEditTagline: 'キャッチコピー',
    profileEditRate: '日額料金 (USD/日)',
    profileEditCar: '車両提供の有無',
    profileEditVehicle: '車種情報',
    profileEditLangs: '対応言語 (カンマ区切り)',
    profileEditTags: 'スキルタグ (カンマ区切り)',
    profileEditBio: '自己紹介・得意な案内',
    profileUpgradeTitle: '空き時間に現地ガイドとして活躍しませんか？',
    profileUpgradeDesc: '本人確認・滞在資格・受取用銀行カードの審査を通過すると、専用番号付きの認定ガイドに昇格します。'
  }
};

// ============================================================================
// 2. 写入完整的多语言词典与上下文 (src/i18n/translations.js & LanguageContext.jsx)
// ============================================================================
function updateI18n() {
  const translationsContent =
    '// 自动生成：带玩 TripPal 全站多语言词典 (zh / en / ja)\n' +
    'export const TRANSLATIONS = ' +
    JSON.stringify(TRANSLATIONS_DATA, null, 2) +
    ';\n';

  writeFileSafe('src/i18n/translations.js', translationsContent);

  const contextContent = `import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { TRANSLATIONS } from './translations';

const STORAGE_KEY = 'trippal_locale';

export const LanguageContext = createContext({
  locale: 'zh',
  setLocale: () => {},
  t: (key) => key
});

export function LanguageProvider({ children }) {
  const [locale, setLocaleState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && TRANSLATIONS[saved]) return saved;
    } catch {
      // 忽略隐私模式 localStorage 异常
    }
    return 'zh';
  });

  const setLocale = useCallback((nextLocale) => {
    if (!TRANSLATIONS[nextLocale]) return;
    setLocaleState(nextLocale);
    try {
      localStorage.setItem(STORAGE_KEY, nextLocale);
    } catch {
      // 忽略写入异常
    }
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

  // 语言变化时同步更新浏览器标签页标题与 html lang 属性
  useEffect(() => {
    document.title = t('pageTitle');
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : locale;
  }, [locale, t]);

  return (
    <LanguageContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useTranslation() {
  return useContext(LanguageContext);
}

export default LanguageContext;
`;

  writeFileSafe('src/i18n/LanguageContext.jsx', contextContent);
}

// ============================================================================
// 3. 更新 index.html 标题与横向溢出防护
// ============================================================================
function updateIndexHtml() {
  const htmlPath = path.join(ROOT, 'index.html');
  if (!fs.existsSync(htmlPath)) return;

  let html = fs.readFileSync(htmlPath, 'utf8');
  const nextHtml = html
    .replace(/<title>.*?<\/title>/is, '<title>带玩 TripPal - 全球兼职地陪与自由行共享平台</title>')
    .replace(/自由行/g, '带玩')
    .replace(/TravelCompanion/g, 'TripPal');

  if (nextHtml !== html) {
    writeFileSafe('index.html', nextHtml);
  }
}

// ============================================================================
// 4. 更新 src/index.css：保留原 Tailwind 引入，追加防横向偏移与移动端顶栏保护
// ============================================================================
function updateIndexCss() {
  const cssPath = path.join(ROOT, 'src/index.css');
  if (!fs.existsSync(cssPath)) return;

  const MARKER_START = '/* === TRIPPAL_MOBILE_RESPONSIVE_START === */';
  const MARKER_END = '/* === TRIPPAL_MOBILE_RESPONSIVE_END === */';

  const block = `${MARKER_START}
html,
body,
#root {
  max-width: 100%;
  overflow-x: clip;
}

.no-scrollbar::-webkit-scrollbar {
  display: none;
}
.no-scrollbar {
  -ms-overflow-style: none;
  scrollbar-width: none;
}

/* 手机端顶栏防溢出兜底：确保切英文后头像始终停留在屏幕右上角内 */
@media (max-width: 639px) {
  header {
    width: 100%;
    max-width: 100vw;
    overflow-x: clip;
  }
  header select {
    max-width: 74px;
    padding-left: 1.5rem !important;
    padding-right: 0.75rem !important;
    font-size: 11px !important;
  }
}
${MARKER_END}`;

  let css = fs.readFileSync(cssPath, 'utf8');
  if (css.includes(MARKER_START) && css.includes(MARKER_END)) {
    const startIdx = css.indexOf(MARKER_START);
    const endIdx = css.indexOf(MARKER_END) + MARKER_END.length;
    css = css.slice(0, startIdx) + block + css.slice(endIdx);
  } else {
    css = css.trimEnd() + '\n\n' + block + '\n';
  }

  writeFileSafe('src/index.css', css);
}

// ============================================================================
// 5. 精准修复 TopNav / UtilityBar / UserAvatarButton / Sidebar 响应式与品牌名
// ============================================================================
function patchHeaderAndResponsive() {
  // 5.1 修复 TopNav.jsx
  const topNavRel = findFileInSrc('TopNav.jsx');
  if (topNavRel) {
    let code = fs.readFileSync(path.join(ROOT, topNavRel), 'utf8');
    const orig = code;

    // 防止 header 在小屏横向撑开
    code = code.replace(
      /<header\s+className="([^"]*)"/,
      (m, cls) => `<header className="${cls.includes('overflow-x-clip') ? cls : cls + ' w-full max-w-full overflow-x-clip'}"`
    );
    // 顶部主行：手机端缩小 gap 并允许左侧 Logo 收缩，避免挤出右侧头像
    code = code.replace(
      /className="flex items-center justify-between h-16([^"]*)"/g,
      'className="flex items-center justify-between h-14 sm:h-16 gap-1.5 sm:gap-3 min-w-0 w-full"'
    );
    // 品牌名称兜底替换
    code = code.replace(/自由行/g, '带玩').replace(/TravelCompanion/g, 'TripPal');

    if (code !== orig) {
      writeFileSafe(topNavRel, code);
    }
  }

  // 5.2 修复 UtilityBar.jsx（核心：手机端切英文导致顶栏撑宽、头像出屏的根源）
  const utilRel = findFileInSrc('UtilityBar.jsx');
  if (utilRel) {
    let code = fs.readFileSync(path.join(ROOT, utilRel), 'utf8');
    const orig = code;

    // 1) 外层容器改为单行紧凑布局且禁止溢出
    code = code.replace(
      /className="flex (?:flex-wrap )?items-center gap-2([^"]*)"/,
      'className="flex items-center justify-end gap-1 sm:gap-2 shrink-0 min-w-0"'
    );

    // 2) 布局切换器 (顶部/侧边)：手机端不需要切换侧边栏，改为 hidden lg:inline-flex 释放大量空间
    code = code.replace(
      /className="inline-flex items-center bg-sky-50\/90([^"]*)"/,
      'className="hidden lg:inline-flex items-center bg-sky-50/90$1"'
    );

    // 3) 语言下拉选项精简，避免英文 "English (EN)" / "简体中文 (ZH)" 在手机端撑爆宽度
    code = code
      .replace(/<option value="zh">[^<]*<\/option>/g, '<option value="zh">中文</option>')
      .replace(/<option value="en">[^<]*<\/option>/g, '<option value="en">EN</option>')
      .replace(/<option value="ja">[^<]*<\/option>/g, '<option value="ja">日本語</option>');

    // 4) "成为地陪 / Become a Guide" 按钮文字在手机端自动隐藏，仅显示图标，彻底杜绝英文撑爆屏幕
    code = code.replace(
      /<span>\{t\('btnBecomeGuide'\)\}<\/span>/g,
      '<span className="hidden sm:inline whitespace-nowrap">{t(\'btnBecomeGuide\')}</span>'
    );
    code = code.replace(
      /<span className="([^"]*)">\{t\('btnBecomeGuide'\)\}<\/span>/g,
      '<span className="hidden sm:inline whitespace-nowrap">{t(\'btnBecomeGuide\')}</span>'
    );

    // 5) Supabase 按钮在手机端隐藏文字（甚至在极窄屏隐藏，腾出空间给头像和语言切换）
    code = code.replace(
      /<span className="hidden md:inline">\{t\('btnSupabase'\)\}<\/span>/g,
      '<span className="hidden xl:inline whitespace-nowrap">{t(\'btnSupabase\')}</span>'
    );

    // 6) 订单按钮文字仅在 md 及以上显示
    code = code.replace(
      /<span className="hidden sm:inline">\{t\('btnOrders'\)\}<\/span>/g,
      '<span className="hidden md:inline whitespace-nowrap">{t(\'btnOrders\')}</span>'
    );

    // 7) 品牌名称替换
    code = code.replace(/自由行/g, '带玩').replace(/TravelCompanion/g, 'TripPal');

    if (code !== orig) {
      writeFileSafe(utilRel, code);
    }
  }

  // 5.3 修复 UserAvatarButton.jsx（确保头像框 shrink-0 永远锁在屏幕右上角内，手机端不显示冗长英文登录文字）
  const avatarRel = findFileInSrc('UserAvatarButton.jsx');
  if (avatarRel) {
    let code = fs.readFileSync(path.join(ROOT, avatarRel), 'utf8');
    const orig = code;

    // 给按钮补充 shrink-0 和手机端紧凑内边距
    code = code.replace(
      /<button([^>]*?)className="([^"]*)"/g,
      (match, before, cls) => {
        let nextCls = cls;
        if (!nextCls.includes('shrink-0')) nextCls += ' shrink-0';
        return `<button${before}className="${nextCls}"`;
      }
    );

    // 未登录文案接入多语言并在手机端紧凑显示
    code = code.replace(/登录\s*\/\s*注册/g, "{t('btnLoginShort')}");
    code = code.replace(/>登录</g, ">{t('btnLoginShort')}<");

    // 如果组件里尚未引入 useTranslation，则不强行插入 t()，改用安全回退
    if (!code.includes('useTranslation')) {
      code = code.replace(/\{t\('btnLoginShort'\)\}/g, 'Sign In');
    }

    // 在手机端隐藏头像右侧的昵称/角色长文本，仅保留圆形头像+未读红点，彻底防止出屏
    code = code.replace(
      /<div className="text-left leading-tight([^"]*)">/g,
      '<div className="hidden sm:block text-left leading-tight$1">'
    );
    code = code.replace(
      /<div className="text-left([^"]*)">/g,
      (m, rest) => (rest.includes('hidden') ? m : `<div className="hidden sm:block text-left${rest}">`)
    );

    if (code !== orig) {
      writeFileSafe(avatarRel, code);
    }
  }

  // 5.4 修复 Sidebar.jsx 中的品牌名
  const sidebarRel = findFileInSrc('Sidebar.jsx');
  if (sidebarRel) {
    let code = fs.readFileSync(path.join(ROOT, sidebarRel), 'utf8');
    const orig = code;
    code = code.replace(/自由行/g, '带玩').replace(/TravelCompanion/g, 'TripPal');
    if (code !== orig) {
      writeFileSafe(sidebarRel, code);
    }
  }
}

// ============================================================================
// 执行主流程
// ============================================================================
console.log('============================================================');
console.log('🚀 开始执行 第 1 步增量补丁：带玩 TripPal 改名 + 手机端顶栏修复 + i18n');
console.log('============================================================');

try {
  updateI18n();
  updateIndexHtml();
  updateIndexCss();
  patchHeaderAndResponsive();

  console.log('\n✅ 第 1 步增量补丁执行完成！');
  console.log('📁 原文件已自动备份至：.patch-backup/step1/');
  console.log('👉 请运行 npm run dev 在手机模式 (F12 切换 375px 宽度) 测试中英文切换效果。');
  console.log('👉 确认没问题后告诉我，我立刻为你生成第 2 步（登录注册弹窗 + 个人主页多语言）！\n');
} catch (err) {
  console.error('❌ 执行补丁时发生错误：', err);
  process.exit(1);
}