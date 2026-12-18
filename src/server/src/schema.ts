import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const profile = sqliteTable("profile", {
  id: integer("id").primaryKey(),
  nickname: text("nickname").notNull().default(""),
  motto: text("motto").notNull().default(""),
  oshiName: text("oshi_name").notNull().default(""),
  oshiGroup: text("oshi_group").notNull().default(""),
  oshiBirthday: text("oshi_birthday").notNull().default(""),
  oshiDebut: text("oshi_debut").notNull().default(""),
  oshiColor: text("oshi_color").notNull().default("#ec4899"),
  oshiNote: text("oshi_note").notNull().default(""),
  onboarded: integer("onboarded").notNull().default(0),
});

export const wishes = sqliteTable("wishes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  category: text("category").notNull().default("生活"),
  status: text("status", { enum: ["todo", "doing", "done"] }).notNull().default("todo"),
  priority: integer("priority").notNull().default(2),
  targetDate: text("target_date").notNull().default(""),
  note: text("note").notNull().default(""),
  photoKey: text("photo_key"),
  doneDate: text("done_date").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const events = sqliteTable("events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  kind: text("kind").notNull().default("演出"),
  date: text("date").notNull(),
  time: text("time").notNull().default(""),
  location: text("location").notNull().default(""),
  ticketStatus: text("ticket_status").notNull().default("未购票"),
  note: text("note").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const merch = sqliteTable("merch", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  category: text("category").notNull().default("周边"),
  priceCents: integer("price_cents").notNull().default(0),
  quantity: integer("quantity").notNull().default(1),
  status: text("status", { enum: ["owned", "wishlist"] }).notNull().default("owned"),
  acquiredDate: text("acquired_date").notNull().default(""),
  note: text("note").notNull().default(""),
  photoKey: text("photo_key"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const checkins = sqliteTable("checkins", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull(),
  kind: text("kind").notNull().default("签到"),
  mood: text("mood").notNull().default("开心"),
  note: text("note").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
