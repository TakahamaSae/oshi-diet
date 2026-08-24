import { z } from "zod";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { d1Execute, d1Query } from "./cloudflare";
import { createPlusCheckout } from "./stripe";
import { parse as parseCookie } from "cookie";
import { createHeartbeatJob } from "./_core/heartbeat";

export const planLimits = {
  free: { events: 1, healthDays: 90, songs: 3, media: 3, mediaBytes: 10 * 1024 * 1024, declarationsPerMonth: 3 },
  plus: { events: 20, healthDays: 3650, songs: 100, media: 30, mediaBytes: 250 * 1024 * 1024, declarationsPerMonth: 100 },
} as const;
type LimitResource = "events" | "songs" | "media" | "declarationsPerMonth";

type Profile = { plan: "free" | "plus"; theme_color: string; oshiname: string; cheer_text: string; icon_key?: string | null; display_preset: "sakura" | "lavender" | "mint" | "peach" | "sky" | "berry" | "y2k" | "night"; font_family: "rounded" | "clean" | "classic"; font_size: "small" | "standard" | "large"; density: "relaxed" | "standard" | "compact"; background_enabled: number; life_mode: "goal" | "maintenance"; before_photo_key?: string | null; after_photo_key?: string | null };

export function canDeleteDeclaration(actorId: number, actorRole: "user" | "admin", ownerId: number) {
  return actorRole === "admin" || actorId === ownerId;
}

async function getProfile(userId: number): Promise<Profile> {
  const rows = await d1Query<Profile>("SELECT plan, theme_color, oshiname, cheer_text, icon_key, display_preset, font_family, font_size, density, background_enabled, life_mode, before_photo_key, after_photo_key FROM app_profiles WHERE user_id = ? LIMIT 1", [userId]);
  if (rows[0]) return rows[0];
  await d1Execute("INSERT INTO app_profiles (user_id) VALUES (?)", [userId]);
  return { plan: "free", theme_color: "#7c3aed", oshiname: "My推し", cheer_text: "今日も頑張ったね。推しに会う日まで一歩ずつ。", icon_key: null, display_preset: "sakura", font_family: "rounded", font_size: "standard", density: "standard", background_enabled: 0, life_mode: "goal", before_photo_key: null, after_photo_key: null };
}

async function enforceLimit(userId: number, resource: LimitResource) {
  const profile = await getProfile(userId);
  const limit = planLimits[profile.plan][resource];
  if (resource === "events") {
    const rows = await d1Query<{ count: number }>("SELECT COUNT(*) AS count FROM events WHERE user_id = ?", [userId]);
    if (Number(rows[0]?.count ?? 0) >= limit) throw new Error("FREE_LIMIT_EVENTS");
  }
  if (resource === "songs") {
    const rows = await d1Query<{ count: number }>("SELECT COUNT(*) AS count FROM songs WHERE user_id = ?", [userId]);
    if (Number(rows[0]?.count ?? 0) >= limit) throw new Error("FREE_LIMIT_SONGS");
  }
  if (resource === "declarationsPerMonth") {
    const rows = await d1Query<{ count: number }>("SELECT COUNT(*) AS count FROM declarations WHERE user_id = ? AND created_at >= date('now','start of month')", [userId]);
    if (Number(rows[0]?.count ?? 0) >= limit) throw new Error("FREE_LIMIT_DECLARATIONS");
  }
  return profile;
}

