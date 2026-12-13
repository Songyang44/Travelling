import React, { useState } from 'react';
import { Compass, UserCheck, ShieldCheck, KeyRound, CheckCircle2, Copy, AlertCircle, Database } from 'lucide-react';
import { CITY_OPTIONS } from '../../constants/options';
import { isSupabaseConfigured } from '../../config/supabase';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import { InputField, SelectField } from '../ui/FormField';

import { useTranslation } from '../../i18n/LanguageContext';

import AdminLoginTrigger from '../auth/AdminLoginTrigger';
export default function AuthModal({ onLogin, onRegister, onFinishRegister, onClose }) {
  const { t, td } = useTranslation();
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [role, setRole] = useState('traveler'); // 'traveler' | 'guide'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('traveler@travelcompanion.demo');
  const [password, setPassword] = useState('123456');
  const [guideCode, setGuideCode] = useState('');
  const [city, setCity] = useState('奥克兰');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [registeredGuideInfo, setRegisteredGuideInfo] = useState(null);
  const [copied, setCopied] = useState(false);

  const handleSelectRole = (nextRole) => {
    setRole(nextRole);
    setErrorMsg('');
    if (authMode === 'login' && !isSupabaseConfigured) {
      if (nextRole === 'guide') {
        setEmail('guide@travelcompanion.demo');
        setGuideCode('GD-2026-0101');
      } else {
        setEmail('traveler@travelcompanion.demo');
        setGuideCode('');
      }
    } else if (authMode === 'login') {
      setGuideCode('');
    }
  };

  const handleSwitchMode = (nextMode) => {
    setAuthMode(nextMode);
    setErrorMsg('');
    setRegisteredGuideInfo(null);
    if (nextMode === 'register') {
      setName('');
      setEmail('');
      setPassword('');
    } else {
      handleSelectRole(role);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      if (authMode === 'login') {
        await onLogin({ email, password, role, guideCode });
      } else {
        const createdUser = await onRegister({ email, password, name, role, city });
        if (createdUser.role === 'guide') {
          setRegisteredGuideInfo(createdUser);
        } else if (createdUser.needsEmailConfirm) {
          setAuthMode('login');
          setErrorMsg('注册成功！请先前往您的邮箱点击确认链接，然后在此输入密码登录。');
        } else {
          onFinishRegister();
        }
      }
    } catch (err) {
      setErrorMsg(err?.message || '操作失败，请检查输入信息');
    } finally {
      setSubmitting(false);
    }
  };

  if (registeredGuideInfo) {
    return (
      <Modal
        title="兼职地陪注册成功！"
        subtitle="请务必保存您的全站唯一地陪编号，用于后续登录验证"
        maxWidth="max-w-md"
        onClose={onFinishRegister}
      >
        <div className="text-center space-y-5 py-2">
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div className="p-4 rounded-2xl bg-gradient-to-br from-teal-50 to-sky-50 border border-teal-200">
            <p className="text-xs text-slate-500 mb-1">您的专属唯一地陪编号</p>
            <div className="flex items-center justify-center gap-2">
              <span className="text-2xl font-mono font-bold tracking-wider text-teal-700">
                {registeredGuideInfo.guide_code}
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(registeredGuideInfo.guide_code);
                  setCopied(true);
                }}
                className="p-1.5 rounded-lg bg-white hover:bg-teal-100 text-teal-700 border border-teal-200 transition"
                title="复制地陪编号"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
            {copied && <p className="text-[11px] text-emerald-600 mt-1 font-medium">已复制到剪贴板！</p>}
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            以后每次以地陪身份登录时，除了输入邮箱和密码外，<strong>必须输入此唯一地陪编号</strong>进行身份关联校验。
          </p>

          <Button size="lg" className="w-full" onClick={onFinishRegister}>
            进入我的地陪主页
          </Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal maxWidth="max-w-md" onClose={onClose}>
      <div className="text-center -mt-2 mb-4">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-400 to-sky-500 text-white flex items-center justify-center mx-auto mb-3 shadow-md shadow-teal-500/20">
          <Compass className="w-6 h-6" />
        </div>
        <h3 className="text-xl font-bold text-slate-900">
          {authMode === 'login' ? t('authLoginTitle') : '注册 带玩 新账号'}
        </h3>
        <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600">
          <Database className={`w-3 h-3 ${isSupabaseConfigured ? 'text-emerald-500' : 'text-amber-500'}`} />
          <span>
            {isSupabaseConfigured
              ? t('authSupabaseLive')
              : t('authDemoMode')}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-2xl mb-4">
        <button
          type="button"
          onClick={() => handleSwitchMode('login')}
          className={`py-2 rounded-xl text-xs font-bold transition ${
            authMode === 'login' ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
          }`}
        >{t('authTabLogin')}</button>
        <button
          type="button"
          onClick={() => handleSwitchMode('register')}
          className={`py-2 rounded-xl text-xs font-bold transition ${
            authMode === 'register' ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
          }`}
        >{t('authTabRegister')}</button>
      </div>

      <div className="grid grid-cols-2 gap-2.5 mb-4">
        <button
          type="button"
          onClick={() => handleSelectRole('traveler')}
          className={`p-3 rounded-2xl border text-left transition ${
            role === 'traveler' ? 'bg-sky-50 border-sky-400 text-sky-900 shadow-sm' : 'bg-white border-slate-200 text-slate-600'
          }`}
        >
          <UserCheck className={`w-4 h-4 mb-1 ${role === 'traveler' ? 'text-sky-600' : 'text-slate-400'}`} />
          <div className="text-xs font-bold">{t('roleTraveler')}</div>
          <div className="text-[10px] opacity-75">{t('authRoleTravelerDesc')}</div>
        </button>

        <button
          type="button"
          onClick={() => handleSelectRole('guide')}
          className={`p-3 rounded-2xl border text-left transition ${
            role === 'guide' ? 'bg-teal-50 border-teal-400 text-teal-900 shadow-sm' : 'bg-white border-slate-200 text-slate-600'
          }`}
        >
          <ShieldCheck className={`w-4 h-4 mb-1 ${role === 'guide' ? 'text-teal-600' : 'text-slate-400'}`} />
          <div className="text-xs font-bold">{t('roleGuide')}</div>
          <div className="text-[10px] opacity-75">{t('authRoleGuideDesc')}</div>
        </button>
      </div>

      {errorMsg && (
        <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-600 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {authMode === 'register' && (
          <>
            <InputField
              label={role === 'guide' ? '地陪对外称呼' : '旅客昵称'}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={role === 'guide' ? '例如：Leo 林同学' : '例如：旅行小达人'}
            />
            <SelectField
              label={role === 'guide' ? '常驻服务城市' : '常驻城市'}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              options={CITY_OPTIONS}
            />
          </>
        )}

        <InputField
          label="邮箱地址"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="请输入邮箱账号"
        />

        <InputField
          label="登录密码"
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={t('authPasswordPlaceholder')}
        />
              <div className="flex items-center justify-between gap-2 mt-1.5">
                <AdminLoginTrigger lang={typeof lang !== 'undefined' ? lang : typeof language !== 'undefined' ? language : typeof isEn !== 'undefined' ? (isEn ? 'en' : 'zh') : undefined} />
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('open-forgot-password', { detail: { email: typeof email === 'string' ? email : '' } }))}
                  className="text-xs font-medium text-emerald-600 hover:text-emerald-700 hover:underline transition-colors"
                >
                  忘记密码？
                </button>
              </div>

        {authMode === 'login' && role === 'guide' && (
          <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
              <KeyRound className="w-3.5 h-3.5 text-amber-600" />
              <span>专属地陪编号（必填校验）*</span>
            </label>
            <input
              type="text"
              required
              value={guideCode}
              onChange={(e) => setGuideCode(e.target.value.toUpperCase())}
              placeholder={t('authGuideCodePlaceholder')}
              className="w-full bg-white border border-amber-300 rounded-xl px-3 py-2 text-sm font-mono uppercase focus:outline-none focus:border-teal-500"
            />
          </div>
        )}

        {authMode === 'register' && role === 'guide' && (
          <div className="p-3 rounded-2xl bg-teal-50/70 border border-teal-200 text-[11px] text-teal-800">
            注册地陪账号后，系统将自动为您生成并绑定全站唯一的 <strong>地陪编号 (GD-2026-XXXX)</strong>。
          </div>
        )}

        <Button type="submit" size="lg" disabled={submitting} className="w-full mt-1">
          {submitting
            ? t('authSubmitting')
            : authMode === 'login'
            ? role === 'guide'
              ? '核验地陪编号并登录'
              : t('authSubmitLogin')
            : role === 'guide'
            ? '注册并生成唯一地陪编号'
            : '完成注册'}
        </Button>
      </form>
    </Modal>
  );
}
