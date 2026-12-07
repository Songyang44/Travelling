/**
 * ============================================================================
 * 带玩 (TripPal) - 第 2 步增量优化补丁脚本 (patch-step2.js)
 * ----------------------------------------------------------------------------
 * 本脚本仅做精准多语言接入，不触碰 Supabase 配置、Services、Hooks 与数据库逻辑：
 *   1. 补充 AuthModal 与 ProfileView 所需的细粒度三语词条 (zh / en / ja)
 *   2. 接入登录/注册弹窗 (AuthModal.jsx) 的全部标题、身份选择、表单、占位符与成功页多语言
 *   3. 接入个人主页 (ProfileView.jsx) 的名片栏、三态接单管理、银行卡支付/提现、
 *      联系人、浏览历史与资料编辑表单多语言
 *   4. 同步完善右上角头像按钮 (UserAvatarButton.jsx) 的多语言切换
 *   5. 所有修改前的文件均自动备份至 .patch-backup/step2/
 *
 * 使用方式：
 *   1. 将本文件保存到项目根目录，命名为 patch-step2.js
 *   2. 在终端运行：node patch-step2.js
 * ============================================================================
 */

import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const BACKUP_DIR = path.join(ROOT, '.patch-backup', 'step2');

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
// 1. 补充第 2 步所需的细粒度多语言词条到 src/i18n/translations.js
// ============================================================================
const EXTRA_TRANSLATIONS = {
  zh: {
    profileCardBoundShort: '已绑卡',
    profileJoinedPrefix: '加入于 ',
    profileStatusEscrow: '资金平台托管中',
    profileOrderDatePrefix: '出发日期：',
    profileOrderTravelerPrefix: '预约旅客：',
    profileOrderGuidePrefix: '服务地陪：',
    profileNotLoggedInShort: '未登录'
  },
  en: {
    profileCardBoundShort: 'Card Linked',
    profileJoinedPrefix: 'Joined ',
    profileStatusEscrow: 'Escrow Held',
    profileOrderDatePrefix: 'Start Date: ',
    profileOrderTravelerPrefix: 'Traveler: ',
    profileOrderGuidePrefix: 'Guide: ',
    profileNotLoggedInShort: 'Guest'
  },
  ja: {
    profileCardBoundShort: 'カード登録済',
    profileJoinedPrefix: '登録日：',
    profileStatusEscrow: 'エスクロー決済中',
    profileOrderDatePrefix: '開始日：',
    profileOrderTravelerPrefix: '旅行者：',
    profileOrderGuidePrefix: '担当ガイド：',
    profileNotLoggedInShort: '未ログイン'
  }
};