const eventInput = z.object({ title: z.string().min(1).max(80), eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), targetWeight: z.number().positive().optional(), targetText: z.string().max(200).optional() });
const healthInput = z.object({ logDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), weight: z.number().positive().optional(), bodyFat: z.number().min(0).max(100).optional(), mealNote: z.string().max(300).optional(), exerciseMinutes: z.number().int().min(0).max(1440).optional(), sleepHours: z.number().min(0).max(24).optional(), waterMl: z.number().int().min(0).max(20000).optional(), mood: z.number().int().min(1).max(5).optional(), oshikatsuNote: z.string().max(500).optional() });

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => { const cookieOptions = getSessionCookieOptions(ctx.req); ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 }); return { success: true } as const; }),
  }),
  app: router({
    bootstrap: protectedProcedure.query(async ({ ctx }) => {
      const userId = ctx.user.id;
      const profile = await getProfile(userId);
      const events = await d1Query("SELECT * FROM events WHERE user_id = ? ORDER BY event_date ASC", [userId]);
      const logs = await d1Query("SELECT * FROM health_logs WHERE user_id = ? ORDER BY log_date DESC LIMIT 365", [userId]);
      const songs = await d1Query("SELECT * FROM songs WHERE user_id = ? ORDER BY created_at DESC", [userId]);
      const expenses = await d1Query("SELECT * FROM expenses WHERE user_id = ? ORDER BY spent_on DESC LIMIT 100", [userId]);
      const declarations = await d1Query("SELECT id, user_id, body, anonymous, visibility, created_at FROM declarations WHERE deleted_at IS NULL AND reported = 0 AND (visibility = 'public' OR user_id = ?) ORDER BY created_at DESC LIMIT 30", [userId]);
      const notifications = await d1Query("SELECT id, body, kind, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 10", [userId]);
      const logCount = Number((await d1Query<{ count: number }>("SELECT COUNT(*) AS count FROM health_logs WHERE user_id = ?", [userId]))[0]?.count ?? 0);
      await d1Execute("UPDATE reward_goals SET unlocked = CASE WHEN ? >= required_progress THEN 1 ELSE 0 END WHERE user_id = ?", [logCount, userId]);
      const rewardGoals = await d1Query("SELECT id, title, amount, required_progress, unlocked, created_at FROM reward_goals WHERE user_id = ? ORDER BY created_at DESC", [userId]);
      const trainingChecklists = await d1Query("SELECT id, mode, item, completed FROM training_checklists WHERE user_id = ? ORDER BY id ASC", [userId]);
      return { profile, limits: planLimits[profile.plan], events, logs, songs, expenses, declarations, notifications, rewardGoals, trainingChecklists };
    }),
    updateProfile: protectedProcedure.input(z.object({ oshiname: z.string().min(1).max(60), themeColor: z.string().regex(/^#[0-9a-fA-F]{6}$/), cheerText: z.string().min(1).max(160), iconKey: z.string().max(240).optional(), displayPreset: z.enum(["sakura", "lavender", "mint", "peach", "sky", "berry", "y2k", "night"]).default("sakura"), fontFamily: z.enum(["rounded", "clean", "classic"]).default("rounded"), fontSize: z.enum(["small", "standard", "large"]).default("standard"), density: z.enum(["relaxed", "standard", "compact"]).default("standard"), backgroundEnabled: z.boolean().default(false), lifeMode: z.enum(["goal", "maintenance"]).default("goal"), beforePhotoKey: z.string().max(240).optional(), afterPhotoKey: z.string().max(240).optional() })).mutation(async ({ ctx, input }) => {
      await getProfile(ctx.user.id);
      await d1Execute("UPDATE app_profiles SET oshiname = ?, theme_color = ?, cheer_text = ?, icon_key = COALESCE(?, icon_key), display_preset = ?, font_family = ?, font_size = ?, density = ?, background_enabled = ?, life_mode = ?, before_photo_key = COALESCE(?, before_photo_key), after_photo_key = COALESCE(?, after_photo_key), updated_at = CURRENT_TIMESTAMP WHERE user_id = ?", [input.oshiname, input.themeColor, input.cheerText, input.iconKey ?? null, input.displayPreset, input.fontFamily, input.fontSize, input.density, input.backgroundEnabled ? 1 : 0, input.lifeMode, input.beforePhotoKey ?? null, input.afterPhotoKey ?? null, ctx.user.id]);
      return getProfile(ctx.user.id);
    }),
    createEvent: protectedProcedure.input(eventInput).mutation(async ({ ctx, input }) => { await enforceLimit(ctx.user.id, "events"); await d1Execute("INSERT INTO events (user_id, title, event_date, target_weight, target_text) VALUES (?, ?, ?, ?, ?)", [ctx.user.id, input.title, input.eventDate, input.targetWeight ?? null, input.targetText ?? null]); return { ok: true, safetyWarning: input.targetWeight && (input.targetWeight < 35 || input.targetWeight > 180) ? "目標値は体格や健康状態で異なります。食事を極端に制限せず、必要なら医療専門職へ相談してください。" : null }; }),
    saveHealthLog: protectedProcedure.input(healthInput).mutation(async ({ ctx, input }) => {
      const profile = await getProfile(ctx.user.id);
      const oldest = new Date(); oldest.setDate(oldest.getDate() - planLimits[profile.plan].healthDays);
      if (input.logDate < oldest.toISOString().slice(0, 10)) throw new Error("FREE_LIMIT_HEALTH_HISTORY");
      await d1Execute(`INSERT INTO health_logs (user_id, log_date, weight, body_fat, meal_note, exercise_minutes, sleep_hours, water_ml, mood, oshikatsu_note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, log_date) DO UPDATE SET weight=excluded.weight, body_fat=excluded.body_fat, meal_note=excluded.meal_note, exercise_minutes=excluded.exercise_minutes, sleep_hours=excluded.sleep_hours, water_ml=excluded.water_ml, mood=excluded.mood, oshikatsu_note=excluded.oshikatsu_note`, [ctx.user.id, input.logDate, input.weight ?? null, input.bodyFat ?? null, input.mealNote ?? null, input.exerciseMinutes ?? null, input.sleepHours ?? null, input.waterMl ?? null, input.mood ?? null, input.oshikatsuNote ?? null]);
      return { ok: true };
    }),
    createSong: protectedProcedure.input(z.object({ title: z.string().min(1).max(100), youtubeUrl: z.string().url(), exerciseType: z.enum(["walking", "plank", "dance"]), mets: z.number().min(1).max(12) })).mutation(async ({ ctx, input }) => { await enforceLimit(ctx.user.id, "songs"); await d1Execute("INSERT INTO songs (user_id, title, youtube_url, exercise_type, mets) VALUES (?, ?, ?, ?, ?)", [ctx.user.id, input.title, input.youtubeUrl, input.exerciseType, input.mets]); return { ok: true }; }),
    addExpense: protectedProcedure.input(z.object({ spentOn: z.string(), category: z.enum(["ticket", "goods", "travel", "meal", "other"]), amount: z.number().int().positive().max(10000000), note: z.string().max(200).optional() })).mutation(async ({ ctx, input }) => { await d1Execute("INSERT INTO expenses (user_id, spent_on, category, amount, note) VALUES (?, ?, ?, ?, ?)", [ctx.user.id, input.spentOn, input.category, input.amount, input.note ?? null]); return { ok: true, healthWarning: input.category === "meal" && input.amount < 300 ? "食事を極端に削らず、体調と栄養を優先しましょう。" : null }; }),
    createDeclaration: protectedProcedure.input(z.object({ body: z.string().min(1).max(500), anonymous: z.boolean().default(true), visibility: z.enum(["private", "public"]).default("private") })).mutation(async ({ ctx, input }) => { await enforceLimit(ctx.user.id, "declarationsPerMonth"); await d1Execute("INSERT INTO declarations (user_id, body, anonymous, visibility) VALUES (?, ?, ?, ?)", [ctx.user.id, input.body, input.anonymous ? 1 : 0, input.visibility]); return { ok: true }; }),
    reportDeclaration: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input }) => { await d1Execute("UPDATE declarations SET reported = 1 WHERE id = ?", [input.id]); return { ok: true }; }),
    deleteDeclaration: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => { const rows = await d1Query<{ user_id: number }>("SELECT user_id FROM declarations WHERE id = ? AND deleted_at IS NULL LIMIT 1", [input.id]); const ownerId = Number(rows[0]?.user_id ?? 0); const allowed = ownerId > 0 && canDeleteDeclaration(ctx.user.id, ctx.user.role, ownerId); if (!allowed) return { ok: false, allowed: false }; await d1Execute("UPDATE declarations SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?", [input.id]); return { ok: true, allowed: true }; }),
    exportCsv: protectedProcedure.query(async ({ ctx }) => { const rows = await d1Query<Record<string, unknown>>("SELECT * FROM health_logs WHERE user_id = ? ORDER BY log_date ASC", [ctx.user.id]); const header = "log_date,weight,body_fat,exercise_minutes,sleep_hours,water_ml,mood,meal_note,oshikatsu_note"; const csv = [header, ...rows.map(row => [row.log_date, row.weight, row.body_fat, row.exercise_minutes, row.sleep_hours, row.water_ml, row.mood, row.meal_note, row.oshikatsu_note].map(value => `\\"${String(value ?? "").replaceAll('"', '\\"\\"')}\\"`).join(","))].join("\\n"); return { csv }; }),
    createRewardGoal: protectedProcedure.input(z.object({ title: z.string().min(1).max(80), amount: z.number().int().min(0).max(10000000), requiredProgress: z.number().int().min(1).max(3650) })).mutation(async ({ ctx, input }) => { await d1Execute("INSERT INTO reward_goals (user_id, title, amount, required_progress) VALUES (?, ?, ?, ?)", [ctx.user.id, input.title, input.amount, input.requiredProgress]); return { ok: true }; }),
    generateTrainingPlan: protectedProcedure.input(z.object({ mode: z.enum(["standing_travel", "long_walk", "remote_event"]) })).mutation(async ({ ctx, input }) => { const items = input.mode === "long_walk" ? ["15分のゆっくりウォーク", "ふくらはぎストレッチ 30秒", "水分を持って出発", "足に合う靴を確認"] : input.mode === "remote_event" ? ["肩・首をほぐす 3分", "座ったまま体幹 20秒", "画面から目を休める", "水分を手元に置く"] : ["スクワット 10回", "プランク 20秒", "足首回し 左右", "休憩用の飲み物を準備", "立ちっぱなしの合間に座る"]; await d1Execute("DELETE FROM training_checklists WHERE user_id = ?", [ctx.user.id]); for (const item of items) await d1Execute("INSERT INTO training_checklists (user_id, mode, item) VALUES (?, ?, ?)", [ctx.user.id, input.mode, item]); return { ok: true, items }; }),
    toggleTrainingChecklist: protectedProcedure.input(z.object({ id: z.number().int().positive(), completed: z.boolean() })).mutation(async ({ ctx, input }) => { await d1Execute("UPDATE training_checklists SET completed = ? WHERE id = ? AND user_id = ?", [input.completed ? 1 : 0, input.id, ctx.user.id]); return { ok: true }; }),
    getPlan: protectedProcedure.query(async ({ ctx }) => { const profile = await getProfile(ctx.user.id); return { plan: profile.plan, limits: planLimits[profile.plan] }; }),
    createCheckout: protectedProcedure.input(z.object({ billing: z.enum(["monthly", "yearly"]).default("monthly") })).mutation(async ({ ctx, input }) => { const url = await createPlusCheckout(ctx.user, ctx.req.headers.origin ?? "", input.billing); return { url }; }),
    enableDailyCheer: protectedProcedure.mutation(async ({ ctx }) => {
      const existing = await d1Query<{ schedule_task_uid?: string | null }>("SELECT schedule_task_uid FROM notification_settings WHERE user_id = ? LIMIT 1", [ctx.user.id]);
      if (existing[0]?.schedule_task_uid) return { taskUid: existing[0].schedule_task_uid, alreadyEnabled: true };
      const sessionToken = parseCookie(ctx.req.headers.cookie ?? "")[COOKIE_NAME] ?? "";
      const job = await createHeartbeatJob({ name: `daily-cheer-${ctx.user.id}`, cron: "0 0 8 * * *", path: "/api/scheduled/daily-cheer", description: "Daily encouragement notification" }, sessionToken);
      await d1Execute("INSERT INTO notification_settings (user_id, enabled, local_time, schedule_task_uid) VALUES (?, 1, '08:00', ?) ON CONFLICT(user_id) DO UPDATE SET enabled = 1, schedule_task_uid = excluded.schedule_task_uid, updated_at = CURRENT_TIMESTAMP", [ctx.user.id, job.taskUid]);
      return { taskUid: job.taskUid, alreadyEnabled: false };
    }),
  }),
});

export type AppRouter = typeof appRouter;
