import React, { useState, useEffect } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { LanguageProvider, useTranslation } from './i18n/LanguageContext';
import { NAV_ITEMS } from './constants/options';
import { resolvePublicUser } from './utils/userResolver';

import { guideService } from './services/guideService';
import { bountyService, forumService, wikiService } from './services/communityService';

import { useToast } from './hooks/useToast';
import { useAuth } from './hooks/useAuth';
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
  const [showPostBountyModal, setShowPostBountyModal] = useState(false);
  const [showPostForumModal, setShowPostForumModal] = useState(false);
  const [showOrdersModal, setShowOrdersModal] = useState(false);
  const [showSupabaseDrawer, setShowSupabaseDrawer] = useState(false);
  const [biddingBounty, setBiddingBounty] = useState(null);
  const [chatLogs, setChatLogs] = useState({
    'g-101': [{ sender: 'guide', text: '你好！我是奥克兰地陪陈默，请问预计几号抵达？需要接机或7座车吗？' }],
    'g-102': [{ sender: 'guide', text: '哈喽~ 欢迎来京都！需要预约和服跟拍或怀石料理可以随时告诉我。' }]
  });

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
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // 打开通用私聊弹窗，并自动把对方存入联系人列表
  const handleStartDirectChat = (targetUser) => {
    if (!targetUser) return;
    recordContactUser(targetUser);
    setDirectChatTarget(targetUser);
  };

  // 打开地陪沟通/预约弹窗时，自动将其加入“联系人”列表
  const handleSelectGuide = (payload) => {
    if (payload?.guide?.id) {
      recordContactGuide(payload.guide.id);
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
    user,
    isProfileActive: activeTab === 'profile',
    onAvatarClick: handleAvatarClick,
    onOpenSupabase: () => setShowSupabaseDrawer(true),
    onOpenOrders: () => setShowOrdersModal(true),
    onOpenBecomeGuide: () => setShowBecomeGuideModal(true),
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
            onOpenBecomeGuide={() => setShowBecomeGuideModal(true)}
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
                    onOpenBecomeGuide={() => setShowBecomeGuideModal(true)}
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
                    chatLogs={chatLogs}
                    onStartOrderService={startOrderService}
                    onRateOrder={rateOrder}
                    onSelectGuide={handleSelectGuide}
                    onStartDirectChat={handleStartDirectChat}
                    onOpenUserProfile={handleOpenUserProfile}
                    onGoToForum={() => setActiveTab('forum')}
                    onOpenBecomeGuide={() => setShowBecomeGuideModal(true)}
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
          messages={chatLogs[selectedGuideModal.guide.id] || []}
          onBindBankCard={bindBankCard}
          onRequireLogin={() => {
            setSelectedGuideModal(null);
            setShowAuthModal(true);
          }}
          onSendMessage={(text) => {
            const gid = selectedGuideModal.guide.id;
            recordContactGuide(gid);
            setChatLogs((prev) => ({ ...prev, [gid]: [...(prev[gid] || []), { sender: 'me', text }] }));
            setTimeout(() => {
              setChatLogs((prev) => ({
                ...prev,
                [gid]: [...(prev[gid] || []), { sender: 'guide', text: '收到！这个时间我刚好有空，可以直接点击“预约下单”锁定档期哦~' }]
              }));
            }, 700);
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
        <BecomeGuideModal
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
          targetUser={directChatTarget}
          messages={chatLogs[directChatTarget.id] || []}
          onSendMessage={(text) => {
            const tid = directChatTarget.id;
            recordContactUser(directChatTarget);
            setChatLogs((prev) => ({
              ...prev,
              [tid]: [...(prev[tid] || []), { sender: 'me', text }]
            }));
            setTimeout(() => {
              setChatLogs((prev) => ({
                ...prev,
                [tid]: [
                  ...(prev[tid] || []),
                  {
                    sender: 'other',
                    text: `你好呀！我是 ${directChatTarget.name}，刚收到你的私信，我们可以一起聊聊行程细节~ `
                  }
                ]
              }));
            }, 650);
          }}
          onClose={() => setDirectChatTarget(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AppContent />
    </LanguageProvider>
  );
}
