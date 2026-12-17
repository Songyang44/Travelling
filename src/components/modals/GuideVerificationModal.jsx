import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  ShieldCheck,
  Upload,
  Camera,
  CheckCircle2,
  AlertCircle,
  FileText,
  Languages,
  UserCheck,
  RefreshCw,
  ChevronRight,
  ChevronLeft,
  Clock,
  Lock,
  Trash2
} from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';
import {
  validateUploadFile,
  fileToDataUrl,
  uploadVerificationFile,
  submitGuideApplication,
  fetchMyLatestApplication
} from '../../services/verificationService';

const CITY_COUNTRY_MAP = {
  奥克兰: '新西兰',
  皇后镇: '新西兰',
  京都: '日本',
  雷克雅未克: '冰岛',
  巴黎: '法国'
};

const AVAILABLE_LANGUAGES = ['中文', '英语', '日语', '法语'];

const LIVENESS_POSES = [
  { id: 'peace', key: 'kycPosePeace' },
  { id: 'id_hold', key: 'kycPoseHoldId' },
  { id: 'thumbs_up', key: 'kycPoseThumbsUp' }
];

export default function GuideVerificationModal({ currentUser, onClose, onSubmitted, onSubmit, onRequireLogin }) {
  const { t, td } = useTranslation();

  // 步骤：1 基础资料与收款卡 | 2 官方身份证明与语言资质 | 3 真人验证 | 4 已提交待审核
  const [step, setStep] = useState(1);
  const [existingApp, setExistingApp] = useState(null);
  const [checkingExisting, setCheckingExisting] = useState(true);

  // Step 1 表单状态
  const [fullName, setFullName] = useState(currentUser?.name || '');
  const [city, setCity] = useState(currentUser?.city || '奥克兰');
  const [dailyRate, setDailyRate] = useState(150);
  const [hasCar, setHasCar] = useState(true);
  const [vehicleModel, setVehicleModel] = useState('SUV 5座舒适型 (全险)');
  const [selectedLangs, setSelectedLangs] = useState(['中文', '英语']);
  const [bio, setBio] = useState('');
  const [bankHolder, setBankHolder] = useState(currentUser?.bank_card_holder || currentUser?.name || '');
  const [bankName, setBankName] = useState(currentUser?.bank_name || '');
  const [bankCardNumber, setBankCardNumber] = useState(currentUser?.bank_card_number || '');

  // Step 2 官方身份证明 + 语言资质证明
  const [idDocType, setIdDocType] = useState('passport');
  const [idNumber, setIdNumber] = useState('');
  const [residencyStatus, setResidencyStatus] = useState('海外留学生 (合法签证)');
  const [idFile, setIdFile] = useState(null);
  const [idPreviewUrl, setIdPreviewUrl] = useState('');

  // 语言证明映射：{ [lang]: { certType, file, previewUrl, fileName, isPdf } }
  const [langCerts, setLangCerts] = useState({});

  // Step 3 真人摄像头核验
  const [poseIdx, setPoseIdx] = useState(() => Math.floor(Math.random() * LIVENESS_POSES.length));
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [selfieBlob, setSelfieBlob] = useState(null);
  const [selfiePreviewUrl, setSelfiePreviewUrl] = useState('');
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  // 提交状态
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedApp, setSubmittedApp] = useState(null);

  const currentPoseText = t(LIVENESS_POSES[poseIdx].key);

  // 检查是否已有待审核申请
  useEffect(() => {
    let active = true;
    async function loadExisting() {
      if (currentUser?.id) {
        const latest = await fetchMyLatestApplication(currentUser.id);
        if (active && latest) {
          setExistingApp(latest);
        }
      }
      if (active) setCheckingExisting(false);
    }
    loadExisting();
    return () => {
      active = false;
      stopCamera();
    };
  }, [currentUser?.id]);

  // 安全关闭摄像头
  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  // 开启浏览器前置摄像头
  const startCamera = async () => {
    setCameraError('');
    setFormError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(t('kycCameraUnsupported'));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 80);
    } catch (err) {
      setCameraError(t('kycCameraDenied'));
    }
  };

  // 实时抓拍当前帧作为真人验证照
  const captureSelfie = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const w = video.videoWidth || 640;
    const h = video.videoHeight || 480;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    // 水平镜像矫正
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, w, h);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        setSelfieBlob(blob);
        setSelfiePreviewUrl(canvas.toDataURL('image/jpeg', 0.88));
        stopCamera();
      },
      'image/jpeg',
      0.88
    );
  };

  // 无摄像头降级：手动选择真人自拍照
  const handleFallbackSelfieUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateUploadFile(file, false);
    if (!check.ok) {
      setFormError(check.error);
      return;
    }
    setFormError('');
    setSelfieBlob(file);
    setSelfiePreviewUrl(await fileToDataUrl(file));
  };

  // 上传官方身份证明
  const handleIdFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateUploadFile(file, false);
    if (!check.ok) {
      setFormError(check.error);
      return;
    }
    setFormError('');
    setIdFile(file);
    setIdPreviewUrl(await fileToDataUrl(file));
  };

  // 切换勾选语言
  const toggleLanguage = (lang) => {
    setSelectedLangs((prev) =>
      prev.includes(lang) ? (prev.length > 1 ? prev.filter((l) => l !== lang) : prev) : [...prev, lang]
    );
  };

  // 上传单门语言资质证明
  const handleLangCertFile = async (lang, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateUploadFile(file, true);
    if (!check.ok) {
      setFormError(check.error);
      return;
    }
    setFormError('');
    const isPdf = file.type === 'application/pdf';
    const previewUrl = isPdf ? '' : await fileToDataUrl(file);
    setLangCerts((prev) => ({
      ...prev,
      [lang]: {
        certType: prev[lang]?.certType || t('kycLangCertDefaultType'),
        file,
        fileName: file.name,
        previewUrl,
        isPdf
      }
    }));
  };

  const handleLangCertTypeChange = (lang, certType) => {
    setLangCerts((prev) => ({
      ...prev,
      [lang]: { ...(prev[lang] || {}), certType }
    }));
  };

  // 步骤校验
  const goNextStep = () => {
    setFormError('');
    if (step === 1) {
      if (!fullName.trim()) return setFormError(t('kycErrNameRequired'));
      if (!bio.trim() || bio.trim().length < 10) return setFormError(t('kycErrBioRequired'));
      const digits = String(bankCardNumber || '').replace(/[^0-9]/g, '');
      if (!bankHolder.trim() || !bankName.trim() || digits.length < 12) {
        return setFormError(t('kycErrBankRequired'));
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      if (!idNumber.trim()) return setFormError(t('kycErrIdNumRequired'));
      if (!idFile) return setFormError(t('kycErrIdFileRequired'));
      const missingLang = selectedLangs.find((lang) => !langCerts[lang]?.file);
      if (missingLang) {
        return setFormError(t('kycErrLangCertRequired', { lang: td(missingLang) }));
      }
      setStep(3);
    }
  };

  // 提交审核申请
  const handleFinalSubmit = async () => {
    setFormError('');
    if (!selfieBlob) {
      setFormError(t('kycErrSelfieRequired'));
      return;
    }

    setIsSubmitting(true);
    try {
      const uid = currentUser?.id || 'guest-' + Date.now();
      const uploadedId = await uploadVerificationFile(idFile, uid, 'id_doc', 'jpg');
      const uploadedSelfie = await uploadVerificationFile(selfieBlob, uid, 'liveness_selfie', 'jpg');

      const uploadedCerts = [];
      for (const lang of selectedLangs) {
        const entry = langCerts[lang];
        const uploaded = await uploadVerificationFile(entry.file, uid, 'lang_cert', 'jpg');
        uploadedCerts.push({
          language: lang,
          cert_type: entry.certType || t('kycLangCertDefaultType'),
          file_path: uploaded.path,
          file_name: uploaded.fileName
        });
      }

      const digits = String(bankCardNumber || '').replace(/[^0-9]/g, '');
      const payload = {
        user_id: uid,
        applicant_email: currentUser?.email || '',
        full_name: fullName.trim(),
        city,
        country: CITY_COUNTRY_MAP[city] || '海外',
        daily_rate: Number(dailyRate) || 150,
        has_car: hasCar,
        vehicle_model: hasCar ? vehicleModel.trim() : '公共交通/徒步向导',
        languages: selectedLangs,
        tags: hasCar ? ['司机兼导游', '资深吃货'] : ['摄影达人', '资深吃货'],
        bio: bio.trim(),
        id_doc_type: idDocType,
        id_number: idNumber.trim(),
        residency_status: residencyStatus,
        id_doc_path: uploadedId.path,
        language_certs: uploadedCerts,
        liveness_pose: currentPoseText,
        liveness_selfie_path: uploadedSelfie.path,
        bank_name: bankName.trim(),
        bank_card_holder: bankHolder.trim(),
        bank_card_last4: digits.slice(-4)
      };

      const { application } = await submitGuideApplication(payload);
      setSubmittedApp(application);
      setStep(4);
      if (typeof onSubmitted === 'function') {
        onSubmitted(application);
      }
    } catch (err) {
      setFormError(err?.message || t('kycSubmitFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-teal-100 flex flex-col">
        {/* 顶部标题与步骤条 */}
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-md px-5 sm:px-7 pt-5 pb-4 border-b border-slate-100">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-700 text-[11px] font-bold mb-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{t('kycBadgeManualReview')}</span>
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-slate-900">{t('kycModalTitle')}</h3>
            </div>
            <button
              onClick={() => {
                stopCamera();
                onClose();
              }}
              className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {currentUser && step <= 3 && !existingApp && (
            <div className="grid grid-cols-3 gap-2 mt-4">
              {[
                { num: 1, label: t('kycStep1Title') },
                { num: 2, label: t('kycStep2Title') },
                { num: 3, label: t('kycStep3Title') }
              ].map((s) => (
                <div
                  key={s.num}
                  className={
                    'flex items-center gap-2 px-2.5 py-2 rounded-xl border text-xs font-semibold transition ' +
                    (step === s.num
                      ? 'bg-teal-50 border-teal-300 text-teal-800'
                      : step > s.num
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-700'
                      : 'bg-slate-50 border-slate-200/70 text-slate-400')
                  }
                >
                  <span
                    className={
                      'w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ' +
                      (step >= s.num ? 'bg-teal-600 text-white' : 'bg-slate-200 text-slate-500')
                    }
                  >
                    {step > s.num ? '✓' : s.num}
                  </span>
                  <span className="truncate">{s.label}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 主体区域 */}
        <div className="p-5 sm:p-7 space-y-5 flex-1">
          {!currentUser ? (
            <div className="py-10 text-center space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-teal-50 border border-teal-200 text-teal-600 flex items-center justify-center mx-auto">
                <Lock className="w-8 h-8" />
              </div>
              <h4 className="text-lg font-bold text-slate-900">{t('kycLoginGateTitle')}</h4>
              <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                {t('kycLoginGateDesc')}
              </p>
              <button
                type="button"
                onClick={() => (typeof onRequireLogin === 'function' ? onRequireLogin() : onClose())}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-sky-500 hover:from-teal-600 hover:to-sky-600 text-white text-xs font-semibold shadow-md transition"
              >
                {t('kycGoLoginBtn')}
              </button>
            </div>
          ) : checkingExisting ? (
            <div className="py-12 text-center text-xs text-slate-400">{t('kycCheckingStatus')}</div>
          ) : existingApp && existingApp.status === 'pending_review' && step !== 4 ? (
            /* 已有审核中申请状态卡片 */
            <div className="text-center py-6 space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
                <Clock className="w-8 h-8" />
              </div>
              <h4 className="text-lg font-bold text-slate-900">{t('kycPendingTitle')}</h4>
              <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                {t('kycPendingDesc')}
              </p>
              <div className="bg-slate-50 rounded-2xl p-4 text-left text-xs space-y-1.5 max-w-md mx-auto border border-slate-200">
                <div>
                  <span className="text-slate-400">{t('kycAppIdLabel')}</span>
                  <span className="font-mono font-semibold text-slate-700 ml-1">{existingApp.id}</span>
                </div>
                <div>
                  <span className="text-slate-400">{t('kycStatusLabel')}</span>
                  <span className="ml-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">
                    {t('kycStatusPending')}
                  </span>
                </div>
              </div>
              <button
                onClick={onClose}
                className="px-6 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
              >
                {t('modalCloseBtn')}
              </button>
            </div>
          ) : (
            <>
              {/* 如果上次被驳回，顶部提示驳回原因 */}
              {existingApp && existingApp.status === 'rejected' && step === 1 && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">{t('kycRejectedNoticeTitle')}</p>
                    <p className="mt-0.5">{existingApp.review_note || t('kycRejectedDefaultReason')}</p>
                  </div>
                </div>
              )}

              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* ==================== STEP 1: 基础信息 & 语言选择 & 收款银行卡 ==================== */}
              {step === 1 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t('kycFieldFullName')} *
                      </label>
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={t('kycPlaceholderName')}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-teal-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t('kycFieldCity')} *
                      </label>
                      <select
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-teal-500"
                      >
                        <option value="奥克兰">{t('optCityAuckland')}</option>
                        <option value="皇后镇">{t('optCityQueenstown')}</option>
                        <option value="京都">{t('optCityKyoto')}</option>
                        <option value="雷克雅未克">{t('optCityReykjavik')}</option>
                        <option value="巴黎">{t('optCityParis')}</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t('kycFieldDailyRate')} *
                      </label>
                      <input
                        type="number"
                        min={30}
                        value={dailyRate}
                        onChange={(e) => setDailyRate(e.target.value)}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t('kycFieldHasCar')} *
                      </label>
                      <select
                        value={String(hasCar)}
                        onChange={(e) => setHasCar(e.target.value === 'true')}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                      >
                        <option value="true">{t('kycOptHasCar')}</option>
                        <option value="false">{t('kycOptNoCar')}</option>
                      </select>
                    </div>
                  </div>

                  {hasCar && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t('kycFieldVehicle')}
                      </label>
                      <input
                        type="text"
                        value={vehicleModel}
                        onChange={(e) => setVehicleModel(e.target.value)}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                      />
                    </div>
                  )}

                  {/* 勾选沟通语言（将决定 Step 2 需要上传哪些语言证明） */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {t('kycFieldLanguages')} *
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {AVAILABLE_LANGUAGES.map((lang) => {
                        const checked = selectedLangs.includes(lang);
                        return (
                          <button
                            type="button"
                            key={lang}
                            onClick={() => toggleLanguage(lang)}
                            className={
                              'px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition ' +
                              (checked
                                ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                                : 'bg-white text-slate-600 border-slate-200 hover:border-teal-300')
                            }
                          >
                            {checked ? '✓ ' : '+ '}
                            {td(lang)}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">{t('kycLangSelectHint')}</p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {t('kycFieldBio')} *
                    </label>
                    <textarea
                      rows={3}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder={t('kycPlaceholderBio')}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-teal-500"
                    />
                  </div>

                  {/* 收款银行卡 */}
                  <div className="bg-sky-50/60 border border-sky-200/70 rounded-2xl p-4 space-y-3">
                    <div className="text-xs font-bold text-slate-800">{t('kycBankSectionTitle')}</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={bankHolder}
                        onChange={(e) => setBankHolder(e.target.value)}
                        placeholder={t('profileCardHolder')}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        placeholder={t('profileBankName')}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs"
                      />
                    </div>
                    <input
                      type="text"
                      value={bankCardNumber}
                      onChange={(e) => setBankCardNumber(e.target.value)}
                      placeholder={t('profileCardNumber')}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono"
                    />
                  </div>
                </div>
              )}

              {/* ==================== STEP 2: 官方身份证明 + 语言资质证明上传 ==================== */}
              {step === 2 && (
                <div className="space-y-5">
                  <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 text-xs text-emerald-900 flex items-start gap-2">
                    <Lock className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                    <span>{t('kycPrivacyBanner')}</span>
                  </div>

                  {/* 2A. 官方身份证明 */}
                  <div className="border border-slate-200 rounded-2xl p-4 space-y-3.5">
                    <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                      <FileText className="w-4 h-4 text-teal-600" />
                      <span>{t('kycIdSectionTitle')}</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          {t('kycIdTypeLabel')} *
                        </label>
                        <select
                          value={idDocType}
                          onChange={(e) => setIdDocType(e.target.value)}
                          className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
                        >
                          <option value="passport">{t('kycDocPassport')}</option>
                          <option value="national_id">{t('kycDocNationalId')}</option>
                          <option value="driver_license">{t('kycDocDriverLicense')}</option>
                          <option value="residence_permit">{t('kycDocResidencePermit')}</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          {t('kycIdNumberLabel')} *
                        </label>
                        <input
                          type="text"
                          value={idNumber}
                          onChange={(e) => setIdNumber(e.target.value)}
                          placeholder={t('kycIdNumberPlaceholder')}
                          className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t('kycResidencyLabel')} *
                      </label>
                      <select
                        value={residencyStatus}
                        onChange={(e) => setResidencyStatus(e.target.value)}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
                      >
                        <option value="海外留学生 (合法签证)">{t('kycResidencyStudent')}</option>
                        <option value="当地永久居民 / 公民">{t('kycResidencyPR')}</option>
                        <option value="当地工作签证 (Work Visa)">{t('kycResidencyWork')}</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        {t('kycUploadIdPhotoLabel')} *
                      </label>
                      {idPreviewUrl ? (
                        <div className="relative rounded-2xl overflow-hidden border border-teal-200 bg-slate-50">
                          <img
                            src={idPreviewUrl}
                            alt="ID Proof"
                            className="w-full max-h-48 object-contain bg-slate-100"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setIdFile(null);
                              setIdPreviewUrl('');
                            }}
                            className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-slate-900/75 text-white text-[11px] flex items-center gap-1 hover:bg-rose-600"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>{t('kycReuploadBtn')}</span>
                          </button>
                        </div>
                      ) : (
                        <label className="flex flex-col items-center justify-center border-2 border-dashed border-teal-200 hover:border-teal-400 bg-teal-50/30 rounded-2xl p-5 cursor-pointer transition">
                          <Upload className="w-6 h-6 text-teal-600 mb-1.5" />
                          <span className="text-xs font-semibold text-slate-700">
                            {t('kycClickToUploadId')}
                          </span>
                          <span className="text-[11px] text-slate-400 mt-0.5">{t('kycUploadImgLimit')}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={handleIdFileChange}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>
                  </div>

                  {/* 2B. 对应语言资质证明上传 */}
                  <div className="border border-slate-200 rounded-2xl p-4 space-y-3.5">
                    <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                      <Languages className="w-4 h-4 text-sky-600" />
                      <span>{t('kycLangSectionTitle')}</span>
                    </div>
                    <p className="text-xs text-slate-500">{t('kycLangSectionDesc')}</p>

                    <div className="space-y-3">
                      {selectedLangs.map((lang) => {
                        const cert = langCerts[lang];
                        return (
                          <div
                            key={lang}
                            className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                                <span className="w-2 h-2 rounded-full bg-teal-500"></span>
                                {td(lang)}
                              </span>
                              <input
                                type="text"
                                value={cert?.certType || ''}
                                onChange={(e) => handleLangCertTypeChange(lang, e.target.value)}
                                placeholder={t('kycLangCertTypePlaceholder')}
                                className="sm:w-64 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                              />
                            </div>

                            {cert?.file ? (
                              <div className="flex items-center justify-between gap-3 bg-white border border-teal-200 rounded-xl p-2.5">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {cert.previewUrl ? (
                                    <img
                                      src={cert.previewUrl}
                                      alt={lang}
                                      className="w-12 h-12 rounded-lg object-cover border shrink-0"
                                    />
                                  ) : (
                                    <div className="w-12 h-12 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center text-[10px] font-bold shrink-0">
                                      PDF
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-slate-800 truncate">
                                      {cert.fileName}
                                    </p>
                                    <p className="text-[11px] text-emerald-600">{t('kycFileReady')}</p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLangCerts((prev) => {
                                      const copy = { ...prev };
                                      delete copy[lang];
                                      return copy;
                                    })
                                  }
                                  className="text-xs text-rose-600 hover:underline shrink-0"
                                >
                                  {t('kycRemoveBtn')}
                                </button>
                              </div>
                            ) : (
                              <label className="flex items-center justify-center gap-2 border border-dashed border-sky-300 hover:border-teal-500 bg-white rounded-xl py-2.5 px-3 cursor-pointer text-xs font-medium text-sky-700 transition">
                                <Upload className="w-4 h-4" />
                                <span>{t('kycUploadLangCertBtn', { lang: td(lang) })}</span>
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp,application/pdf"
                                  onChange={(e) => handleLangCertFile(lang, e)}
                                  className="hidden"
                                />
                              </label>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* ==================== STEP 3: 真人活体自拍验证 ==================== */}
              {step === 3 && (
                <div className="space-y-4">
                  <div className="bg-gradient-to-r from-teal-50 to-sky-50 border border-teal-200/80 rounded-2xl p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-teal-900 flex items-center gap-1.5">
                        <UserCheck className="w-4 h-4 text-teal-600" />
                        <span>{t('kycPoseChallengeTitle')}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setPoseIdx((prev) => (prev + 1) % LIVENESS_POSES.length)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:text-teal-700"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>{t('kycChangePoseBtn')}</span>
                      </button>
                    </div>
                    <p className="text-sm font-bold text-slate-900 bg-white/90 rounded-xl px-3.5 py-2.5 border border-teal-100">
                      {currentPoseText}
                    </p>
                  </div>

                  {cameraError && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                      {cameraError}
                    </div>
                  )}

                  {/* 摄像头实时预览 / 抓拍结果 */}
                  <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-950 relative min-h-[260px] flex items-center justify-center">
                    {selfiePreviewUrl ? (
                      <div className="w-full relative">
                        <img
                          src={selfiePreviewUrl}
                          alt="Live Verification Selfie"
                          className="w-full max-h-72 object-contain mx-auto"
                        />
                        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelfieBlob(null);
                              setSelfiePreviewUrl('');
                              startCamera();
                            }}
                            className="px-4 py-2 rounded-xl bg-white/95 text-slate-800 text-xs font-semibold shadow-md"
                          >
                            {t('kycRetakeBtn')}
                          </button>
                        </div>
                      </div>
                    ) : cameraActive ? (
                      <div className="w-full relative">
                        <video
                          ref={videoRef}
                          autoPlay
                          playsInline
                          muted
                          className="w-full max-h-72 object-cover -scale-x-100"
                        />
                        {/* 椭圆形人脸对齐引导框 */}
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                          <div className="w-40 h-52 rounded-full border-2 border-dashed border-teal-300/90 shadow-[0_0_0_9999px_rgba(15,23,42,0.35)]"></div>
                        </div>
                        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-2">
                          <button
                            type="button"
                            onClick={captureSelfie}
                            className="px-5 py-2.5 rounded-full bg-teal-500 hover:bg-teal-600 text-white text-xs font-bold shadow-lg flex items-center gap-1.5"
                          >
                            <Camera className="w-4 h-4" />
                            <span>{t('kycCaptureNowBtn')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={stopCamera}
                            className="px-3.5 py-2.5 rounded-full bg-slate-800/80 text-white text-xs font-semibold"
                          >
                            {t('btnCancel')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="p-8 text-center space-y-4">
                        <div className="w-14 h-14 rounded-2xl bg-teal-500/20 text-teal-300 flex items-center justify-center mx-auto">
                          <Camera className="w-7 h-7" />
                        </div>
                        <p className="text-xs text-slate-300 max-w-xs mx-auto leading-relaxed">
                          {t('kycCameraReadyHint')}
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-2.5">
                          <button
                            type="button"
                            onClick={startCamera}
                            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-sky-500 text-white text-xs font-semibold shadow-md flex items-center gap-1.5"
                          >
                            <Camera className="w-4 h-4" />
                            <span>{t('kycOpenCameraBtn')}</span>
                          </button>
                          <label className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-medium cursor-pointer transition flex items-center gap-1.5">
                            <Upload className="w-3.5 h-3.5" />
                            <span>{t('kycUploadSelfieFallback')}</span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              capture="user"
                              onChange={handleFallbackSelfieUpload}
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>
                    )}
                    <canvas ref={canvasRef} className="hidden" />
                  </div>
                </div>
              )}

              {/* ==================== STEP 4: 提交成功，进入人工审核队列 ==================== */}
              {step === 4 && (
                <div className="py-6 text-center space-y-4">
                  <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-9 h-9" />
                  </div>
                  <h4 className="text-xl font-bold text-slate-900">{t('kycSubmittedTitle')}</h4>
                  <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                    {t('kycSubmittedDesc')}
                  </p>
                  {submittedApp && (
                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs text-left max-w-md mx-auto space-y-1.5">
                      <div>
                        <span className="text-slate-400">{t('kycAppIdLabel')}</span>
                        <span className="font-mono font-bold text-slate-700 ml-1">{submittedApp.id}</span>
                      </div>
                      <div>
                        <span className="text-slate-400">{t('kycStatusLabel')}</span>
                        <span className="ml-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">
                          {t('kycStatusPending')}
                        </span>
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-7 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-sky-500 text-white text-xs font-semibold shadow-md"
                  >
                    {t('kycDoneBtn')}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* 底部步骤导航按钮 */}
        {currentUser && !checkingExisting && (!existingApp || existingApp.status === 'rejected') && step <= 3 && (
          <div className="sticky bottom-0 bg-white/95 backdrop-blur-md px-5 sm:px-7 py-4 border-t border-slate-100 flex items-center justify-between gap-3">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setFormError('');
                  setStep(step - 1);
                }}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>{t('kycPrevBtn')}</span>
              </button>
            ) : (
              <div />
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={goNextStep}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-sky-500 hover:from-teal-600 hover:to-sky-600 text-white text-xs font-semibold shadow-md flex items-center gap-1"
              >
                <span>{t('kycNextBtn')}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleFinalSubmit}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-700 hover:to-sky-700 disabled:opacity-60 text-white text-xs font-semibold shadow-md"
              >
                {isSubmitting ? t('kycSubmittingBtn') : t('kycFinalSubmitBtn')}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
