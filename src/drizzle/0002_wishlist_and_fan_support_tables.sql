DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE profile (
  id INTEGER PRIMARY KEY,
  nickname TEXT NOT NULL DEFAULT '',
  motto TEXT NOT NULL DEFAULT '',
  oshi_name TEXT NOT NULL DEFAULT '',
  oshi_group TEXT NOT NULL DEFAULT '',
  oshi_birthday TEXT NOT NULL DEFAULT '',
  oshi_debut TEXT NOT NULL DEFAULT '',
  oshi_color TEXT NOT NULL DEFAULT '#ec4899',
  oshi_note TEXT NOT NULL DEFAULT '',
  onboarded INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE wishes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '生活',
  status TEXT NOT NULL DEFAULT 'todo',
  priority INTEGER NOT NULL DEFAULT 2,
  target_date TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  photo_key TEXT,
  done_date TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT '演出',
  date TEXT NOT NULL,
  time TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  ticket_status TEXT NOT NULL DEFAULT '未购票',
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE merch (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '周边',
  price_cents INTEGER NOT NULL DEFAULT 0,
  quantity INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'owned',
  acquired_date TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  photo_key TEXT,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE checkins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT '签到',
  mood TEXT NOT NULL DEFAULT '开心',
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
