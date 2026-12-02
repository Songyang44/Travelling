/**
 * 格式化货币显示
 */
export const formatCurrency = (amount, currency = 'USD') => {
  return `$${Number(amount || 0).toLocaleString()} ${currency}`;
};

/**
 * 信用体系核心算法：根据新评价重新计算地陪均分，并判断是否触发低于 4.0 分暂停接单机制
 */
export const calculateGuideRating = (currentRating, reviewCount, newScore) => {
  const nextCount = reviewCount + 1;
  const rawAvg = (currentRating * reviewCount + newScore) / nextCount;
  const nextRating = Math.round(rawAvg * 10) / 10;
  const isSuspended = nextRating < 4.0;

  return {
    rating: nextRating,
    review_count: nextCount,
    status: isSuspended ? 'suspended_low_rating' : 'active',
    isSuspended
  };
};

/**
 * 判断地陪是否处于低分限制状态
 */
export const isGuideSuspended = (guide) => {
  return guide.rating < 4.0 || guide.status === 'suspended_low_rating';
};
