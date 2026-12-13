/**
 * 管理员登录入口与审核权限隐藏自动化补丁脚本（完整修复版）
 * 运行方式: node patch-admin-login-entry.js
 *
 * 功能说明:
 * 1. 自动清理旧版脚本残留的错位 import 和跨标签 <AdminOnly>，彻底修复 JSX 语法错误
 * 2. 创建 src/services/adminAuthService.js（管理员身份校验、登录与权限状态通知）
 * 3. 创建 src/components/auth/AdminOnly.jsx（权限守卫：非管理员时完全隐藏审核入口，管理员登录后自动显示）
 * 4. 创建 src/components/auth/AdminLoginTrigger.jsx（中英文自适应触发按钮：中文「管理员登录」/ 英文「Are you our employee?」）
 * 5. 创建 src/components/modals/AdminLoginModal.jsx（独立的管理员登录弹窗）
 * 6. 创建 src/components/auth/AdminAuthManager.jsx（全局监听并管理管理员登录弹窗）
 * 7. 自动改造登录组件中「忘记密码？」所在行，在其另一侧添加管理员登录入口
 * 8. 使用平衡 JSX 按钮扫描器精准包裹审核入口按钮，并将 <AdminAuthManager /> 挂载到 App.jsx
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = __dirname;
const SRC_DIR = path.join(ROOT_DIR, 'src');

// ============================================================
// 工具函数：文件遍历、写入、备份、路径计算与导入处理
// ============================================================

function walkFiles(dir, extensions = ['.js', '.jsx', '.ts', '.tsx']) {
  const results = [];
  if (!fs.existsSync(dir)) return results;

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', 'dist', 'build', '.git'].includes(entry.name)) continue;
      results.push(...walkFiles(fullPath, extensions));
    } else if (extensions.includes(path.extname(entry.name))) {
      results.push(fullPath);
    }
  }
  return results;
}

function writeFileSafely(relativePath, content) {
  const fullPath = path.join(ROOT_DIR, relativePath);
  const dir = path.dirname(fullPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(fullPath, content, 'utf8');
  console.log('  [写入] ' + relativePath);
}

function backupFile(fullPath) {
  const bakPath = fullPath + '.bak';
  if (!fs.existsSync(bakPath) && fs.existsSync(fullPath)) {
    fs.copyFileSync(fullPath, bakPath);
  }
}

function detectSupabaseClient() {
  const candidates = [
    'src/config/supabase.js',
    'src/config/supabase.ts',
    'src/lib/supabase.js',
    'src/lib/supabase.ts',
    'src/lib/supabaseClient.js',
    'src/lib/supabaseClient.ts',
    'src/services/supabase.js',
    'src/services/supabaseClient.js',
    'src/supabaseClient.js',
    'src/supabase.js',
    'src/utils/supabase.js',
  ];

  let foundPath = null;
  for (const rel of candidates) {
    const full = path.join(ROOT_DIR, rel);
    if (fs.existsSync(full)) {
      foundPath = full;
      break;
    }
  }

  if (!foundPath) {
    const allFiles = walkFiles(SRC_DIR);
    for (const file of allFiles) {
      const content = fs.readFileSync(file, 'utf8');
      if (content.includes('createClient(') && content.includes('@supabase/supabase-js')) {
        foundPath = file;
        break;
      }
    }
  }

  if (!foundPath) {
    throw new Error('未在 src/ 目录下找到 Supabase 客户端文件（createClient），请确认项目路径是否正确。');
  }

  const content = fs.readFileSync(foundPath, 'utf8');
  const hasNamedExport =
    /export\s+(const|let|var)\s+supabase\b/.test(content) ||
    /export\s*\{[^}]*\bsupabase\b[^}]*\}/.test(content);
  const hasDefaultExport = /export\s+default\b/.test(content);

  return {
    fullPath: foundPath,
    relativePath: path.relative(ROOT_DIR, foundPath).replace(/\\/g, '/'),
    isNamedExport: hasNamedExport || !hasDefaultExport,
  };
}

function getRelativeImport(fromRelPath, toFullPath) {
  const fromDir = path.dirname(path.join(ROOT_DIR, fromRelPath));
  let rel = path.relative(fromDir, toFullPath).replace(/\\/g, '/');
  rel = rel.replace(/\.(js|jsx|ts|tsx)$/, '');
  if (!rel.startsWith('.')) {
    rel = './' + rel;
  }
  return rel;
}

/**
 * 在完整闭合的 import 区块末尾插入新的 import 语句（兼容多行 import { ... } from '...';）
 */
