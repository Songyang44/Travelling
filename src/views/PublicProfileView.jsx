import React from 'react';
import { ArrowLeft, MapPin, ShieldCheck, Star, Car, MessageSquare, CalendarCheck, FileText } from 'lucide-react';
import { formatCurrency, isGuideSuspended } from '../utils/formatters';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';

/**
 * 他人公开个人主页（点击帖子作者、评论者、悬赏旅客或地陪名字后进入）
 * 支持查看基本资料、发布的帖子，以及一键发起【私聊 TA】或【预约托管】
 */
export default function PublicProfileView({
  profileUser,
  posts = [],
  onBack,
  onStartDirectChat,
  onBookGuide,
  onGoToForum
}) {
  if (!profileUser) return null;

  const isGuide = profileUser.role === 'guide' && profileUser.guideData;
  const guide = profileUser.guideData;
  const suspended = isGuide ? isGuideSuspended(guide) : false;

  const userPosts = posts.filter(
    (p) =>
      p.author_name === profileUser.name ||
      (profileUser.linked_guide_id && p.linked_guide_id === profileUser.linked_guide_id)
  );

  return (
    <section className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-teal-700 bg-white border border-teal-100 px-3.5 py-2 rounded-xl shadow-sm transition"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>返回上一页</span>
      </button>

      {/* TA 的主页名片 */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-teal-100 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4">
            <img
              src={profileUser.avatar_url}
              alt={profileUser.name}
              className="w-20 h-20 rounded-2xl object-cover border-2 border-teal-100 shadow-sm shrink-0 bg-teal-50"
            />
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{profileUser.name}</h1>
                <Badge tone={isGuide ? 'teal' : 'sky'}>
                  {isGuide ? '认证兼职地陪' : '自由行旅客'}
                </Badge>
                {isGuide && (
                  <Badge tone={suspended ? 'rose' : 'amber'}>
                    <Star className="w-3 h-3 fill-current" />
                    <span>{guide.rating.toFixed(1)} ({guide.review_count}条评价)</span>
                  </Badge>
                )}
              </div>
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-sky-500" />
                <span>{profileUser.city}</span>
                {isGuide && guide.is_verified && (
                  <span className="inline-flex items-center gap-1 text-teal-600 font-medium ml-2">
                    <ShieldCheck className="w-3.5 h-3.5" /> 实名资质已认证
                  </span>
                )}
              </p>
              {profileUser.tagline && (
                <p className="text-xs text-teal-700 font-medium">{profileUser.tagline}</p>
              )}
            </div>
          </div>

          {/* 核心交互：私聊 TA + 如果是地陪还可直接预约 */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              variant={isGuide ? 'soft' : 'primary'}
              size="lg"
              onClick={() => onStartDirectChat(profileUser)}
            >
              <MessageSquare className="w-4 h-4" />
              <span>私聊 TA</span>
            </Button>

            {isGuide && (
              <Button
                disabled={suspended}
                size="lg"
                onClick={() => onBookGuide({ guide, mode: 'book' })}
              >
                <CalendarCheck className="w-4 h-4" />
                <span>{suspended ? '低分暂停接单' : `预约托管 (${formatCurrency(guide.daily_rate, '')}/天)`}</span>
              </Button>
            )}
          </div>
        </div>

        <div className="mt-6 pt-5 border-t border-slate-100 space-y-4">
          <div>
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">个人简介</h3>
            <p className="text-sm text-slate-600 leading-relaxed">{profileUser.bio}</p>
          </div>

          {isGuide && (
            <div className="flex flex-wrap gap-2">
              <Badge tone={guide.has_car ? 'emerald' : 'sky'}>
                <Car className="w-3.5 h-3.5" />
                <span>{guide.has_car ? guide.vehicle_model : '公共交通/徒步向导'}</span>
              </Badge>
              <Badge tone="slate">语言：{guide.languages.join(' / ')}</Badge>
              {guide.tags.map((tag) => (
                <Badge key={tag} tone="teal">{tag}</Badge>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* TA 发布的社区内容 */}
      <div className="bg-white rounded-3xl p-6 sm:p-7 border border-teal-100 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <FileText className="w-4 h-4 text-teal-500" />
            <span>TA 发布的社区攻略与动态</span>
          </h2>
          <Badge tone="slate">{userPosts.length} 篇</Badge>
        </div>

        {userPosts.length === 0 ? (
          <p className="text-center text-xs text-slate-400 py-10">TA 还没有发布过社区帖子，可以直接点击上方「私聊 TA」交流旅行想法~</p>
        ) : (
          <div className="space-y-3">
            {userPosts.map((post) => (
              <div
                key={post.id}
                onClick={onGoToForum}
                className="p-4 rounded-2xl border border-teal-100 hover:border-teal-300 bg-slate-50/40 hover:bg-sky-50/40 transition cursor-pointer flex flex-col sm:flex-row gap-4"
              >
                {post.image_url && (
                  <img src={post.image_url} alt={post.title} className="w-full sm:w-32 h-28 sm:h-24 object-cover rounded-xl shrink-0" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <Badge tone="teal">{post.city}</Badge>
                    <span className="text-[11px] text-slate-400">#{post.category} · {post.created_at}</span>
                  </div>
                  <h3 className="font-bold text-sm text-slate-900 mb-1">{post.title}</h3>
                  <p className="text-xs text-slate-600 line-clamp-2">{post.content}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
