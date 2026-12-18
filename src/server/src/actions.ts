import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const ok = z.object({ ok: z.literal(true) });
const idReq = z.object({ id: z.number().int().positive() });

const profileShape = z.object({
  nickname: z.string(), motto: z.string(), oshiName: z.string(), oshiGroup: z.string(),
  oshiBirthday: z.string(), oshiDebut: z.string(), oshiColor: z.string(), oshiNote: z.string(),
  onboarded: z.boolean(),
});
const wishShape = z.object({
  id: z.number(), title: z.string(), category: z.string(),
  status: z.enum(["todo", "doing", "done"]), priority: z.number(),
  targetDate: z.string(), note: z.string(), photoUrl: z.string().nullable(), photoKey: z.string().nullable(), doneDate: z.string(),
});
const eventShape = z.object({
  id: z.number(), title: z.string(), kind: z.string(), date: z.string(), time: z.string(),
  location: z.string(), ticketStatus: z.string(), note: z.string(),
});
const merchShape = z.object({
  id: z.number(), name: z.string(), category: z.string(), priceCents: z.number(),
  quantity: z.number(), status: z.enum(["owned", "wishlist"]),
  acquiredDate: z.string(), note: z.string(), photoUrl: z.string().nullable(), photoKey: z.string().nullable(),
});
const checkinShape = z.object({
  id: z.number(), date: z.string(), kind: z.string(), mood: z.string(), note: z.string(),
});

async function photoUrl(ctx: Ctx, key: string | null): Promise<string | null> {
  if (!key) return null;
  try { return await ctx.blobs.getUrl(key); } catch { return null; }
}

