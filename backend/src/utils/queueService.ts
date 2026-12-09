import type { DbClient } from '../db/database.js';
import { getTodayIstDate } from '../db/seed.js';
import type { QueueHub } from '../ws/queueHub.js';

export interface LiveQueueSnapshot {
  temple_id: number;
  temple_name: string;
  temple_name_ml: string;
  current_token: number;
  currently_serving: string;
  estimated_wait_time: number;
  waiting_count: number;
  checked_in_count: number;
  served_today_count: number;
  updated_at: string;
  recent_tokens: Array<{
    id: number;
    booking_reference: string;
    token_number: number;
    booking_status: string;
    full_name: string;
    category: string;
    start_time: string;
    end_time: string;
  }>;
}

export async function refreshQueueStatus(
  db: DbClient,
  templeId: number,
  queueHub?: QueueHub,
  eventType:
    | 'QUEUE_UPDATED'
    | 'TOKEN_CALLED'
    | 'BOOKING_CREATED'
    | 'BOOKING_CANCELLED'
    | 'BOOKING_CHECKED_IN'
    | 'BOOKING_COMPLETED' = 'QUEUE_UPDATED',
): Promise<LiveQueueSnapshot | null> {
  const today = getTodayIstDate(0);
  const temple = await db.queryOne<{
    id: number;
    temple_name: string;
    temple_name_ml: string;
    avg_service_minutes: number;
  }>(
    'SELECT id, temple_name, temple_name_ml, avg_service_minutes FROM temples WHERE id = ?',
    [templeId],
  );
  if (!temple) return null;

  const counts = await db.queryOne<{
    waiting_count: number;
    checked_in_count: number;
    served_count: number;
  }>(
    `SELECT
       SUM(CASE WHEN booking_status IN ('confirmed', 'checked_in') THEN 1 ELSE 0 END) AS waiting_count,
       SUM(CASE WHEN booking_status = 'checked_in' THEN 1 ELSE 0 END) AS checked_in_count,
       SUM(CASE WHEN booking_status = 'served' THEN 1 ELSE 0 END) AS served_count
     FROM bookings
     WHERE temple_id = ? AND slot_date = ?`,
    [templeId, today],
  );

  const activeServing = await db.queryOne<{
    token_number: number;
    booking_reference: string;
  }>(
    `SELECT token_number, booking_reference
     FROM bookings
     WHERE temple_id = ? AND slot_date = ? AND booking_status = 'serving'
     ORDER BY token_number DESC LIMIT 1`,
    [templeId, today],
  );

  const existingStatus = await db.queryOne<{
    current_token: number;
    currently_serving: string | null;
  }>('SELECT current_token, currently_serving FROM queue_status WHERE temple_id = ?', [templeId]);

  const waitingCount = Number(counts?.waiting_count ?? 0);
  const checkedInCount = Number(counts?.checked_in_count ?? 0);
  const servedCount = Number(counts?.served_count ?? 0);
  const currentToken = activeServing
    ? activeServing.token_number
    : Number(existingStatus?.current_token ?? 0);
  const currentlyServing = activeServing
    ? `Token #${activeServing.token_number}`
    : currentToken > 0
      ? `Token #${currentToken}`
      : existingStatus?.currently_serving || 'Not Started';

  const estimatedWaitTime = waitingCount * Number(temple.avg_service_minutes ?? 3);
  const nowIso = new Date().toISOString();

  if (existingStatus) {
    await db.execute(
      `UPDATE queue_status
       SET current_token = ?, currently_serving = ?, estimated_wait_time = ?, updated_at = ?
       WHERE temple_id = ?`,
      [currentToken, currentlyServing, estimatedWaitTime, nowIso, templeId],
    );
  } else {
    await db.execute(
      `INSERT INTO queue_status (temple_id, current_token, currently_serving, estimated_wait_time, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
      [templeId, currentToken, currentlyServing, estimatedWaitTime, nowIso],
    );
  }

  const recentTokens = await db.query<{
    id: number;
    booking_reference: string;
    token_number: number;
    booking_status: string;
    full_name: string;
    category: string;
    start_time: string;
    end_time: string;
  }>(
    `SELECT b.id, b.booking_reference, b.token_number, b.booking_status,
            u.full_name, s.category, s.start_time, s.end_time
     FROM bookings b
     JOIN users u ON u.id = b.user_id
     JOIN queue_slots s ON s.id = b.slot_id
     WHERE b.temple_id = ? AND b.slot_date = ?
       AND b.booking_status IN ('serving', 'checked_in', 'confirmed')
     ORDER BY
       CASE b.booking_status
         WHEN 'serving' THEN 0
         WHEN 'checked_in' THEN 1
         ELSE 2
       END,
       b.token_number ASC
     LIMIT 20`,
    [templeId, today],
  );

  const snapshot: LiveQueueSnapshot = {
    temple_id: templeId,
    temple_name: temple.temple_name,
    temple_name_ml: temple.temple_name_ml,
    current_token: currentToken,
    currently_serving: currentlyServing,
    estimated_wait_time: estimatedWaitTime,
    waiting_count: waitingCount,
    checked_in_count: checkedInCount,
    served_today_count: servedCount,
    updated_at: nowIso,
    recent_tokens: recentTokens,
  };

  if (queueHub) {
    queueHub.broadcast({
      type: eventType,
      templeId,
      payload: snapshot as unknown as Record<string, unknown>,
    });
  }

  return snapshot;
}
