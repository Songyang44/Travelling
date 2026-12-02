import React, { useState } from 'react';
import { User, Briefcase, KeyRound, AlertCircle, CheckCircle2, Copy } from 'lucide-react';
import { CITY_OPTIONS } from '../../constants/options';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import { InputField, SelectField } from '../ui/FormField';

export default function AuthModal({ onLogin, onRegister, onFinishRegister, onClose }) {
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [role, setRole] = useState('traveler');
  const [email, setEmail] = useState('traveler@travelcompanion.demo');
  const [password, setPassword] = useState('123456');
  const [name, setName] = useState('');
  const [city, setCity] = useState('奥克兰');
  const [guideCode, setGuideCode] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // 新注册地陪成功后展示专属编号卡片
  const [issuedGuideUser, setIssuedGuideUser] = useState(null);
  const [copied, setCopied] = useState(false);

  const handleRoleChange = (nextRole) => {
    setRole(nextRole);
    setErrorMsg('');
    if (authMode === 'login') {
      if (nextRole === 'guide') {
        setEmail('guide@travelcompanion.demo');
        setGuideCode('GD-2026-0101');
      } else {
        setEmail('traveler@travelcompanion.demo');
        setGuideCode('');
      }
    }
  };

  const handleModeChange = (nextMode) => {
    setAuthMode(nextMode);
    setErrorMsg('');
    if (nextMode === 'register') {
      setEmail('');
      setName('');
      setGuideCode('');
    } else {
      setEmail(role === 'guide' ? 'guide@travelcompanion.demo' : 'traveler@travelcompanion.demo');
      setGuideCode(role === 'guide' ? 'GD-2026-0101' : '');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      if (authMode === 'login') {
        await onLogin({ email, role, guideCode });
      } else {
        const createdUser = await onRegister({ email, name, role, city });
        if (createdUser?.role === 'guide') {
          setIssuedGuideUser(createdUser);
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

  // 注册为地陪成功后的专属编号颁发提示页
  if (issuedGuideUser) {
    return (
      <Modal
        title="地陪注册成功！"
        subtitle="系统已为您颁发全站唯一的专属地陪编号"
        maxWidth="max-w-md"
        onClose={onFinishRegister}
      >
        <div className="text-center space-y-5 py-2">
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div className="p-4 rounded-2xl bg-gradient-to-br from-teal-50 to-sky-50 border border-teal-200">
            <p className="text-xs text-slate-500 mb-1">您的专属唯一地陪编号（请务必牢记）</p>
            <div className="flex items-center justify-center gap-2">
              <span className="text-2xl font-mono font-bold tracking-wider text-teal-700">
                {issuedGuideUser.guide_code}
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(issuedGuideUser.guide_code);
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

          <p className="text-xs text-slate-600 leading-relaxed">
            今后每次以<strong>认证地陪</strong>身份登录时，都必须输入此编号进行身份核验。您也可以在「我的」主页顶部随时查看该编号。
          </p>

          <Button size="lg" className="w-full" onClick={onFinishRegister}>
            我已记下编号，进入地陪主页
          </Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title={authMode === 'login' ? '登录自由行账号' : '注册自由行新账号'}
      subtitle="已预留 Supabase Auth 与地陪编号唯一校验接口"
      maxWidth="max-w-md"
      onClose={onClose}
    >
      {/* 登录 / 注册 顶部切换栏 */}
      <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-2xl mb-5">
        <button
          type="button"
          onClick={() => handleModeChange('login')}
          className={`py-2 rounded-xl text-xs font-bold transition ${
            authMode === 'login' ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          账号登录
        </button>
        <button
          type="button"
          onClick={() => handleModeChange('register')}
          className={`py-2 rounded-xl text-xs font-bold transition ${
            authMode === 'register' ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          新用户注册
        </button>
      </div>

      {/* 身份选择 */}
      <div className="grid grid-cols-2 gap-3 mb-5">
        <button
          type="button"
          onClick={() => handleRoleChange('traveler')}
          className={`p-3 rounded-2xl border text-left transition ${
            role === 'traveler'
              ? 'bg-sky-50 border-sky-400 text-sky-900 shadow-sm'
              : 'bg-white border-slate-200 text-slate-600 hover:border-teal-200'
          }`}
        >
          <User className="w-4 h-4 text-sky-500 mb-1" />
          <div className="text-xs font-bold">自由行游客</div>
          <div className="text-[11px] text-slate-500 mt-0.5">预约地陪 · 订单评价</div>
        </button>

        <button
          type="button"
          onClick={() => handleRoleChange('guide')}
          className={`p-3 rounded-2xl border text-left transition ${
            role === 'guide'
              ? 'bg-teal-50 border-teal-400 text-teal-900 shadow-sm'
              : 'bg-white border-slate-200 text-slate-600 hover:border-teal-200'
          }`}
        >
          <Briefcase className="w-4 h-4 text-teal-500 mb-1" />
          <div className="text-xs font-bold">认证兼职地陪</div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {authMode === 'login' ? '需凭专属地陪编号登录' : '注册即颁发唯一编号'}
          </div>
        </button>
      </div>

      {errorMsg && (
        <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-600 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {authMode === 'register' && (
          <InputField
            label="您的称呼 / 昵称"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={role === 'guide' ? '例如：Alex 奥克兰地陪' : '例如：旅行小达人'}
          />
        )}

        <InputField
          label="邮箱账号"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="请输入邮箱..."
        />

        <InputField
          label="登录密码"
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="请输入密码..."
        />

        {/* 地陪登录时：强制填写专属地陪编号 */}
        {authMode === 'login' && role === 'guide' && (
          <div className="p-3.5 rounded-2xl bg-teal-50/70 border border-teal-200 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-teal-800">
              <KeyRound className="w-3.5 h-3.5 text-teal-600" />
              <span>专属地陪编号校验 *</span>
            </div>
            <input
              type="text"
              required
              value={guideCode}
              onChange={(e) => setGuideCode(e.target.value)}
              placeholder="请输入地陪编号，如：GD-2026-0101"
              className="w-full bg-white border border-teal-200 rounded-xl px-3 py-2 text-sm font-mono uppercase focus:outline-none focus:border-teal-500"
            />
            <p className="text-[11px] text-teal-700/80">
              演示地陪账号：<code className="bg-white px-1 rounded">guide@travelcompanion.demo</code> / 编号：<code className="bg-white px-1 rounded">GD-2026-0101</code>
            </p>
          </div>
        )}

        {/* 地陪注册时：选择常驻城市并告知编号规则 */}
        {authMode === 'register' && role === 'guide' && (
          <>
            <SelectField
              label="常驻服务城市"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              options={CITY_OPTIONS}
            />
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 leading-relaxed">
              注册为地陪后，系统将自动为您分配一个<strong>全站唯一的地陪编号</strong>，今后登录地陪端必须使用该编号验证身份。
            </div>
          </>
        )}

        <Button type="submit" size="lg" disabled={submitting} className="w-full">
          {submitting
            ? '正在处理...'
            : authMode === 'login'
            ? `登录（${role === 'guide' ? '认证地陪' : '自由行游客'}）`
            : `立即注册（${role === 'guide' ? '颁发唯一地陪编号' : '自由行游客'}）`}
        </Button>
      </form>
    </Modal>
  );
}