function addImportIfMissing(content, importLine, symbolName) {
  const symbolRegex = new RegExp('\\b' + symbolName + '\\b');
  const fromPart = importLine.split('from')[1]?.trim();
  if (symbolRegex.test(content) && fromPart && content.includes(fromPart)) {
    return content;
  }

  const importMatches = [
    ...content.matchAll(/^import\s+(?:[\s\S]*?\s+from\s+)?['"][^'"]+['"];?(?:[ \t]*\/\/.*)?[ \t]*$/gm),
  ];

  if (importMatches.length > 0) {
    const lastMatch = importMatches[importMatches.length - 1];
    const insertPos = lastMatch.index + lastMatch[0].length;
    return content.slice(0, insertPos) + '\n' + importLine + content.slice(insertPos);
  }

  return importLine + '\n' + content;
}

// ============================================================
// 0. 自动清理与修复旧版补丁造成的语法错位（含 GuideModals.jsx 等）
// ============================================================

function repairPreviousPatchArtifacts() {
  const allFiles = walkFiles(SRC_DIR, ['.jsx', '.tsx', '.js', '.ts']);
  const misplacedImportRegex =
    /(import\s*\{[^\r\n]*\r?\n)(import\s+(?:AdminOnly|AdminLoginTrigger|AdminAuthManager)\s+from\s+['"][^'"]+['"];?\r?\n)/g;

  for (const file of allFiles) {
    const normalized = file.replace(/\\/g, '/');
    if (normalized.endsWith('/AdminOnly.jsx')) continue;

    const relPath = path.relative(ROOT_DIR, file).replace(/\\/g, '/');
    const original = fs.readFileSync(file, 'utf8');
    let content = original;

    // 1. 修复被插到多行 `import {` 内部的导入语句
    if (misplacedImportRegex.test(content)) {
      misplacedImportRegex.lastIndex = 0;
      const extractedImports = [];
      content = content.replace(misplacedImportRegex, (_m, openBrace, badImport) => {
        extractedImports.push(badImport.trim());
        return openBrace;
      });
      for (const imp of extractedImports) {
        if (imp.includes('AdminOnly')) continue; // AdminOnly 将在步骤 8 重新精准注入
        const matchSymbol = imp.match(/^import\s+([A-Za-z0-9_]+)/);
        if (matchSymbol) {
          content = addImportIfMissing(content, imp, matchSymbol[1]);
        }
      }
    }

    // 2. 彻底清理所有残留的 <AdminOnly> / </AdminOnly> 标签与 import，以便后续精准重新包裹
    if (content.includes('AdminOnly')) {
      content = content
        .replace(/^import\s+AdminOnly\s+from\s+['"][^'"]+['"];?\r?\n?/gm, '')
        .replace(/<AdminOnly>/g, '')
        .replace(/<\/AdminOnly>/g, '');
    }

    if (content !== original) {
      fs.writeFileSync(file, content, 'utf8');
      console.log('  [修复] 已清理并还原 ' + relPath + ' 中的旧版补丁残留');
    }
  }
}

/**
 * 词法级扫描 JSX 中所有独立的 <button ...>...</button> 块
 * 正确跳过属性值中的字符串与花括号表达式（例如 onClick={() => setOpen(true)} 中的 `>`）
 */
function findBalancedButtons(code) {
  const buttons = [];
  const len = code.length;
  let i = 0;

  while (i < len) {
    const start = code.indexOf('<button', i);
    if (start === -1) break;

    const nextChar = code[start + 7];
    if (nextChar && !/[\s/>]/.test(nextChar)) {
      i = start + 7;
      continue;
    }

    // 扫描 <button ...> 起始标签的结束位置
    let j = start + 7;
    let braceDepth = 0;
    let quote = null;
    let openTagEnd = -1;
    let isSelfClosing = false;

    while (j < len) {
      const ch = code[j];
      const prev = code[j - 1];

      if (quote) {
        if (ch === quote && prev !== '\\') {
          quote = null;
        }
        j++;
        continue;
      }

      if (ch === '"' || ch === "'" || ch === '`') {
        quote = ch;
        j++;
        continue;
      }

      if (ch === '{') {
        braceDepth++;
        j++;
        continue;
      }

      if (ch === '}') {
        if (braceDepth > 0) braceDepth--;
        j++;
        continue;
      }

      if (braceDepth === 0 && ch === '>') {
        isSelfClosing = prev === '/';
        openTagEnd = j + 1;
        break;
      }

      j++;
    }

    if (openTagEnd === -1) {
      i = start + 7;
      continue;
    }

    if (isSelfClosing) {
      buttons.push({ start, end: openTagEnd, markup: code.slice(start, openTagEnd) });
      i = openTagEnd;
      continue;
    }

    // 查找匹配的 </button> 结束标签
    const closeIdx = code.indexOf('</button>', openTagEnd);
    if (closeIdx === -1) {
      i = openTagEnd;
      continue;
    }

    const end = closeIdx + '</button>'.length;
    const inner = code.slice(openTagEnd, closeIdx);

    // 若内部意外出现未闭合的新 <button，说明结构异常，跳过避免误伤
    if (/<button[\s>]/.test(inner)) {
      i = openTagEnd;
      continue;
    }

    buttons.push({ start, end, markup: code.slice(start, end) });
    i = end;
  }

  return buttons;
}

// ============================================================
// 1. 生成管理员鉴权服务: src/services/adminAuthService.js
// ============================================================

function createAdminAuthService(supabaseInfo) {
  const targetRelPath = 'src/services/adminAuthService.js';
  const supabaseImportPath = getRelativeImport(targetRelPath, supabaseInfo.fullPath);
  const importStatement = supabaseInfo.isNamedExport
    ? "import { supabase } from '" + supabaseImportPath + "';"
    : "import supabase from '" + supabaseImportPath + "';";

  const content = `/**
 * 管理员登录与权限校验服务
 * 支持通过以下任一方式识别管理员身份：
 * 1. Supabase Auth 的 app_metadata.role === 'admin' 或 user_metadata.role === 'admin'
 * 2. profiles 表中 role === 'admin' 或 is_admin === true
 * 3. 前端环境变量 VITE_ADMIN_EMAILS（逗号分隔的管理员邮箱白名单）
 */

${importStatement}

const ADMIN_EVENT_NAME = 'admin-auth-changed';

/**
 * 读取 .env 中配置的管理员邮箱白名单（可选）
 */
function getConfiguredAdminEmails() {
  try {
    const raw = import.meta?.env?.VITE_ADMIN_EMAILS || '';
    return raw
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * 判断指定 Supabase 用户是否拥有管理员权限
 */
export async function verifyUserIsAdmin(user) {
  if (!user) return false;

  // 1. 检查 Auth Metadata
  const metaRole = (user.app_metadata?.role || user.user_metadata?.role || '').toLowerCase();
  if (metaRole === 'admin' || metaRole === 'super_admin' || metaRole === 'reviewer') {
    return true;
  }

  // 2. 检查环境变量白名单
  const adminEmails = getConfiguredAdminEmails();
  const userEmail = (user.email || '').toLowerCase();
  if (userEmail && adminEmails.includes(userEmail)) {
    return true;
  }

  // 3. 查询 profiles 表（容错处理：不同项目字段名可能为 role 或 is_admin）
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (!error && data) {
      const profileRole = String(data.role || '').toLowerCase();
      if (
        data.is_admin === true ||
        profileRole === 'admin' ||
        profileRole === 'super_admin' ||
        profileRole === 'reviewer'
      ) {
        return true;
      }
    }
  } catch {
    // 忽略表结构差异导致的异常
  }

  return false;
}

/**
 * 广播管理员登录状态变更，通知所有 <AdminOnly> 组件刷新显示状态
 */
export function broadcastAdminAuthState(isAdmin, user = null) {
  try {
    window.dispatchEvent(
      new CustomEvent(ADMIN_EVENT_NAME, {
        detail: { isAdmin: Boolean(isAdmin), user },
      })
    );
  } catch {
    // 忽略非浏览器环境异常
  }
}

/**
 * 检查当前已登录会话是否为管理员
 */
export async function checkCurrentUserIsAdmin() {
  try {
    const { data } = await supabase.auth.getUser();
    const user = data?.user || null;
    if (!user) return { isAdmin: false, user: null };
    const isAdmin = await verifyUserIsAdmin(user);
    return { isAdmin, user };
  } catch {
    return { isAdmin: false, user: null };
  }
}

/**
 * 管理员账号密码登录
 */
export async function signInAsAdmin(email, password, isEnglish = false) {
  const normalizedEmail = (email || '').trim().toLowerCase();
  if (!normalizedEmail || !password) {
    throw new Error(
      isEnglish
        ? 'Please enter both your employee email and password.'
        : '请输入管理员邮箱和密码。'
    );
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password,
  });

  if (error) {
    const msg = (error.message || '').toLowerCase();
    if (msg.includes('invalid login credentials')) {
      throw new Error(
        isEnglish
          ? 'Invalid email or password.'
          : '管理员邮箱或密码错误，请重新输入。'
      );
    }
    throw new Error(error.message || (isEnglish ? 'Login failed.' : '登录失败，请稍后重试。'));
  }

  const user = data?.user;
  const isAdmin = await verifyUserIsAdmin(user);

  if (!isAdmin) {
    // 非管理员账号禁止通过管理员通道进入，立即退出当前会话
    await supabase.auth.signOut();
    broadcastAdminAuthState(false, null);
    throw new Error(
      isEnglish
        ? 'This account does not have administrator privileges.'
        : '该账号没有管理员审核权限（请在 profiles 表将 role 设为 admin 或配置 VITE_ADMIN_EMAILS）。'
    );
  }

  broadcastAdminAuthState(true, user);
  return { success: true, user };
}

/**
 * 订阅管理员权限状态变更
 */
export function subscribeAdminAuth(callback) {
  let active = true;

  const refresh = async () => {
    const result = await checkCurrentUserIsAdmin();
    if (active) {
      callback(result.isAdmin, result.user);
    }
  };

  refresh();

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((_event, session) => {
    if (!session?.user) {
      if (active) callback(false, null);
      return;
    }
    verifyUserIsAdmin(session.user).then((isAdmin) => {
      if (active) callback(isAdmin, session.user);
    });
  });

  const handleCustomEvent = (event) => {
    if (active && event?.detail) {
      callback(Boolean(event.detail.isAdmin), event.detail.user || null);
    }
  };

  window.addEventListener(ADMIN_EVENT_NAME, handleCustomEvent);

  return () => {
    active = false;
    subscription?.unsubscribe();
    window.removeEventListener(ADMIN_EVENT_NAME, handleCustomEvent);
  };
}
`;

  writeFileSafely(targetRelPath, content);
}

// ============================================================
// 2. 生成权限守卫组件: src/components/auth/AdminOnly.jsx
// ============================================================

function createAdminOnlyComponent() {
  const targetRelPath = 'src/components/auth/AdminOnly.jsx';

  const content = `import React, { useState, useEffect } from 'react';
import { subscribeAdminAuth } from '../../services/adminAuthService';

/**
 * 管理员权限守卫组件
 * 平时完全隐藏内部包裹的审核入口，仅在管理员账号登录成功后才渲染显示。
 */
export default function AdminOnly({ children }) {
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeAdminAuth((adminStatus) => {
      setIsAdmin(adminStatus);
    });
    return unsubscribe;
  }, []);

  if (!isAdmin) return null;
  return <>{children}</>;
}
`;

  writeFileSafely(targetRelPath, content);
}

// ============================================================
// 3. 生成中英文自适应触发按钮: src/components/auth/AdminLoginTrigger.jsx
// ============================================================

function createAdminLoginTrigger() {
  const targetRelPath = 'src/components/auth/AdminLoginTrigger.jsx';

  const content = `import React, { useState, useEffect } from 'react';

/**
 * 探测当前界面语言是否为英文
 */
export function detectIsEnglish(propLang) {
  if (typeof propLang === 'string' && propLang.trim()) {
    return propLang.toLowerCase().startsWith('en');
  }
  if (typeof propLang === 'boolean') {
    return propLang;
  }

  try {
    const keys = ['lang', 'language', 'i18nextLng', 'locale', 'app_lang', 'travel_lang'];
    for (const key of keys) {
      const val = window.localStorage?.getItem(key);
      if (val) {
        const lower = val.toLowerCase();
        if (lower.startsWith('en')) return true;
        if (lower.startsWith('zh')) return false;
      }
    }
    const htmlLang = (document.documentElement?.lang || '').toLowerCase();
    if (htmlLang.startsWith('en')) return true;
    if (htmlLang.startsWith('zh')) return false;
  } catch {
    // 忽略读取异常
  }

  return false;
}

/**
 * 登录页「忘记密码？」同行另一侧的管理员登录入口按钮
 * 中文显示：管理员登录
 * 英文显示：Are you our employee?
 */
export default function AdminLoginTrigger({ lang }) {
  const [isEnglish, setIsEnglish] = useState(() => detectIsEnglish(lang));

  useEffect(() => {
    setIsEnglish(detectIsEnglish(lang));
  }, [lang]);

  useEffect(() => {
    const syncLang = () => setIsEnglish(detectIsEnglish(lang));
    window.addEventListener('storage', syncLang);
    window.addEventListener('languagechange', syncLang);
    return () => {
      window.removeEventListener('storage', syncLang);
      window.removeEventListener('languagechange', syncLang);
    };
  }, [lang]);

  const handleClick = () => {
    window.dispatchEvent(
      new CustomEvent('open-admin-login', {
        detail: { isEnglish },
      })
    );
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="text-xs font-medium text-slate-500 hover:text-slate-800 hover:underline transition-colors"
    >
      {isEnglish ? 'Are you our employee?' : '管理员登录'}
    </button>
  );
}
`;

  writeFileSafely(targetRelPath, content);
}

// ============================================================
// 4. 生成管理员登录弹窗: src/components/modals/AdminLoginModal.jsx
// ============================================================

function createAdminLoginModal() {
  const targetRelPath = 'src/components/modals/AdminLoginModal.jsx';

  const content = `import React, { useState, useEffect } from 'react';
import { signInAsAdmin } from '../../services/adminAuthService';

/**
 * 管理员专属登录弹窗
 * 管理员登录成功后，页面中隐藏的审核入口将自动显示。
 */
export default function AdminLoginModal({ isOpen, isEnglish = false, onClose }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setPassword('');
      setShowPwd(false);
      setError('');
      setSuccess(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    setError('');
    setLoading(true);
    try {
      await signInAsAdmin(email, password, isEnglish);
      setSuccess(true);
      window.dispatchEvent(new CustomEvent('admin-login-success'));
      setTimeout(() => {
        onClose?.();
      }, 900);
    } catch (err) {
      setError(err?.message || (isEnglish ? 'Login failed.' : '登录失败，请稍后重试。'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
      onClick={() => !loading && onClose?.()}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => !loading && onClose?.()}
          disabled={loading}
          aria-label="Close"
          className="absolute right-4 top-4 rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        <div className="p-6 sm:p-7">
          {success ? (
            <div className="text-center py-4">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                {isEnglish ? 'Welcome back, Admin' : '管理员登录成功'}
              </h3>
              <p className="mt-1.5 text-sm text-slate-500">
                {isEnglish
                  ? 'The review portal is now unlocked and visible.'
                  : '审核入口已为您解锁显示。'}
              </p>
            </div>
          ) : (
            <>
              <div className="mb-5">
                <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                </div>
                <h3 className="text-xl font-bold text-slate-900">
                  {isEnglish ? 'Employee & Admin Portal' : '管理员登录'}
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  {isEnglish
                    ? 'Sign in with your authorized staff account to access the verification review workbench.'
                    : '请使用授权管理员账号登录，登录后将显示人工审核入口。'}
                </p>
              </div>

              {error && (
                <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm text-rose-600">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    {isEnglish ? 'Employee Email' : '管理员邮箱'}
                  </label>
                  <input
                    type="email"
                    required
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@company.com"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    {isEnglish ? 'Password' : '密码'}
                  </label>
                  <div className="relative">
                    <input
                      type={showPwd ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={isEnglish ? 'Enter your password' : '请输入管理员密码'}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 pr-14 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500 hover:text-slate-700"
                    >
                      {showPwd ? (isEnglish ? 'Hide' : '隐藏') : isEnglish ? 'Show' : '显示'}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || !email.trim() || !password}
                  className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                >
                  {loading
                    ? isEnglish
                      ? 'Verifying...'
                      : '正在验证身份...'
                    : isEnglish
                    ? 'Sign in as Admin'
                    : '登录管理员后台'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
`;

  writeFileSafely(targetRelPath, content);
}

// ============================================================
// 5. 生成全局管理员登录监听器: src/components/auth/AdminAuthManager.jsx
// ============================================================

function createAdminAuthManager() {
  const targetRelPath = 'src/components/auth/AdminAuthManager.jsx';

  const content = `import React, { useState, useEffect } from 'react';
import AdminLoginModal from '../modals/AdminLoginModal';
import { detectIsEnglish } from './AdminLoginTrigger';

/**
 * 全局管理员登录管理器
 * 监听登录页中「管理员登录 / Are you our employee?」按钮派发的 open-admin-login 事件
 */
export default function AdminAuthManager() {
  const [isOpen, setIsOpen] = useState(false);
  const [isEnglish, setIsEnglish] = useState(false);

  useEffect(() => {
    const handleOpenAdminLogin = (event) => {
      const fromEvent = event?.detail?.isEnglish;
      setIsEnglish(typeof fromEvent === 'boolean' ? fromEvent : detectIsEnglish());
      setIsOpen(true);
    };

    window.addEventListener('open-admin-login', handleOpenAdminLogin);
    return () => {
      window.removeEventListener('open-admin-login', handleOpenAdminLogin);
    };
  }, []);

  return (
    <AdminLoginModal
      isOpen={isOpen}
      isEnglish={isEnglish}
      onClose={() => setIsOpen(false)}
    />
  );
}
`;

  writeFileSafely(targetRelPath, content);
}

// ============================================================
// 6. 自动挂载 <AdminAuthManager /> 到 App.jsx
// ============================================================

function patchAppFile() {
  const candidates = ['src/App.jsx', 'src/App.tsx', 'src/App.js'];
  let appRelPath = null;
  for (const rel of candidates) {
    if (fs.existsSync(path.join(ROOT_DIR, rel))) {
      appRelPath = rel;
      break;
    }
  }

  if (!appRelPath) {
    console.log('  [跳过] 未找到 src/App.jsx，请手动挂载 <AdminAuthManager />。');
    return;
  }

  const fullPath = path.join(ROOT_DIR, appRelPath);
  let content = fs.readFileSync(fullPath, 'utf8');

  if (content.includes('AdminAuthManager')) {
    console.log('  [跳过] ' + appRelPath + ' 已挂载 AdminAuthManager。');
    return;
  }

  backupFile(fullPath);

  const importLine = "import AdminAuthManager from './components/auth/AdminAuthManager';";
  content = addImportIfMissing(content, importLine, 'AdminAuthManager');

  if (content.includes('<PasswordRecoveryListener />')) {
    content = content.replace(
      '<PasswordRecoveryListener />',
      '<PasswordRecoveryListener />\n      <AdminAuthManager />'
    );
  } else {
    const fragmentEndRegex = /(<\/>\s*\)\s*;?\s*\})(\s*(?:export\s+default\s+[A-Za-z0-9_]+\s*;?\s*)?)$/;
    const returnEndRegex = /(<\/[A-Za-z0-9_.]*>\s*\)\s*;?\s*\})(\s*(?:export\s+default\s+[A-Za-z0-9_]+\s*;?\s*)?)$/;

    if (fragmentEndRegex.test(content)) {
      content = content.replace(fragmentEndRegex, '      <AdminAuthManager />\n    $1$2');
    } else if (returnEndRegex.test(content)) {
      content = content.replace(returnEndRegex, '      <AdminAuthManager />\n    $1$2');
    } else {
      console.log('  [提示] ' + appRelPath + ' 结构较特殊，请手动在 JSX 根节点内添加 <AdminAuthManager />。');
    }
  }

  fs.writeFileSync(fullPath, content, 'utf8');
  console.log('  [更新] ' + appRelPath + '（已挂载全局 AdminAuthManager）');
}