function datePlus(days: number): string {
  const d = new Date(); d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export const Actions = {
  getState: defineAction({
    description: "读取个人资料、愿望清单、活动、周边与打卡的全部数据。",
    request: z.object({}),
    response: z.object({
      profile: profileShape,
      wishes: z.array(wishShape),
      events: z.array(eventShape),
      merch: z.array(merchShape),
      checkins: z.array(checkinShape),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [p] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      const wishRows = await db.select().from(schema.wishes).orderBy(asc(schema.wishes.status), desc(schema.wishes.priority), desc(schema.wishes.id));
      const eventRows = await db.select().from(schema.events).orderBy(asc(schema.events.date), asc(schema.events.time));
      const merchRows = await db.select().from(schema.merch).orderBy(desc(schema.merch.id));
      const checkinRows = await db.select().from(schema.checkins).orderBy(desc(schema.checkins.date), desc(schema.checkins.id));
      return {
        profile: {
          nickname: p?.nickname ?? "", motto: p?.motto ?? "", oshiName: p?.oshiName ?? "",
          oshiGroup: p?.oshiGroup ?? "", oshiBirthday: p?.oshiBirthday ?? "", oshiDebut: p?.oshiDebut ?? "",
          oshiColor: p?.oshiColor ?? "#ec4899", oshiNote: p?.oshiNote ?? "", onboarded: (p?.onboarded ?? 0) === 1,
        },
        wishes: await Promise.all(wishRows.map(async (w) => ({
          id: w.id, title: w.title, category: w.category, status: w.status, priority: w.priority,
          targetDate: w.targetDate, note: w.note, photoUrl: await photoUrl(ctx, w.photoKey), photoKey: w.photoKey, doneDate: w.doneDate,
        }))),
        events: eventRows.map((e) => ({
          id: e.id, title: e.title, kind: e.kind, date: e.date, time: e.time,
          location: e.location, ticketStatus: e.ticketStatus, note: e.note,
        })),
        merch: await Promise.all(merchRows.map(async (m) => ({
          id: m.id, name: m.name, category: m.category, priceCents: m.priceCents, quantity: m.quantity,
          status: m.status, acquiredDate: m.acquiredDate, note: m.note, photoUrl: await photoUrl(ctx, m.photoKey), photoKey: m.photoKey,
        }))),
        checkins: checkinRows.map((c) => ({ id: c.id, date: c.date, kind: c.kind, mood: c.mood, note: c.note })),
      };
    },
  }),

  saveProfile: defineAction({
    description: "保存昵称、座右铭与偶像档案（首次填写后完成引导）。",
    request: z.object({
      nickname: z.string().trim().max(30), motto: z.string().trim().max(60),
      oshiName: z.string().trim().max(40), oshiGroup: z.string().trim().max(40),
      oshiBirthday: z.string().max(10), oshiDebut: z.string().max(10),
      oshiColor: z.string().max(9), oshiNote: z.string().trim().max(300),
    }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      const values = { id: 1, ...args, onboarded: 1 };
      const [existing] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      if (existing) await db.update(schema.profile).set(values).where(eq(schema.profile.id, 1));
      else await db.insert(schema.profile).values(values);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveWish: defineAction({
    description: "新增或编辑一条愿望（id 为空时新增）。",
    request: z.object({
      id: z.number().int().positive().nullable(),
      title: z.string().trim().min(1, "请填写愿望内容").max(80),
      category: z.string().trim().min(1).max(12),
      status: z.enum(["todo", "doing", "done"]),
      priority: z.number().int().min(1).max(3),
      targetDate: z.string().max(10), note: z.string().trim().max(500),
      photoKey: z.string().nullable(), doneDate: z.string().max(10),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const { id, ...values } = args;
      if (id) {
        await db.update(schema.wishes).set(values).where(eq(schema.wishes.id, id));
        ctx.invalidateQueries();
        return { id };
      }
      const [row] = await db.insert(schema.wishes).values(values).returning();
      if (!row) throw new Error("保存失败，请重试");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteWish: defineAction({
    description: "删除一条愿望。",
    request: idReq, response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      await ctx.db<typeof schema>().delete(schema.wishes).where(eq(schema.wishes.id, args.id));
      ctx.invalidateQueries(); return { ok: true };
    },
  }),

  saveEvent: defineAction({
    description: "新增或编辑一个应援活动日程。",
    request: z.object({
      id: z.number().int().positive().nullable(),
      title: z.string().trim().min(1, "请填写活动名称").max(80),
      kind: z.string().trim().min(1).max(12),
      date: z.string().min(10).max(10), time: z.string().max(5),
      location: z.string().trim().max(60), ticketStatus: z.string().trim().min(1).max(12),
      note: z.string().trim().max(500),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const { id, ...values } = args;
      if (id) { await db.update(schema.events).set(values).where(eq(schema.events.id, id)); ctx.invalidateQueries(); return { id }; }
      const [row] = await db.insert(schema.events).values(values).returning();
      if (!row) throw new Error("保存失败，请重试");
      ctx.invalidateQueries(); return { id: row.id };
    },
  }),

  deleteEvent: defineAction({
    description: "删除一个活动日程。",
    request: idReq, response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      await ctx.db<typeof schema>().delete(schema.events).where(eq(schema.events.id, args.id));
      ctx.invalidateQueries(); return { ok: true };
    },
  }),

  saveMerch: defineAction({
    description: "新增或编辑一件周边收藏（价格以分存储）。",
    request: z.object({
      id: z.number().int().positive().nullable(),
      name: z.string().trim().min(1, "请填写周边名称").max(80),
      category: z.string().trim().min(1).max(12),
      priceCents: z.number().int().min(0).max(100_000_000),
      quantity: z.number().int().min(1).max(999),
      status: z.enum(["owned", "wishlist"]),
      acquiredDate: z.string().max(10), note: z.string().trim().max(500),
      photoKey: z.string().nullable(),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const { id, ...values } = args;
      if (id) { await db.update(schema.merch).set(values).where(eq(schema.merch.id, id)); ctx.invalidateQueries(); return { id }; }
      const [row] = await db.insert(schema.merch).values(values).returning();
      if (!row) throw new Error("保存失败，请重试");
      ctx.invalidateQueries(); return { id: row.id };
    },
  }),

  deleteMerch: defineAction({
    description: "删除一件周边记录。",
    request: idReq, response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      await ctx.db<typeof schema>().delete(schema.merch).where(eq(schema.merch.id, args.id));
      ctx.invalidateQueries(); return { ok: true };
    },
  }),

  addCheckin: defineAction({
    description: "记录一次应援打卡（签到、打榜、观看等）。",
    request: z.object({
      date: z.string().min(10).max(10),
      kind: z.string().trim().min(1).max(12),
      mood: z.string().trim().min(1).max(12),
      note: z.string().trim().max(300),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const [row] = await ctx.db<typeof schema>().insert(schema.checkins).values(args).returning();
      if (!row) throw new Error("打卡失败，请重试");
      ctx.invalidateQueries(); return { id: row.id };
    },
  }),

  deleteCheckin: defineAction({
    description: "删除一条打卡记录。",
    request: idReq, response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      await ctx.db<typeof schema>().delete(schema.checkins).where(eq(schema.checkins.id, args.id));
      ctx.invalidateQueries(); return { ok: true };
    },
  }),

  uploadPhoto: defineAction({
    description: "上传一张照片（愿望回忆或周边图），返回存储键。",
    request: z.object({
      dataBase64: z.string().min(1).max(4_000_000),
      mimeType: z.string().max(40),
    }),
    response: z.object({ photoKey: z.string() }),
    async handler(ctx, args) {
      if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(args.mimeType)) {
        throw new Error("只支持 JPG、PNG、WebP 或 GIF 图片");
      }
      const binary = atob(args.dataBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const key = `photos/${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      await ctx.blobs.put(key, bytes, { contentType: args.mimeType });
      return { photoKey: key };
    },
  }),

  loadSample: defineAction({
    description: "载入一套可清空的通用示例数据，方便先逛一遍功能。",
    request: z.object({}), response: ok,
    async handler(ctx): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      const profileValues = {
        id: 1, nickname: "示例小伙伴", motto: "把喜欢过成日常",
        oshiName: "示例偶像", oshiGroup: "示例组合", oshiBirthday: "", oshiDebut: "",
        oshiColor: "#ec4899", oshiNote: "这是示例档案，在「推活」页改成你推的名字即可。", onboarded: 1,
      };
      const [existing] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      if (existing) await db.update(schema.profile).set(profileValues).where(eq(schema.profile.id, 1));
      else await db.insert(schema.profile).values(profileValues);

      await db.insert(schema.wishes).values([
        { title: "去看一次日出", category: "旅行", status: "done" as const, priority: 2, targetDate: "", note: "示例：完成后可以补一张照片当回忆。", doneDate: datePlus(-6) },
        { title: "学会做一道拿手菜", category: "生活", status: "doing" as const, priority: 2, targetDate: datePlus(20), note: "示例愿望", doneDate: "" },
        { title: "去现场看一次演唱会", category: "追星", status: "todo" as const, priority: 3, targetDate: datePlus(90), note: "示例愿望", doneDate: "" },
        { title: "读完 12 本书", category: "成长", status: "doing" as const, priority: 1, targetDate: "", note: "示例愿望", doneDate: "" },
        { title: "跑完一次 5 公里", category: "健康", status: "todo" as const, priority: 2, targetDate: datePlus(45), note: "示例愿望", doneDate: "" },
        { title: "给家人做一本相册", category: "家人", status: "todo" as const, priority: 3, targetDate: "", note: "示例愿望", doneDate: "" },
      ]);
      await db.insert(schema.events).values([
        { title: "示例：线上直播应援", kind: "直播", date: datePlus(2), time: "20:00", location: "线上", ticketStatus: "无需票", note: "提前准备应援棒和弹幕口号。" },
        { title: "示例：巡演抢票日", kind: "抢票", date: datePlus(7), time: "10:00", location: "票务平台", ticketStatus: "待抢票", note: "定好闹钟，提前填好观演人。" },
        { title: "示例：生日应援咖啡厅", kind: "线下应援", date: datePlus(14), time: "11:00", location: "市中心", ticketStatus: "无需票", note: "" },
      ]);
      await db.insert(schema.merch).values([
        { name: "示例：应援棒", category: "应援物", priceCents: 29900, quantity: 1, status: "owned" as const, acquiredDate: datePlus(-30), note: "" },
        { name: "示例：小卡收纳册", category: "小卡", priceCents: 5900, quantity: 1, status: "owned" as const, acquiredDate: datePlus(-12), note: "" },
        { name: "示例：限定徽章", category: "徽章", priceCents: 4500, quantity: 2, status: "wishlist" as const, acquiredDate: "", note: "等再贩。" },
      ]);
      await db.insert(schema.checkins).values([
        { date: datePlus(-2), kind: "签到", mood: "开心", note: "示例打卡" },
        { date: datePlus(-1), kind: "打榜", mood: "元气", note: "示例打卡" },
        { date: datePlus(0), kind: "观看", mood: "感动", note: "示例打卡" },
      ]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  clearAll: defineAction({
    description: "清空全部数据（资料、愿望、活动、周边、打卡），回到首次填写状态。",
    request: z.object({}), response: ok,
    async handler(ctx): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      await db.batch([
        db.delete(schema.wishes), db.delete(schema.events),
        db.delete(schema.merch), db.delete(schema.checkins), db.delete(schema.profile),
      ]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
