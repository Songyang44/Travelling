import React, { useState, useMemo } from 'react';
import { Plus, Heart, MessageSquare, Sparkles, Eye, Search } from 'lucide-react';
import { useTranslation } from '../i18n/LanguageContext';
import { filterPostsByKeyword } from '../utils/filters';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import SearchInput from '../components/ui/SearchInput';

export default function ForumView({
  user,
  posts,
  guides,
  viewedPostIds = [],
  onViewPost,
  onOpenPostModal,
  onToggleLike,
  onAddComment,
  onSelectGuide,
  onOpenUserProfile,
  onOpenBecomeGuide,
  onGoToProfile
}) {
  const { t, td } = useTranslation();
  const [keyword, setKeyword] = useState('');
  const isGuide = user?.role === 'guide';

  const filteredPosts = useMemo(
    () => filterPostsByKeyword(posts, keyword),
    [posts, keyword]
  );

  return (
    <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
      <div className="lg:col-span-2 space-y-6">
        <div className="bg-white rounded-3xl p-5 border border-teal-100 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-bold text-lg text-slate-900">{t('forumTitle')}</h2>
              <p className="text-xs text-slate-500 mt-0.5">{t('forumSubtitleClickProfile')}</p>
            </div>
            <Button onClick={onOpenPostModal} className="shrink-0">
              <Plus className="w-4 h-4" />
              <span>{t('btnPostForum')}</span>
            </Button>
          </div>

          {/* 社区帖子关键词搜索框 */}
          <SearchInput
            value={keyword}
            onChange={setKeyword}
            placeholder={t('forumSearchPlaceholder')}
          />
        </div>

        {filteredPosts.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center border border-teal-100">
            <Search className="w-10 h-10 text-teal-300 mx-auto mb-3" />
            <p className="text-slate-600 font-medium mb-3">{keyword && String(keyword).trim() ? t('forumNoMatch', { query: keyword }) : t('emptyPostsTitle')}</p>
            <Button variant="soft" onClick={() => setKeyword('')}>{t('btnClearSearch')}</Button>
          </div>
        ) : (
          filteredPosts.map((post) => {
            const isViewed = viewedPostIds.includes(post.id);
            return (
              <article
                key={post.id}
                onClick={() => onViewPost && onViewPost(post.id)}
                className="bg-white rounded-3xl p-5 sm:p-6 border border-teal-100/90 hover:border-teal-300 shadow-sm space-y-4 transition cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenUserProfile &&
                        onOpenUserProfile({
                          name: post.author_name,
                          avatar_url: post.author_avatar,
                          role: post.author_role,
                          linked_guide_id: post.linked_guide_id,
                          city: post.city
                        });
                    }}
                    className="flex items-center gap-3 min-w-0 group cursor-pointer"
                    title="点击进入 TA 的个人主页并私聊"
                  >
                    <img src={post.author_avatar} alt={post.author_name} className="w-11 h-11 rounded-full object-cover border border-teal-100 group-hover:border-teal-400 shrink-0 transition" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-slate-900 group-hover:text-teal-600 group-hover:underline truncate">
                          {post.author_name}
                        </span>
                        <Badge tone={post.author_role === 'guide' ? 'teal' : 'sky'}>
                          {post.author_role === 'guide' ? t('forumRoleGuide') : t('forumRoleTraveler')}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">{td(post.created_at)} · {td(post.city)} · #{td(post.category)}</p>
                    </div>
                  </div>

                  {post.linked_guide_id && (
                    <Button
                      variant="soft"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        const g = guides.find((item) => item.id === post.linked_guide_id);
                        if (g) onSelectGuide({ guide: g, mode: 'book' });
                      }}
                    >{t('btnBookAuthor')}</Button>
                  )}
                </div>

                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 mb-2">{td(post.title)}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{td(post.content)}</p>
                </div>

                {post.image_url && <img src={post.image_url} alt={td(post.title)} className="w-full h-52 sm:h-64 object-cover rounded-2xl" />}

                <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs text-slate-500">
                  <div className="flex items-center gap-6">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleLike(post.id);
                      }}
                      className={`flex items-center gap-1.5 transition ${post.liked_by_me ? 'text-rose-500 font-bold' : 'hover:text-teal-600'}`}
                    >
                      <Heart className={`w-4 h-4 ${post.liked_by_me ? 'fill-current' : ''}`} />
                      <span>{post.likes_count} {t('forumLikesUnit')}</span>
                    </button>
                    <span className="flex items-center gap-1.5"><MessageSquare className="w-4 h-4" /><span>{post.comments.length} {t('forumCommentsUnit')}</span></span>
                  </div>
                  <span className={`inline-flex items-center gap-1 text-[11px] ${isViewed ? 'text-teal-600 font-medium' : 'text-slate-400'}`}>
                    <Eye className="w-3.5 h-3.5" />
                    <span>{isViewed ? '已记录浏览历史' : '点击阅读'}</span>
                  </span>
                </div>

                {/* 评论区：点击任意评论者名字即可进入 TA 的主页并私聊 */}
                <div className="bg-slate-50/80 rounded-2xl p-3.5 space-y-2.5" onClick={(e) => e.stopPropagation()}>
                  {post.comments.map((c) => (
                    <div key={c.id} className="text-xs leading-relaxed">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenUserProfile &&
                          onOpenUserProfile({
                            name: c.user_name,
                            role: 'traveler',
                            city: post.city
                          })
                        }
                        title="点击进入 TA 的主页并私聊"
                        className="font-bold text-teal-700 hover:text-teal-900 hover:underline cursor-pointer"
                      >
                        {c.user_name}
                      </button>
                      <span className="font-bold text-slate-800">：</span>
                      <span className="text-slate-600">{td(c.content)}</span>
                    </div>
                  ))}
                  <CommentBox onSubmit={(txt) => onAddComment(post.id, txt)} />
                </div>
              </article>
            );
          })
        )}
      </div>

      <div className="space-y-6">
        <div className="bg-white rounded-3xl p-6 border border-teal-100 shadow-sm">
          <h3 className="font-bold text-sm text-slate-900 mb-3 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-teal-500" />
            <span>{t('forumHotTopicsClickSearch')}</span>
          </h3>
          <div className="flex flex-wrap gap-2">
            {['奥克兰', '京都', '日落', '避坑', '私藏路线'].map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setKeyword(tag)}
                className="px-3 py-1.5 rounded-xl bg-sky-50 text-sky-800 text-xs font-medium cursor-pointer hover:bg-teal-50 hover:text-teal-700 transition"
              >
                # {tag}
              </button>
            ))}
          </div>
        </div>
        <div className="bg-gradient-to-br from-teal-50 to-sky-50 rounded-3xl p-6 border border-teal-200/70">
          <h3 className="font-bold text-sm text-slate-900 mb-2">{t('contentCardTitle')}</h3>
          {isGuide ? (
            <>
              <p className="text-xs text-slate-600 leading-relaxed mb-4">
                您已是认证地陪（<span className="font-mono font-bold text-teal-700">{user.guide_code}</span>），发布的本地攻略将自动挂载“预约带玩”名片转化订单。
              </p>
              <Button variant="soft" onClick={onGoToProfile} className="w-full">管理我的地陪主页</Button>
            </>
          ) : (
            <>
              <p className="text-xs text-slate-600 leading-relaxed mb-4">{t('forumContentCardShortDesc')}</p>
              <Button variant="secondary" onClick={onOpenBecomeGuide} className="w-full">{t('forumApplyGuideBtn')}</Button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function CommentBox({ onSubmit }) {
  const { t, td } = useTranslation();
  const [text, setText] = useState('');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        onSubmit(text);
        setText('');
      }}
      className="flex gap-2 pt-1"
    >
      <input
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="写下评论或向地陪提问..."
        className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-teal-500"
      />
      <Button type="submit" size="sm">{t('forumSendBtn')}</Button>
    </form>
  );
}