// ============================================================
// 7. 改造登录表单：在「忘记密码？」同行另一侧添加管理员登录按钮
// ============================================================

function patchLoginModalForAdmin() {
  const allFiles = walkFiles(SRC_DIR, ['.jsx', '.tsx', '.js']);
  const triggerFullPath = path.join(ROOT_DIR, 'src/components/auth/AdminLoginTrigger.jsx');
  let patchedCount = 0;

  for (const file of allFiles) {
    const normalized = file.replace(/\\/g, '/');
    if (
      normalized.includes('AdminLoginTrigger') ||
      normalized.includes('AdminLoginModal') ||
      normalized.includes('ForgotPasswordModal') ||
      normalized.includes('/services/')
    ) {
      continue;
    }

    let content = fs.readFileSync(file, 'utf8');
    if (!content.includes('open-forgot-password')) {
      continue;
    }

    const relPath = path.relative(ROOT_DIR, file).replace(/\\/g, '/');
    if (content.includes('AdminLoginTrigger')) {
      console.log('  [跳过] ' + relPath + ' 已包含管理员登录入口。');
      patchedCount++;
      continue;
    }

    const forgotRowRegex =
      /(<div\s+className=["'][^"']*flex[^"']*justify-end[^"']*["'][^>]*>)([\s\S]*?open-forgot-password[\s\S]*?<\/button>\s*<\/div>)/;

    if (!forgotRowRegex.test(content)) {
      console.log('  [提示] 在 ' + relPath + ' 中找到了 open-forgot-password，但容器格式非默认，请手动放置 <AdminLoginTrigger />。');
      continue;
    }

    backupFile(file);

    const importRelPath = getRelativeImport(relPath, triggerFullPath);
    const importLine = "import AdminLoginTrigger from '" + importRelPath + "';";
    content = addImportIfMissing(content, importLine, 'AdminLoginTrigger');

    const triggerJSX =
      '<AdminLoginTrigger lang={typeof lang !== \'undefined\' ? lang : typeof language !== \'undefined\' ? language : typeof isEn !== \'undefined\' ? (isEn ? \'en\' : \'zh\') : undefined} />';

    content = content.replace(forgotRowRegex, (_match, openDiv, rest) => {
      const updatedDiv = openDiv.replace('justify-end', 'items-center justify-between gap-2');
      return updatedDiv + '\n                ' + triggerJSX + rest;
    });

    fs.writeFileSync(file, content, 'utf8');
    console.log('  [更新] ' + relPath + '（已在「忘记密码？」同行另一侧注入管理员登录入口）');
    patchedCount++;
  }

  if (patchedCount === 0) {
    console.log('  [提示] 未找到包含 open-forgot-password 的登录组件，请先运行 patch-forgot-password.js 或手动添加 <AdminLoginTrigger />。');
  }
}

// ============================================================
// 8. 自动隐藏现有的审核入口按钮（仅在管理员登录后显示）
// ============================================================

function patchHideAdminReviewEntry() {
  const allFiles = walkFiles(SRC_DIR, ['.jsx', '.tsx', '.js']);
  const adminOnlyFullPath = path.join(ROOT_DIR, 'src/components/auth/AdminOnly.jsx');
  let wrappedCount = 0;

  // 仅针对单个完整 <button>...</button> 的内容判断是否属于管理员审核入口
  const adminButtonKeywordRegex =
    /(setShowAdminReview|setAdminReviewOpen|setIsAdminReviewOpen|openAdminReview|showAdminReview|AdminReview|审核工作台|审核入口|审核管理|管理员审核|审核后台|资质审核)/;

  for (const file of allFiles) {
    const normalized = file.replace(/\\/g, '/');
    if (
      normalized.includes('AdminReviewModal') ||
      normalized.includes('AdminLoginModal') ||
      normalized.includes('GuideVerificationModal') ||
      normalized.includes('AdminOnly') ||
      normalized.includes('/services/')
    ) {
      continue;
    }

    const content = fs.readFileSync(file, 'utf8');
    const buttons = findBalancedButtons(content);
    const targets = buttons.filter((btn) => adminButtonKeywordRegex.test(btn.markup));

    if (targets.length === 0) {
      continue;
    }

    const relPath = path.relative(ROOT_DIR, file).replace(/\\/g, '/');
    backupFile(file);

    // 从后往前替换，避免字符索引偏移
    let updatedContent = content;
    for (let idx = targets.length - 1; idx >= 0; idx--) {
      const btn = targets[idx];
      updatedContent =
        updatedContent.slice(0, btn.start) +
        '<AdminOnly>' +
        btn.markup +
        '</AdminOnly>' +
        updatedContent.slice(btn.end);
    }

    const importRelPath = getRelativeImport(relPath, adminOnlyFullPath);
    const importLine = "import AdminOnly from '" + importRelPath + "';";
    const finalContent = addImportIfMissing(updatedContent, importLine, 'AdminOnly');

    fs.writeFileSync(file, finalContent, 'utf8');
    console.log('  [更新] ' + relPath + '（已精准隐藏 ' + targets.length + ' 处审核入口，仅在管理员登录后显示）');
    wrappedCount++;
  }

  if (wrappedCount === 0) {
    console.log('  [提示] 未自动定位到现有的审核入口按钮。');
    console.log('         你可以直接把页面中的审核入口按钮用 <AdminOnly>...</AdminOnly> 包裹即可隐藏。');
  }
}

// ============================================================
// 主流程执行
// ============================================================

function main() {
  console.log('============================================================');
  console.log('🛡️  开始升级管理员登录入口与审核入口权限隐藏');
  console.log('============================================================');

  try {
    repairPreviousPatchArtifacts();
    const supabaseInfo = detectSupabaseClient();
    console.log('  [探测] 已找到 Supabase 客户端: ' + supabaseInfo.relativePath);

    createAdminAuthService(supabaseInfo);
    createAdminOnlyComponent();
    createAdminLoginTrigger();
    createAdminLoginModal();
    createAdminAuthManager();
    patchAppFile();
    patchLoginModalForAdmin();
    patchHideAdminReviewEntry();

    console.log('============================================================');
    console.log('✅ 管理员登录与审核入口隐藏升级完成！');
    console.log('------------------------------------------------------------');
    console.log('📌 管理员账号配置方式（二选一即可）：');
    console.log('   1. 在 Supabase 的 profiles 表中，将管理员账号的 role 设为 admin（或 is_admin = true）');
    console.log('   2. 或在项目根目录 .env 文件中添加：VITE_ADMIN_EMAILS=你的管理员邮箱@example.com');
    console.log('============================================================');
  } catch (err) {
    console.error('❌ 执行失败：', err.message || err);
    process.exit(1);
  }
}

main();