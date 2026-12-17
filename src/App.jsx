import React, { useState, useEffect } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { LanguageProvider, useTranslation } from './i18n/LanguageContext';
import { NAV_ITEMS } from './constants/options';
import { resolvePublicUser } from './utils/userResolver';

import { guideService } from './services/guideService';
import { bountyService, forumService, wikiService } from './services/communityService';
import { getChatPeerId } from './services/chatService';

import { useToast } from './hooks/useToast';
import { useAuth } from './hooks/useAuth';
import { useChat } from './hooks/useChat';
import { useGuides } from './hooks/useGuides';
import { useBookings } from './hooks/useBookings';
import { useCommunity } from './hooks/useCommunity';

import Navbar from './components/layout/Navbar';
import Sidebar from './components/layout/Sidebar';
import UtilityBar from './components/layout/UtilityBar';
import MobileBottomNav from './components/layout/MobileBottomNav';

import GuidesView from './views/GuidesView';
import BountiesView from './views/BountiesView';
import ForumView from './views/ForumView';
import WikiView from './views/WikiView';
import ProfileView from './views/ProfileView';
import PublicProfileView from './views/PublicProfileView';

import { GuideInteractionModal, BecomeGuideModal } from './components/modals/GuideModals';
import { PostBountyModal, SubmitBidModal } from './components/modals/BountyModals';
import { PostForumModal, OrdersEscrowModal, SupabaseInspectorDrawer } from './components/modals/OtherModals';
import AuthModal from './components/modals/AuthModal';
import DirectChatModal from './components/modals/DirectChatModal';

import GuideVerificationModal from './components/modals/GuideVerificationModal';
import AdminReviewModal from './components/modals/AdminReviewModal';

import PasswordRecoveryListener from './components/auth/PasswordRecoveryListener';