function enrichTranslations() {
  const transPath = path.join(ROOT, 'src/i18n/translations.js');
  if (!fs.existsSync(transPath)) {
    console.warn('  [跳过] 未找到 src/i18n/translations.js，请确认已运行第 1 步补丁。');
    return;
  }

  let code = fs.readFileSync(transPath, 'utf8');
  let updated = false;

  for (const [lang, entries] of Object.entries(EXTRA_TRANSLATIONS)) {
    const marker = `"${lang}": {`;
    const idx = code.indexOf(marker);
    if (idx === -1) continue;

    const insertPos = idx + marker.length;
    const additions = [];
    for (const [k, v] of Object.entries(entries)) {
      if (!code.includes(`"${k}":`)) {
        additions.push(`\n    ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
      }
    }

    if (additions.length > 0) {
      code = code.slice(0, insertPos) + additions.join('') + code.slice(insertPos);
      updated = true;
    }
  }

  if (updated) {
    writeFileSafe('src/i18n/translations.js', code);
  }
}

// ============================================================================
// 2. 安全注入 useTranslation Hook 到指定组件文件
// ============================================================================
function ensureUseTranslationHook(code, importRelPath) {
  let next = code;

  // 1) 注入 import 语句
  if (!next.includes('useTranslation')) {
    const importStmt = `import { useTranslation } from '${importRelPath}';\n`;
    const lastImportMatch = [...next.matchAll(/^import\s.+?;?\s*$/gm)].pop();
    if (lastImportMatch) {
      const pos = lastImportMatch.index + lastImportMatch[0].length;
      next = next.slice(0, pos) + '\n' + importStmt + next.slice(pos);
    } else {
      next = importStmt + next;
    }
  }

  // 2) 在主导出组件函数体开头注入 const { t } = useTranslation();
  if (!/const\s*\{[^}]*\bt\b[^}]*\}\s*=\s*useTranslation\s*\(/.test(next)) {
    next = next.replace(
      /(export\s+default\s+function\s+[A-Za-z0-9_]+\s*\([^)]*\)\s*\{)/,
      '$1\n  const { t } = useTranslation();'
    );
  }

  return next;
}

// ============================================================================
// 3. 精准升级 AuthModal.jsx 多语言
// ============================================================================
function patchAuthModal() {
  const relPath = findFileInSrc('AuthModal.jsx');
  if (!relPath) {
    console.warn('  [跳过] 未找到 AuthModal.jsx');
    return;
  }

  let code = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  const orig = code;

  code = ensureUseTranslationHook(code, '../../i18n/LanguageContext');

  // 品牌名统一
  code = code.replace(/自由行\s*TravelCompanion/g, '带玩 TripPal').replace(/自由行/g, '带玩');

  // JS 字符串表达式替换
  const jsReplacements = [
    [/'登录带玩 TripPal'/g, "t('authLoginTitle')"],
    [/'登录账号'/g, "t('authLoginTitle')"],
    [/'注册带玩新账号'/g, "t('authRegisterTitle')"],
    [/'注册新账号'/g, "t('authRegisterTitle')"],
    [/'Supabase Auth 实时云端连接已激活'/g, "t('authSupabaseLive')"],
    [/'当前为本地演示模式（配置环境变量后自动连云端）'/g, "t('authDemoMode')"],
    [/'当前为本地演示模式（配置 \.env\.local 后自动连云端）'/g, "t('authDemoMode')"]
  ];
  for (const [pattern, replacement] of jsReplacements) {
    code = code.replace(pattern, replacement);
  }

  // 属性 placeholder 替换
  const placeholderReplacements = [
    [/placeholder="请输入您的邮箱地址"/g, "placeholder={t('authEmailPlaceholder')}"],
    [/placeholder="you@example\.com"/g, "placeholder={t('authEmailPlaceholder')}"],
    [/placeholder="请输入至少 6 位密码"/g, "placeholder={t('authPasswordPlaceholder')}"],
    [/placeholder="至少 6 位密码"/g, "placeholder={t('authPasswordPlaceholder')}"],
    [/placeholder="例如：林同学 \/ Alex"/g, "placeholder={t('authNamePlaceholder')}"],
    [/placeholder="例如：GD-2026-0101"/g, "placeholder={t('authGuideCodePlaceholder')}"],
    [/placeholder="例如：GD-2026-8801"/g, "placeholder={t('authGuideCodePlaceholder')}"]
  ];
  for (const [pattern, replacement] of placeholderReplacements) {
    code = code.replace(pattern, replacement);
  }

  // JSX 标签文本替换
  const jsxTextReplacements = [
    [/>\s*登录带玩 TripPal\s*</g, ">{t('authLoginTitle')}<"],
    [/>\s*注册带玩新账号\s*</g, ">{t('authRegisterTitle')}<"],
    [/>\s*Supabase Auth 实时云端连接已激活\s*</g, ">{t('authSupabaseLive')}<"],
    [/>\s*当前为本地演示模式（配置环境变量后自动连云端）\s*</g, ">{t('authDemoMode')}<"],
    [/>\s*当前为本地演示模式（配置 \.env\.local 后自动连云端）\s*</g, ">{t('authDemoMode')}<"],
    [/>\s*账号登录\s*</g, ">{t('authTabLogin')}<"],
    [/>\s*新用户注册\s*</g, ">{t('authTabRegister')}<"],
    [/>\s*注册账号\s*</g, ">{t('authTabRegister')}<"],
    [/>\s*选择身份类型\s*</g, ">{t('authSelectRole')}<"],
    [/>\s*选择登录身份\s*</g, ">{t('authSelectRole')}<"],
    [/>\s*自由行游客\s*</g, ">{t('roleTraveler')}<"],
    [/>\s*认证兼职地陪\s*</g, ">{t('roleGuide')}<"],
    [/>\s*认证地陪请使用专属唯一编号登录（已升级地陪的账号不可再以游客身份登录）\s*</g, ">{t('authGuideRuleTip')}<"],
    [/>\s*注册为兼职地陪后，系统将自动颁发全站唯一地陪编号（GD-2026-XXXX）\s*</g, ">{t('authRegisterGuideTip')}<"],
    [/>\s*电子邮箱\s*\*?\s*</g, ">{t('authEmailLabel')}<"],
    [/>\s*密码\s*\*?\s*</g, ">{t('authPasswordLabel')}<"],
    [/>\s*您的称呼\s*\*?\s*</g, ">{t('authNameLabel')}<"],
    [/>\s*常驻城市\s*\*?\s*</g, ">{t('authCityLabel')}<"],
    [/>\s*专属地陪编号 \(Guide Code\)\s*\*?\s*</g, ">{t('authGuideCodeLabel')}<"],
    [/>\s*专属地陪编号\s*\*?\s*</g, ">{t('authGuideCodeLabel')}<"],
    [/>\s*填入演示游客\s*</g, ">{t('authDemoFillTraveler')}<"],
    [/>\s*填入演示地陪\s*</g, ">{t('authDemoFillGuide')}<"],
    [/>\s*立即登录\s*</g, ">{t('authSubmitLogin')}<"],
    [/>\s*创建账号\s*</g, ">{t('authSubmitRegister')}<"],
    [/>\s*立即注册\s*</g, ">{t('authSubmitRegister')}<"],
    [/>\s*正在处理\.\.\.\s*</g, ">{t('authSubmitting')}<"],
    [/>\s*处理中\.\.\.\s*</g, ">{t('authSubmitting')}<"],
    [/>\s*恭喜！认证地陪账号注册成功\s*</g, ">{t('authCodeIssuedTitle')}<"],
    [/>\s*请务必妥善保存您的全站唯一地陪编号，后续登录与身份核验均需使用：\s*</g, ">{t('authCodeIssuedDesc')}<"],
    [/>\s*复制编号\s*</g, ">{t('btnCopy')}<"],
    [/>\s*已复制\s*</g, ">{t('copied')}<"],
    [/>\s*进入带玩主页\s*</g, ">{t('authEnterSite')}<"],
    [/>\s*立即进入主页\s*</g, ">{t('authEnterSite')}<"]
  ];
  for (const [pattern, replacement] of jsxTextReplacements) {
    code = code.replace(pattern, replacement);
  }

  if (code !== orig) {
    writeFileSafe(relPath, code);
  }
}

// ============================================================================
// 4. 精准升级 ProfileView.jsx 多语言
// ============================================================================
function patchProfileView() {
  const relPath = findFileInSrc('ProfileView.jsx');
  if (!relPath) {
    console.warn('  [跳过] 未找到 ProfileView.jsx');
    return;
  }

  let code = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  const orig = code;

  code = ensureUseTranslationHook(code, '../i18n/LanguageContext');

  // 品牌名统一
  code = code.replace(/自由行/g, '带玩').replace(/TravelCompanion/g, 'TripPal');

  // JS 字符串字面量替换（选项卡标签、按钮文案等）
  const jsReplacements = [
    [/'我的接单'/g, "t('profileTabGuideOrders')"],
    [/'我的出行'/g, "t('profileTabMyTrips')"],
    [/'我的订单'/g, "t('profileTabMyTrips')"],
    [/'银行卡支付'/g, "t('profileTabBankCard')"],
    [/'账户与提现'/g, "t('profileTabWallet')"],
    [/'我的账户'/g, "t('profileTabWallet')"],
    [/'实时联系人'/g, "t('profileTabContacts')"],
    [/'联系人'/g, "t('profileTabContacts')"],
    [/'浏览历史'/g, "t('profileTabHistory')"],
    [/'资料编辑'/g, "t('profileTabEdit')"],
    [/'编辑资料'/g, "t('profileTabEdit')"],
    [/'正在进行'/g, "t('profileOrderInProgress')"],
    [/'即将进行'/g, "t('profileOrderUpcoming')"],
    [/'已经完成'/g, "t('profileOrderCompleted')"],
    [/'正在进行中'/g, "t('profileStatusInProgress')"],
    [/'即将进行 \(已托管\)'/g, "t('profileStatusUpcoming')"],
    [/'资金平台托管中'/g, "t('profileStatusEscrow')"],
    [/'全部提现至银行卡'/g, "t('profileBtnWithdrawAll')"],
    [/'请先绑定收款银行卡'/g, "t('profileBtnBindCardFirst')"],
    [/'暂无可提现余额'/g, "t('profileBtnNoBalance')"],
    [/'保存中\.\.\.'/g, "t('btnSaving')"],
    [/'保存修改'/g, "t('btnSave')"],
    [/'认证兼职地陪'/g, "t('roleGuide')"],
    [/'自由行游客'/g, "t('roleTraveler')"]
  ];
  for (const [pattern, replacement] of jsReplacements) {
    code = code.replace(pattern, replacement);
  }

  // JSX 标签文本替换
  const jsxTextReplacements = [
    [/>\s*请先登录以查看您的个人主页\s*</g, ">{t('profileNotLoggedIn')}<"],
    [/>\s*请先登录后查看个人主页\s*</g, ">{t('profileNotLoggedIn')}<"],
    [/>\s*返回首页\s*</g, ">{t('btnBack')}<"],
    [/>\s*返回上一页\s*</g, ">{t('btnBack')}<"],
    [/>\s*认证兼职地陪\s*</g, ">{t('roleGuide')}<"],
    [/>\s*自由行游客\s*</g, ">{t('roleTraveler')}<"],
    [/>\s*地陪编号：\s*</g, ">{t('profileGuideCodeLabel')}: <"],
    [/>\s*未绑定银行卡\s*</g, ">{t('profileCardUnbound')}<"],
    [/>\s*已绑卡\s*</g, ">{t('profileCardBoundShort')}<"],
    [/>\s*加入于\s*</g, ">{t('profileJoinedPrefix')}<"],
    [/>\s*退出登录\s*</g, ">{t('btnLogout')}<"],
    [/>\s*正在进行\s*</g, ">{t('profileOrderInProgress')}<"],
    [/>\s*即将进行\s*</g, ">{t('profileOrderUpcoming')}<"],
    [/>\s*已经完成\s*</g, ">{t('profileOrderCompleted')}<"],
    [/>\s*正在进行中\s*</g, ">{t('profileStatusInProgress')}<"],
    [/>\s*即将进行 \(已托管\)\s*</g, ">{t('profileStatusUpcoming')}<"],
    [/>\s*资金平台托管中\s*</g, ">{t('profileStatusEscrow')}<"],
    [/>\s*签到并开始服务\s*</g, ">{t('profileBtnStartService')}<"],
    [/>\s*开始服务\s*</g, ">{t('profileBtnStartService')}<"],
    [/>\s*该状态下暂无订单记录\s*</g, ">{t('profileEmptyOrders')}<"],
    [/>\s*暂无相关订单记录\s*</g, ">{t('profileEmptyOrders')}<"],
    [/>\s*等待旅客确认行程并评分后自动结算至可提现余额\s*</g, ">{t('profileWaitTravelerRate')}<"],
    [/>\s*等待旅客确认行程并评分后结算\s*</g, ">{t('profileWaitTravelerRate')}<"],
    [/>\s*行程结束？确认并评分：\s*</g, ">{t('profileRatePrompt')}<"],
    [/>\s*行程结束？确认并评价地陪服务：\s*</g, ">{t('profileRatePrompt')}<"],
    [/>\s*满意 \(5\.0分\)\s*</g, ">{t('profileRateGood')}<"],
    [/>\s*差评 \(1\.0分\)\s*</g, ">{t('profileRateBad')}<"],
    [/>\s*差评 \(2\.0分\)\s*</g, ">{t('profileRateBad')}<"],
    [/>\s*订单金额\s*</g, ">{t('profileOrderAmount')}<"],
    [/>\s*出发日期：\s*</g, ">{t('profileOrderDatePrefix')}<"],
    [/>\s*预约旅客：\s*</g, ">{t('profileOrderTravelerPrefix')}<"],
    [/>\s*服务地陪：\s*</g, ">{t('profileOrderGuidePrefix')}<"],
    [/>\s*可提现余额 \(USD\)\s*</g, ">{t('profileAvailBalance')}<"],
    [/>\s*全部提现至银行卡\s*</g, ">{t('profileBtnWithdrawAll')}<"],
    [/>\s*请先绑定收款银行卡\s*</g, ">{t('profileBtnBindCardFirst')}<"],
    [/>\s*暂无可提现余额\s*</g, ">{t('profileBtnNoBalance')}<"],
    [/>\s*平台托管待结算\s*</g, ">{t('profileEscrowPending')}<"],
    [/>\s*待结算托管中\s*</g, ">{t('profileEscrowPending')}<"],
    [/>\s*旅客确认行程满意后将自动转入可提现余额\s*</g, ">{t('profileEscrowPendingDesc')}<"],
    [/>\s*累计带玩收入\s*</g, ">{t('profileTotalEarned')}<"],
    [/>\s*累计收入\s*</g, ">{t('profileTotalEarned')}<"],
    [/>\s*银行卡绑定与管理 \(TripPal Pay\)\s*</g, ">{t('profileBankManageTitle')}<"],
    [/>\s*银行卡绑定与管理\s*</g, ">{t('profileBankManageTitle')}<"],
    [/>\s*尚未绑定银行卡\s*</g, ">{t('profileNotBound')}<"],
    [/>\s*持卡人姓名\s*\*?\s*</g, ">{t('profileCardHolder')}<"],
    [/>\s*发卡银行\s*\*?\s*</g, ">{t('profileBankName')}<"],
    [/>\s*银行卡号\s*\*?\s*</g, ">{t('profileCardNumber')}<"],
    [/>\s*保存 \/ 更新银行卡\s*</g, ">{t('profileBtnBindCard')}<"],
    [/>\s*保存 \/ 更换银行卡\s*</g, ">{t('profileBtnBindCard')}<"],
    [/>\s*账户资金与提现流水\s*</g, ">{t('profileTransactionsTitle')}<"],
    [/>\s*资金与提现流水\s*</g, ">{t('profileTransactionsTitle')}<"],
    [/>\s*暂无资金流水记录\s*</g, ">{t('profileNoTransactions')}<"],
    [/>\s*暂无资金变动记录\s*</g, ">{t('profileNoTransactions')}<"],
    [/>\s*绑定本人借记卡或信用卡后，可在带玩平台一键完成地陪托管支付，资金由平台全程担保。\s*</g, ">{t('profileTravelerCardTip')}<"],
    [/>\s*绑定本人借记卡或信用卡后，可在平台一键完成地陪托管支付，资金由平台全程担保。\s*</g, ">{t('profileTravelerCardTip')}<"],
    [/>\s*站内实时联系人\s*</g, ">{t('profileContactsTitle')}<"],
    [/>\s*站内实时消息联系人\s*</g, ">{t('profileContactsTitle')}<"],
    [/>\s*暂无聊天联系人，去地陪大厅或社区找人聊聊吧！\s*</g, ">{t('profileContactsEmpty')}<"],
    [/>\s*发消息\s*</g, ">{t('profileBtnOpenChat')}<"],
    [/>\s*打开聊天\s*</g, ">{t('profileBtnOpenChat')}<"],
    [/>\s*浏览过的社区帖子\s*</g, ">{t('profileHistoryTitle')}<"],
    [/>\s*最近浏览的社区攻略\s*</g, ">{t('profileHistoryTitle')}<"],
    [/>\s*暂无浏览记录，在互动社区点击帖子后会自动记录在这里。\s*</g, ">{t('profileHistoryEmpty')}<"],
    [/>\s*暂无浏览记录，点击社区帖子即可自动记录。\s*</g, ">{t('profileHistoryEmpty')}<"],
    [/>\s*编辑地陪名片与个人资料\s*</g, ">{t('profileEditTitle')}<"],
    [/>\s*编辑我的个人与地陪名片资料\s*</g, ">{t('profileEditTitle')}<"],
    [/>\s*对外展示称呼\s*</g, ">{t('profileEditName')}<"],
    [/>\s*展示名称\s*</g, ">{t('profileEditName')}<"],
    [/>\s*常驻城市\s*</g, ">{t('profileEditCity')}<"],
    [/>\s*亮点标语\s*</g, ">{t('profileEditTagline')}<"],
    [/>\s*日薪报价 \(USD\/天\)\s*</g, ">{t('profileEditRate')}<"],
    [/>\s*是否提供车辆\s*</g, ">{t('profileEditCar')}<"],
    [/>\s*车型信息\s*</g, ">{t('profileEditVehicle')}<"],
    [/>\s*车辆信息\s*</g, ">{t('profileEditVehicle')}<"],
    [/>\s*沟通语言 \(逗号分隔\)\s*</g, ">{t('profileEditLangs')}<"],
    [/>\s*技能标签 \(逗号分隔\)\s*</g, ">{t('profileEditTags')}<"],
    [/>\s*个人简介与带玩特色\s*</g, ">{t('profileEditBio')}<"],
    [/>\s*个人简介\s*</g, ">{t('profileEditBio')}<"],
    [/>\s*保存修改\s*</g, ">{t('btnSave')}<"],
    [/>\s*想利用闲暇时间在当地兼职带玩吗？\s*</g, ">{t('profileUpgradeTitle')}<"],
    [/>\s*想利用闲暇时间在当地兼职带玩赚取收入？\s*</g, ">{t('profileUpgradeTitle')}<"],
    [/>\s*申请成为认证地陪\s*</g, ">{t('btnUpgradeGuideNow')}<"]
  ];
  for (const [pattern, replacement] of jsxTextReplacements) {
    code = code.replace(pattern, replacement);
  }

  if (code !== orig) {
    writeFileSafe(relPath, code);
  }
}

// ============================================================================
// 5. 同步完善右上角头像按钮 (UserAvatarButton.jsx) 多语言
// ============================================================================
function patchUserAvatarButton() {
  const relPath = findFileInSrc('UserAvatarButton.jsx');
  if (!relPath) return;

  let code = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  const orig = code;

  code = ensureUseTranslationHook(code, '../../i18n/LanguageContext');

  code = code
    .replace(/>\s*Sign In\s*</g, ">{t('btnLoginShort')}<")
    .replace(/>\s*登录 \/ 注册\s*</g, ">{t('btnLoginShort')}<")
    .replace(/>\s*登录\s*</g, ">{t('btnLoginShort')}<")
    .replace(/>\s*认证地陪\s*</g, ">{t('roleGuideShort')}<")
    .replace(/>\s*认证兼职地陪\s*</g, ">{t('roleGuideShort')}<")
    .replace(/>\s*自由行游客\s*</g, ">{t('roleTravelerShort')}<")
    .replace(/>\s*游客\s*</g, ">{t('roleTravelerShort')}<")
    .replace(/'认证地陪'/g, "t('roleGuideShort')")
    .replace(/'自由行游客'/g, "t('roleTravelerShort')");

  if (code !== orig) {
    writeFileSafe(relPath, code);
  }
}

// ============================================================================
// 执行第 2 步补丁主流程
// ============================================================================
console.log('============================================================');
console.log('🚀 开始执行 第 2 步增量补丁：登录注册弹窗 & 个人主页全量多语言');
console.log('============================================================');

try {
  enrichTranslations();
  patchAuthModal();
  patchProfileView();
  patchUserAvatarButton();

  console.log('\n✅ 第 2 步增量补丁执行完成！');
  console.log('📁 原文件已自动备份至：.patch-backup/step2/');
  console.log('👉 请刷新网页或运行 npm run dev，切换 中文 / EN / 日本語 查看：');
  console.log('   1) 顶栏品牌名「带玩 / TripPal」与手机端右上角头像位置');
  console.log('   2) 登录 / 注册弹窗内的所有标签、表单与提示');
  console.log('   3) 个人主页内的接单管理、银行卡钱包、联系人、历史与资料编辑\n');
} catch (err) {
  console.error('❌ 执行第 2 步补丁时发生错误：', err);
  process.exit(1);
}