import { useState } from 'react';
import { bookingService } from '../services/bookingService';
import { INITIAL_DB } from '../services/mockData';

export function useBookings(notify, onGuideUpdated) {
  const [bookings, setBookings] = useState([...INITIAL_DB.bookings]);

  const createBooking = async (bookingData) => {
    const created = await bookingService.create(bookingData);
    setBookings((prev) => [created, ...prev]);
    notify(`预约成功！$${created.total_amount} 已从绑定银行卡扣款并存入平台托管账户。`, 'success');
    return created;
  };

  const startOrderService = async (orderId) => {
    const updated = await bookingService.startService(orderId);
    if (updated) {
      setBookings((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
      notify(`订单 ${orderId} 已开始服务，状态变更为【正在进行】！`, 'success');
    }
  };

  const rateOrder = async (orderId, guideId, score) => {
    const { order, guide } = await bookingService.completeAndRate(orderId, guideId, score);
    setBookings((prev) => prev.map((o) => (o.id === orderId ? { ...order } : o)));
    if (onGuideUpdated) onGuideUpdated(guide);

    if (score < 4) {
      notify(`已提交低分评价，该地陪评分更新为 ${guide?.rating}。`, 'warning');
    } else {
      notify(`已确认完成行程！托管资金 $${order?.total_amount} 已结算。`, 'success');
    }
  };

  return { bookings, createBooking, startOrderService, rateOrder };
}