import AdminAuthManager from './components/auth/AdminAuthManager';
import AdminOnly from './components/auth/AdminOnly';
function AppContent() {
  const { t } = useTranslation();

  // 布局与导航状态
  const [navLayout, setNavLayout] = useState('top');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState('guides'); // 'guides' | 'bounties' | 'forum' | 'wiki' | 'profile' | 'public_profile'
  const [previousTab, setPreviousTab] = useState('forum');
  const [publicProfileUser, setPublicProfileUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [destinations, setDestinations] = useState([]);

  // 自定义业务 Hooks
  const { toasts, notify } = useToast();
  const {
    user,
    login,
    register,
    logout,
    viewedPostIds,
    recordPostView,
    contactedGuideIds,
    contactedTravelers,
    recordContactGuide,
    recordContactUser,
    withdrawBalance,
    bindBankCard,
    upgradeToGuide,
    updateUserProfile
  } = useAuth(notify);

  const {
    guides,
    setGuides,
    filters,
    updateFilter,
    resetFilters,
    filteredGuides,
    syncUpdatedGuide
  } = useGuides(notify);
  const { bookings, createBooking, startOrderService, rateOrder } = useBookings(notify, syncUpdatedGuide);
  const {
    bounties,
    setBounties,
    posts,
    setPosts,
    publishBounty,
    submitBid,
    publishPost,
    togglePostLike,
    addPostComment
  } = useCommunity(notify);

  // 弹窗与聊天状态
  const [selectedGuideModal, setSelectedGuideModal] = useState(null);
  const [directChatTarget, setDirectChatTarget] = useState(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showBecomeGuideModal, setShowBecomeGuideModal] = useState(false);
  const handleOpenBecomeGuide = () => {
    if (!user) {
      notify(t('loginRequiredForGuide'), 'warning');
      setShowAuthModal(true);
      return;
    }
    setShowBecomeGuideModal(true);
  };
  const [showAdminReviewModal, setShowAdminReviewModal] = useState(false);
  const [showPostBountyModal, setShowPostBountyModal] = useState(false);
  const [showPostForumModal, setShowPostForumModal] = useState(false);
  const [showOrdersModal, setShowOrdersModal] = useState(false);
  const [showSupabaseDrawer, setShowSupabaseDrawer] = useState(false);
  const [biddingBounty, setBiddingBounty] = useState(null);

  // 当前正在打开的聊天对象 UID（用于自动已读，避免弹窗打开时还弹未读提醒）
  const activeChatPeerId = directChatTarget
    ? getChatPeerId(directChatTarget)
    : selectedGuideModal?.mode === 'chat'
    ? getChatPeerId(selectedGuideModal.guide)
    : null;

  // Supabase Realtime 实时聊天 Hook
  const {
    messagesByPeer,
    realtimeContacts,
    unreadCounts,
    totalUnread,
    connectionStatus,
    sendMessage,
    markAsRead
  } = useChat(user, activeChatPeerId, notify);

  // 点击右上角头像：未登录弹出登录框，已登录进入“我的”个人主页
  const handleAvatarClick = () => {
    if (!user) {
      setShowAuthModal(true);
    } else {
      setActiveTab('profile');
    }
  };

  // 点击任意用户名（评论者/帖子作者/悬赏旅客/地陪）进入 TA 的公开个人主页
  const handleOpenUserProfile = (userRef) => {
    const resolved = resolvePublicUser(userRef, guides);
    if (!resolved) return;
    if (activeTab !== 'public_profile') {
      setPreviousTab(activeTab);
    }
    setPublicProfileUser(resolved);
    setActiveTab('public_profile');
  };

  // 打开通用私聊弹窗，并自动把对方存入联系人列表 + 清除未读红点
  const handleStartDirectChat = (targetUser) => {
    if (!targetUser) return;
    recordContactUser(targetUser);
    markAsRead(getChatPeerId(targetUser));
    setDirectChatTarget(targetUser);
  };

  // 打开地陪沟通/预约弹窗时，自动将其加入“联系人”列表 + 清除未读红点
  const handleSelectGuide = (payload) => {
    if (payload?.guide?.id) {
      recordContactGuide(payload.guide.id);
      if (payload.mode === 'chat') {
        markAsRead(getChatPeerId(payload.guide));
      }
    }
    setSelectedGuideModal(payload);
  };

  // 初始化并行加载各领域服务数据
  useEffect(() => {
    let mounted = true;
    async function bootstrap() {
      setIsLoading(true);
      try {
        const [gData, bData, pData, dData] = await Promise.all([
          guideService.getAll(),
          bountyService.getAll(),
          forumService.getAll(),
          wikiService.getAll()
        ]);
        if (mounted) {
          setGuides(gData);
          setBounties(bData);
          setPosts(pData);
          setDestinations(dData);
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    }
    bootstrap();
    return () => {
      mounted = false;
    };
  }, []);

  const visibleBookingsCount =
    user?.role === 'guide'
      ? bookings.filter((o) => o.guide_id === user.linked_guide_id).length
      : bookings.filter((o) => !user || !o.traveler_id || o.traveler_id === user.id).length;

  const utilityProps = {
    navLayout,
    setNavLayout,
    bookingsCount: visibleBookingsCount,
    unreadCount: totalUnread,
    user,
    isProfileActive: activeTab === 'profile',
    onAvatarClick: handleAvatarClick,
    onOpenSupabase: () => setShowSupabaseDrawer(true),
    onOpenOrders: () => setShowOrdersModal(true),
    onOpenBecomeGuide: handleOpenBecomeGuide,
    onNotify: notify
  };

  const currentTabTitle =
    activeTab === 'profile'
      ? t('navProfile')
      : activeTab === 'public_profile'
      ? `${publicProfileUser?.name || '用户'} 的主页`
      : t(NAV_ITEMS.find((i) => i.id === activeTab)?.labelKey || 'navGuides');

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50/60 via-sky-50/50 to-white text-slate-800 flex flex-col">
      {/* 全局 Toast 提示 */}
      <div className="fixed top-20 right-4 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-lg bg-white border text-xs font-medium text-slate-800 max-w-sm ${
              toast.type === 'warning' ? 'border-amber-300 bg-amber-50' : 'border-emerald-300 bg-emerald-50'
            }`}
          >
            {toast.type === 'warning' ? (
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        ))}
      </div>

      {/* 顶部导航模式 */}
      {navLayout === 'top' && (
        <Navbar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          utilityProps={utilityProps}
        />
      )}

      <div className="flex-1 flex">
        {/* 侧边栏导航模式（桌面/平板） */}
        {navLayout === 'sidebar' && (
          <Sidebar
            user={user}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            collapsed={sidebarCollapsed}
            setCollapsed={setSidebarCollapsed}
            onOpenBecomeGuide={handleOpenBecomeGuide}
            onGoToProfile={() => setActiveTab('profile')}
          />
        )}

        <div className="flex-1 min-w-0 flex flex-col">
          {navLayout === 'sidebar' && (
            <div className="sticky top-0 z-20 h-16 bg-white/85 backdrop-blur-md border-b border-teal-100/80 px-3 sm:px-8 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-700 whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-teal-400"></span>
                <span>{currentTabTitle}</span>
              </div>
              <UtilityBar {...utilityProps} />
            </div>
          )}

          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 lg:pb-10">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-24 text-teal-600">
                <div className="w-10 h-10 border-4 border-teal-200 border-t-teal-500 rounded-full animate-spin mb-3"></div>
                <p className="text-xs font-medium text-slate-500">正在加载模块化服务数据...</p>
              </div>
            ) : (
              <>
                {activeTab === 'guides' && (
                  <GuidesView
                    guides={filteredGuides}
                    filters={filters}
                    updateFilter={updateFilter}
                    resetFilters={resetFilters}
                    onSelectGuide={handleSelectGuide}
                    onOpenUserProfile={handleOpenUserProfile}
                    onGoToBounties={() => setActiveTab('bounties')}
                  />
                )}
                {activeTab === 'bounties' && (
                  <BountiesView
                    bounties={bounties}
                    onOpenPostBounty={() => setShowPostBountyModal(true)}
                    onOpenBidModal={setBiddingBounty}
                    onOpenUserProfile={handleOpenUserProfile}
                  />
                )}
                {activeTab === 'forum' && (
                  <ForumView
                    user={user}
                    posts={posts}
                    guides={guides}
                    viewedPostIds={viewedPostIds}
                    onViewPost={recordPostView}
                    onOpenPostModal={() => setShowPostForumModal(true)}
                    onToggleLike={togglePostLike}
                    onAddComment={addPostComment}
                    onSelectGuide={handleSelectGuide}
                    onOpenUserProfile={handleOpenUserProfile}
                    onOpenBecomeGuide={handleOpenBecomeGuide}
                    onGoToProfile={() => setActiveTab('profile')}
                  />
                )}
                {activeTab === 'wiki' && (
                  <WikiView
                    destinations={destinations}
                    guides={guides}
                    onExploreCityGuides={(city) => {
                      updateFilter('city', city);
                      setActiveTab('guides');
                    }}
                  />
                )}
                {activeTab === 'profile' && user && (
                  <ProfileView
                    user={user}
                    bookings={bookings}
                    posts={posts}
                    guides={guides}
                    viewedPostIds={viewedPostIds}
                    contactedGuideIds={contactedGuideIds}
                    contactedTravelers={contactedTravelers}
                    realtimeContacts={realtimeContacts}
                    unreadCounts={unreadCounts}
                    totalUnread={totalUnread}
                    chatLogs={messagesByPeer}
                    onStartOrderService={startOrderService}
                    onRateOrder={rateOrder}
                    onSelectGuide={handleSelectGuide}
                    onStartDirectChat={handleStartDirectChat}
                    onOpenUserProfile={handleOpenUserProfile}
                    onGoToForum={() => setActiveTab('forum')}
                    onOpenBecomeGuide={handleOpenBecomeGuide}
                    onBindBankCard={bindBankCard}
                    onWithdraw={withdrawBalance}
                    onUpdateProfile={(updates) => updateUserProfile(updates, syncUpdatedGuide)}
                    onLogout={async () => {
                      await logout();
                      setActiveTab('guides');
                    }}
                  />
                )}
                {activeTab === 'public_profile' && publicProfileUser && (
                  <PublicProfileView
                    profileUser={publicProfileUser}
                    posts={posts}
                    onBack={() => setActiveTab(previousTab || 'forum')}
                    onStartDirectChat={handleStartDirectChat}
                    onBookGuide={handleSelectGuide}
                    onGoToForum={() => setActiveTab('forum')}
                  />
                )}
              </>
            )}
          </main>
        </div>
      </div>

      {/* 移动端响应式底部导航栏 */}
      <MobileBottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        user={user}
        onAvatarClick={handleAvatarClick}
      />

      {/* 业务弹窗集合 */}
      {showAuthModal && (
        <AuthModal
          onLogin={async (credentials) => {
            await login(credentials);
            setShowAuthModal(false);
            setActiveTab('profile');
          }}
          onRegister={(payload) =>
            register(payload, (createdGuide) => {
              setGuides((prev) => [createdGuide, ...prev]);
            })
          }
          onFinishRegister={() => {
            setShowAuthModal(false);
            setActiveTab('profile');
          }}
          onClose={() => setShowAuthModal(false)}
        />
      )}

      {selectedGuideModal && (
        <GuideInteractionModal
          user={user}
          guide={selectedGuideModal.guide}
          initialMode={selectedGuideModal.mode}
          messages={messagesByPeer[getChatPeerId(selectedGuideModal.guide)] || []}
          connectionStatus={connectionStatus}
          onBindBankCard={bindBankCard}
          onRequireLogin={() => {
            setSelectedGuideModal(null);
            setShowAuthModal(true);
          }}
          onSendMessage={async (text) => {
            recordContactGuide(selectedGuideModal.guide.id);
            await sendMessage(selectedGuideModal.guide, text);
          }}
          onConfirmBooking={async (data) => {
            await createBooking({
              ...data,
              traveler_id: user?.id || 'u-traveler-01',
              traveler_name: user?.name || '自由行旅客'
            });
            setSelectedGuideModal(null);
          }}
          onClose={() => setSelectedGuideModal(null)}
        />
      )}

      {showBecomeGuideModal && (
        <GuideVerificationModal onSubmitted={() => notify(t('kycSubmittedTitle'), 'success')}
          user={user}
          onRequireLogin={() => {
            setShowBecomeGuideModal(false);
            setShowAuthModal(true);
          }}
          onUpgradeToGuide={(payload) =>
            upgradeToGuide(payload, (createdGuide) => {
              setGuides((prev) => [createdGuide, ...prev]);
            })
          }
          onFinishUpgrade={() => {
            setShowBecomeGuideModal(false);
            setActiveTab('profile');
          }}
          onClose={() => setShowBecomeGuideModal(false)}
        />
      )}

      {showPostBountyModal && (
        <PostBountyModal
          onSubmit={async (data) => {
            await publishBounty(data);
            setShowPostBountyModal(false);
          }}
          onClose={() => setShowPostBountyModal(false)}
        />
      )}

      {biddingBounty && (
        <SubmitBidModal
          bounty={biddingBounty}
          onSubmit={async (data) => {
            await submitBid(biddingBounty.id, data);
            setBiddingBounty(null);
          }}
          onClose={() => setBiddingBounty(null)}
        />
      )}

      {showPostForumModal && (
        <PostForumModal
          onSubmit={async (data) => {
            await publishPost(data);
            setShowPostForumModal(false);
          }}
          onClose={() => setShowPostForumModal(false)}
        />
      )}

      {showOrdersModal && (
        <OrdersEscrowModal
          user={user}
          bookings={bookings}
          onRateOrder={rateOrder}
          onClose={() => setShowOrdersModal(false)}
        />
      )}

      {showSupabaseDrawer && (
        <SupabaseInspectorDrawer onClose={() => setShowSupabaseDrawer(false)} />
      )}

      {directChatTarget && (
        <DirectChatModal
          user={user}
          targetUser={directChatTarget}
          messages={messagesByPeer[getChatPeerId(directChatTarget)] || []}
          connectionStatus={connectionStatus}
          onRequireLogin={() => {
            setDirectChatTarget(null);
            setShowAuthModal(true);
          }}
          onSendMessage={async (text) => {
            recordContactUser(directChatTarget);
            await sendMessage(directChatTarget, text);
          }}
          onClose={() => setDirectChatTarget(null)}
        />
      )}
    
{/* === TRIPPAL_KYC_ADMIN_START === */}
        {((null && (null.role === 'admin' || String(null.email || '').toLowerCase().includes('admin'))) || !import.meta.env.VITE_SUPABASE_URL) && (
          <AdminOnly><button
            onClick={() => setShowAdminReviewModal(true)}
            className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-slate-900 hover:bg-teal-700 text-white text-xs font-semibold shadow-xl border border-teal-400/30 transition"
            title={t('adminWorkbenchTitle')}
          >
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></span>
            <span>{t('adminFloatBtn')}</span>
          </button></AdminOnly>
        )}
        {showAdminReviewModal && (
          <AdminReviewModal
            onGuideApproved={(g) => setGuides((prev) => [g, ...prev])}
            notify={notify}
            onClose={() => setShowAdminReviewModal(false)}
          />
        )}
        {/* === TRIPPAL_KYC_ADMIN_END === */}
      </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AppContent />
          <PasswordRecoveryListener />
      <AdminAuthManager />
    </LanguageProvider>
  );
}
