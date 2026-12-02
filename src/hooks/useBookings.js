import { useState } from 'react';
import { bookingService } from '../services/bookingService';
import { INITIAL_DB } from '../services/mockData';

export function useBookings(notify, onGuideUpdated) {
  const [bookings, setBookings] = useState([...INITIAL_DB.bookings]);

  const createBooking = async (bookingData) => {
    const created = await bookingService.create(bookingData);
    setBookings((prev) => [created, ...prev]);
    notify(`预约成功！$${created.total_amount} 已存入平台资金托管账户。`, 'success');
    return created;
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

  return { bookings, createBooking, rateOrder };
}
