export type CheerDatabase = {
  prepare(sql: string): { bind(...params: unknown[]): { all<T>(): Promise<{ results: T[] }>; run(): Promise<unknown> } };
};

export function daysUntil(date: string, now = Date.now()) {
  return Math.max(0, Math.ceil((new Date(`${date}T23:59:59`).getTime() - now) / 86400000));
}

export async function runDailyCheer(db: CheerDatabase, now = Date.now()) {
  const settings = await db.prepare("SELECT user_id, rest_day FROM notification_settings WHERE enabled = 1").bind().all<{ user_id: number; rest_day: number }>();
  for (const setting of settings.results ?? []) {
    if (setting.rest_day) continue;
    const event = await db.prepare("SELECT event_date FROM events WHERE user_id = ? AND event_date >= date('now') ORDER BY event_date ASC LIMIT 1").bind(setting.user_id).all<{ event_date: string }>();
    const body = event.results?.[0] ? `あと${daysUntil(event.results[0].event_date, now)}日、推しに会うために今日も一歩。` : "今日も自分を大切に。推し活の準備は、休むことからでも大丈夫。";
    await db.prepare("INSERT INTO notifications (user_id, kind, body) VALUES (?, 'daily_cheer', ?)").bind(setting.user_id, body).run();
  }
  return { processed: settings.results?.length ?? 0 };
}
