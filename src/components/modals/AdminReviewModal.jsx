import React, { useState, useEffect } from 'react';
import {
  X,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  Languages,
  UserCheck,
  RefreshCw,
  ExternalLink
} from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';
import {
  fetchAllApplicationsForAdmin,
  reviewGuideApplication
} from '../../services/verificationService';

export default function AdminReviewModal({ onClose, onGuideApproved, notify }) {
  const { t, td } = useTranslation();
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('pending_review');
  const [selectedId, setSelectedId] = useState(null);
  const [reviewNote, setReviewNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [previewImage, setPreviewImage] = useState('');

  const loadList = async () => {
    setLoading(true);
    try {
      const data = await fetchAllApplicationsForAdmin();
      setApps(data);
      if (data.length > 0 && !selectedId) {
        setSelectedId(data[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadList();
  }, []);

  const filteredApps = apps.filter((a) =>
    filterStatus === 'all' ? true : a.status === filterStatus
  );
  const activeApp =
    filteredApps.find((a) => a.id === selectedId) || filteredApps[0] || null;

  const handleDecision = async (decision) => {
    if (!activeApp) return;
    if (decision === 'rejected' && !reviewNote.trim()) {
      if (notify) notify(t('adminRejectReasonRequired'), 'warning');
      return;
    }
    setSubmitting(true);
    try {
      const result = await reviewGuideApplication({
        application: activeApp,
        decision,
        reviewNote: reviewNote.trim()
      });

      if (decision === 'approved') {
        if (notify) {
          notify(
            t('adminApprovedToast', { name: activeApp.full_name, code: result.guideCode || '' }),
            'success'
          );
        }
        if (result.createdGuide && typeof onGuideApproved === 'function') {
          onGuideApproved(result.createdGuide);
        }
      } else {
        if (notify) notify(t('adminRejectedToast', { name: activeApp.full_name }), 'info');
      }
      setReviewNote('');
      await loadList();
    } catch (err) {
      if (notify) notify(err?.message || '审批失败', 'warning');
    } finally {
      setSubmitting(false);
    }
  };

  const pendingCount = apps.filter((a) => a.status === 'pending_review').length;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-3xl max-w-5xl w-full h-[88vh] flex flex-col overflow-hidden shadow-2xl border border-teal-100">
        {/* 顶栏 */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-gradient-to-r from-slate-900 to-teal-900 text-white">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-teal-300" />
            </div>
            <div>
              <h3 className="font-bold text-base">{t('adminWorkbenchTitle')}</h3>
              <p className="text-[11px] text-teal-200/90">{t('adminWorkbenchSubtitle')}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadList}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 状态筛选条 */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200/70 flex flex-wrap items-center gap-2 text-xs">
          {[
            { id: 'pending_review', label: t('adminTabPending') + ' (' + pendingCount + ')' },
            { id: 'approved', label: t('adminTabApproved') },
            { id: 'rejected', label: t('adminTabRejected') },
            { id: 'all', label: t('adminTabAll') }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilterStatus(tab.id)}
              className={
                'px-3.5 py-1.5 rounded-xl font-semibold transition ' +
                (filterStatus === tab.id
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:border-teal-300')
              }
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* 左右分栏审核区 */}
        <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
          {/* 左侧申请列表 */}
          <div className="md:w-72 border-b md:border-b-0 md:border-r border-slate-100 overflow-y-auto p-3 space-y-2 shrink-0 bg-slate-50/40">
            {loading ? (
              <p className="text-center text-xs text-slate-400 py-10">{t('adminLoadingList')}</p>
            ) : filteredApps.length === 0 ? (
              <p className="text-center text-xs text-slate-400 py-10">{t('adminEmptyList')}</p>
            ) : (
              filteredApps.map((app) => (
                <button
                  key={app.id}
                  onClick={() => setSelectedId(app.id)}
                  className={
                    'w-full text-left p-3.5 rounded-2xl border transition ' +
                    (activeApp?.id === app.id
                      ? 'bg-white border-teal-400 shadow-sm'
                      : 'bg-white/70 border-slate-200/70 hover:border-teal-200')
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-slate-900 truncate">{app.full_name}</span>
                    <span
                      className={
                        'px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ' +
                        (app.status === 'pending_review'
                          ? 'bg-amber-100 text-amber-800'
                          : app.status === 'approved'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-rose-100 text-rose-700')
                      }
                    >
                      {app.status === 'pending_review'
                        ? t('kycStatusPending')
                        : app.status === 'approved'
                        ? t('adminTabApproved')
                        : t('adminTabRejected')}
                    </span>
                  </div>
                 <p className="text-[11px] text-slate-500 mt-1">
                    {td(app.country)} · {td(app.city)} | ${app.daily_rate}/day
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5 font-mono truncate">{app.id}</p>
                </button>
              ))
            )}
          </div>

          {/* 右侧三证同屏审核详情 */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
            {!activeApp ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                {t('adminSelectOneHint')}
              </div>
            ) : (
              <>
                {/* 申请人概要 */}
                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200/80 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="text-slate-400 block">{t('kycFieldFullName')}</span>
                    <strong className="text-slate-900">{activeApp.full_name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">{t('kycIdNumberLabel')}</span>
                    <strong className="font-mono text-slate-900">{activeApp.id_number}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">{t('kycResidencyLabel')}</span>
                    <strong className="text-slate-800">{activeApp.residency_status}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">{t('kycFieldLanguages')}</span>
                    <strong className="text-teal-700">
                      {(activeApp.languages || []).map((l) => td(l)).join(' / ')}
                    </strong>
                  </div>
                </div>

                {/* 三图同屏核验：官方身份证明 + 真人活体抓拍 + 语言资质证明 */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* 1. 官方身份证明 */}
                  <div className="border border-slate-200 rounded-2xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                      <span className="flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-teal-600" />
                        {t('kycIdSectionTitle')} ({activeApp.id_doc_type})
                      </span>
                      {activeApp.id_doc_url && (
                        <button
                          onClick={() => setPreviewImage(activeApp.id_doc_url)}
                          className="text-sky-600 hover:underline flex items-center gap-1 text-[11px]"
                        >
                          <ExternalLink className="w-3 h-3" /> {t('adminZoomBtn')}
                        </button>
                      )}
                    </div>
                    {activeApp.id_doc_url ? (
                      <img
                        src={activeApp.id_doc_url}
                        alt="ID"
                        onClick={() => setPreviewImage(activeApp.id_doc_url)}
                        className="w-full h-44 object-cover rounded-xl cursor-zoom-in border border-slate-100"
                      />
                    ) : (
                      <div className="h-44 rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                        No Preview
                      </div>
                    )}
                  </div>

                  {/* 2. 真人验证自拍 + 指令比对 */}
                  <div className="border border-slate-200 rounded-2xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                      <span className="flex items-center gap-1.5">
                        <UserCheck className="w-4 h-4 text-emerald-600" />
                        {t('kycStep3Title')}
                      </span>
                      {activeApp.liveness_selfie_url && (
                        <button
                          onClick={() => setPreviewImage(activeApp.liveness_selfie_url)}
                          className="text-sky-600 hover:underline flex items-center gap-1 text-[11px]"
                        >
                          <ExternalLink className="w-3 h-3" /> {t('adminZoomBtn')}
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] bg-amber-50 border border-amber-200/80 text-amber-900 rounded-lg px-2.5 py-1.5 font-medium">
                      {t('adminPoseLabel')}: {activeApp.liveness_pose}
                    </p>
                    {activeApp.liveness_selfie_url ? (
                      <img
                        src={activeApp.liveness_selfie_url}
                        alt="Selfie"
                        onClick={() => setPreviewImage(activeApp.liveness_selfie_url)}
                        className="w-full h-36 object-cover rounded-xl cursor-zoom-in border border-slate-100"
                      />
                    ) : (
                      <div className="h-36 rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                        No Preview
                      </div>
                    )}
                  </div>
                </div>

                {/* 3. 语言资质证明列表 */}
                <div className="border border-slate-200 rounded-2xl p-4 space-y-3">
                  <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Languages className="w-4 h-4 text-sky-600" />
                    <span>{t('kycLangSectionTitle')}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(activeApp.language_certs_signed || []).map((cert, i) => (
                      <div
                        key={i}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center gap-3"
                      >
                        {cert.signed_url && !String(cert.file_name).toLowerCase().endsWith('.pdf') ? (
                          <img
                            src={cert.signed_url}
                            alt={cert.language}
                            onClick={() => setPreviewImage(cert.signed_url)}
                            className="w-16 h-16 rounded-lg object-cover border cursor-zoom-in shrink-0"
                          />
                        ) : (
                          <a
                            href={cert.signed_url || '#'}
                            target="_blank"
                            rel="noreferrer"
                            className="w-16 h-16 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center text-xs font-bold shrink-0"
                          >
                            PDF
                          </a>
                        )}
                        <div className="min-w-0 text-xs">
                          <div className="font-bold text-slate-900">{td(cert.language)}</div>
                          <div className="text-slate-600 truncate">{cert.cert_type}</div>
                          <div className="text-[10px] text-slate-400 truncate">{cert.file_name}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 审批操作区 */}
                {activeApp.status === 'pending_review' ? (
                  <div className="bg-teal-50/50 border border-teal-200/80 rounded-2xl p-4 space-y-3">
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        t('adminQuickRejectBlur'),
                        t('adminQuickRejectLang'),
                        t('adminQuickRejectPose')
                      ].map((tpl) => (
                        <button
                          key={tpl}
                          type="button"
                          onClick={() => setReviewNote(tpl)}
                          className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-rose-300 text-[11px] text-slate-600"
                        >
                          {tpl}
                        </button>
                      ))}
                    </div>
                    <textarea
                      rows={2}
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder={t('adminNotePlaceholder')}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs"
                    />
                    <div className="flex flex-wrap items-center justify-end gap-2.5">
                      <button
                        disabled={submitting}
                        onClick={() => handleDecision('rejected')}
                        className="px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 text-xs font-semibold transition flex items-center gap-1.5"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>{t('adminRejectBtn')}</span>
                      </button>
                      <button
                        disabled={submitting}
                        onClick={() => handleDecision('approved')}
                        className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white text-xs font-semibold shadow-md transition flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{t('adminApproveBtn')}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                    <div>
                      <strong>{t('kycStatusLabel')}</strong> {activeApp.status}
                    </div>
                    {activeApp.issued_guide_code && (
                      <div>
                        <strong>Guide Code:</strong>{' '}
                        <span className="font-mono font-bold text-teal-700">
                          {activeApp.issued_guide_code}
                        </span>
                      </div>
                    )}
                    {activeApp.review_note && (
                      <div>
                        <strong>Note:</strong> {activeApp.review_note}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* 点击放大查看原图遮罩 */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage('')}
          className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4 cursor-zoom-out"
        >
          <img
            src={previewImage}
            alt="Zoomed Document"
            className="max-w-full max-h-[90vh] object-contain rounded-2xl shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
