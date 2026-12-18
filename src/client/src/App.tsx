import { useMemo, useState, type ChangeEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim, fileToBase64 } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type Wish = State["wishes"][number];
type EventItem = State["events"][number];
type Merch = State["merch"][number];
type Tab = "home" | "wishes" | "fan" | "memories";
type FanSub = "events" | "merch" | "checkin";

const WISH_CATS = ["生活", "旅行", "追星", "成长", "健康", "家人", "工作", "其他"];
const EVENT_KINDS = ["演出", "直播", "抢票", "线下应援", "签售", "生日", "发售", "其他"];
const TICKET = ["未购票", "待抢票", "已购票", "无需票", "已结束"];
const MERCH_CATS = ["应援物", "小卡", "专辑", "徽章", "立牌", "玩偶", "服饰", "其他"];
const CHECKIN_KINDS = ["签到", "打榜", "观看", "应援", "创作", "线下"];
const MOODS = ["开心", "元气", "感动", "心动", "平静", "疲惫"];
const COLORS = ["#ec4899", "#f43f5e", "#a855f7", "#3b82f6", "#14b8a6", "#f59e0b", "#ef4444", "#22c55e"];

function todayStr(offset = 0): string {
  const d = new Date(); d.setDate(d.getDate() + offset);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}
function daysUntil(date: string): number {
  const a = new Date(`${todayStr()}T00:00:00`).getTime();
  const b = new Date(`${date}T00:00:00`).getTime();
  return Math.round((b - a) / 86400000);
}
function fmtDate(date: string): string {
  if (!date) return "";
  const [, m = "", d = ""] = date.split("-");
  return `${Number(m)}月${Number(d)}日`;
}
function money(cents: number): string {
  return `¥${(cents / 100).toLocaleString("zh-CN", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
}

const inputCls = "w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-base text-[var(--text)] outline-none focus:border-[var(--accent)]";
const labelCls = "block text-sm font-medium text-[var(--dim)] mb-1";
const btnPrimary = "rounded-full bg-[var(--accent)] px-5 py-2.5 font-semibold text-[var(--on-accent)] disabled:opacity-50";
const btnGhost = "rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm text-[var(--text)] disabled:opacity-50";
const chip = (active: boolean) =>
  `shrink-0 rounded-full px-3.5 py-1.5 text-sm border ${active ? "bg-[var(--accent)] text-[var(--on-accent)] border-transparent font-semibold" : "bg-[var(--surface)] text-[var(--dim)] border-[var(--border)]"}`;

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-label={title}>
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-5 pb-safe sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">{title}</h2>
          <button type="button" aria-label="关闭" onClick={onClose} className="rounded-full bg-[var(--surface2)] px-3 py-1 text-lg leading-none">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div><span className={labelCls}>{label}</span>{children}</div>;
}

function PhotoPicker({ preview, onPick, busy }: { preview: string | null; onPick: (f: File) => void; busy: boolean }) {
  const handle = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) onPick(f);
    e.target.value = "";
  };
  return (
    <div>
      <span className={labelCls}>照片（可选）</span>
      <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-[var(--border)] bg-[var(--bg)] p-3">
        {preview ? <img src={preview} alt="已选照片预览" className="h-14 w-14 rounded-lg object-cover" /> : <span className="text-2xl" aria-hidden>🖼️</span>}
        <span className="text-sm text-[var(--dim)]">{busy ? "上传中…" : preview ? "点这里换一张" : "点这里选一张照片"}</span>
        <input type="file" accept="image/*" aria-label="选择照片" className="hidden" onChange={handle} />
      </label>
    </div>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const [tab, setTab] = useState<Tab>("home");
  const [fanSub, setFanSub] = useState<FanSub>("events");
  const [notice, setNotice] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [wishForm, setWishForm] = useState<Wish | "new" | null>(null);
  const [eventForm, setEventForm] = useState<EventItem | "new" | null>(null);
  const [merchForm, setMerchForm] = useState<Merch | "new" | null>(null);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const fail = (e: unknown) => setNotice(e instanceof Error ? e.message : "操作失败，请重试");
  const simple = <T,>(fn: (arg: T) => Promise<unknown>, done: string) => ({
    mutationFn: fn,
    onSuccess: () => { setNotice(done); invalidate(); },
    onError: fail,
  });
  const loadSample = useMutation(simple<void>(() => api.loadSample({}), "示例已载入，逛完可以在总览底部一键清空。"));
  const clearAll = useMutation(simple<void>(() => api.clearAll({}), "已清空，回到首次填写。"));
  const deleteWish = useMutation(simple((id: number) => api.deleteWish({ id }), "愿望已删除。"));
  const deleteEvent = useMutation(simple((id: number) => api.deleteEvent({ id }), "活动已删除。"));
  const deleteMerch = useMutation(simple((id: number) => api.deleteMerch({ id }), "周边已删除。"));
  const deleteCheckin = useMutation(simple((id: number) => api.deleteCheckin({ id }), "打卡已删除。"));
  const quickCheckin = useMutation(simple<void>(
    () => api.addCheckin({ date: todayStr(), kind: "签到", mood: "开心", note: "" }),
    "今日应援打卡成功 💗",
  ));

  const data = state.data;
  const stats = useMemo(() => {
    if (!data) return null;
    const done = data.wishes.filter((w) => w.status === "done").length;
    const doing = data.wishes.filter((w) => w.status === "doing").length;
    const spent = data.merch.filter((m) => m.status === "owned").reduce((s, m) => s + m.priceCents * m.quantity, 0);
    const wishlistCost = data.merch.filter((m) => m.status === "wishlist").reduce((s, m) => s + m.priceCents * m.quantity, 0);
    const checkinDays = new Set(data.checkins.map((c) => c.date));
    let streak = 0;
    for (let i = checkinDays.has(todayStr()) ? 0 : 1; ; i++) {
      if (checkinDays.has(todayStr(-i))) streak++;
      else break;
    }
    const upcoming = data.events.filter((e) => daysUntil(e.date) >= 0);
    return { done, doing, spent, wishlistCost, streak, checkedToday: checkinDays.has(todayStr()), upcoming };
  }, [data]);

  if (state.isPending) return <div className="min-h-screen bg-[var(--bg)] p-8 text-center text-[var(--dim)]">加载中…</div>;
  if (state.error || !data || !stats) {
    return (
      <div className="min-h-screen bg-[var(--bg)] p-8 text-center">
        <p className="text-[var(--text)]">数据加载失败。</p>
        <button type="button" className={`${btnPrimary} mt-4`} onClick={() => state.refetch()}>重试</button>
      </div>
    );
  }

  const { profile } = data;
  const pct = Math.min(100, stats.done);
  const ring = 2 * Math.PI * 52;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-28 pt-4">
        {notice && (
          <div role="status" className="mb-3 flex items-center justify-between rounded-2xl bg-[var(--surface2)] px-4 py-2.5 text-sm">
            <span>{notice}</span>
            <button type="button" aria-label="关闭提示" onClick={() => setNotice("")} className="px-2 text-base">×</button>
          </div>
        )}

        {!profile.onboarded ? (
          <Onboarding
            onSample={() => loadSample.mutate()}
            sampleBusy={loadSample.isPending}
            onDone={() => { invalidate(); setNotice("欢迎来到你的愿望与应援手帐 💗"); }}
            onError={fail}
          />
        ) : tab === "home" ? (
          <section aria-label="总览">
            <header className="mb-4">
              <p className="text-sm text-[var(--dim)]">{profile.motto || "把喜欢过成日常"}</p>
              <h1 className="font-display text-3xl font-bold">{profile.nickname ? `${profile.nickname}的手帐` : "我的手帐"}</h1>
              {profile.oshiName && (
                <p className="mt-1 text-sm">
                  <span className="mr-1.5 inline-block h-3 w-3 rounded-full align-middle" style={{ background: profile.oshiColor }} aria-hidden />
                  正在推：<strong>{profile.oshiName}</strong>{profile.oshiGroup ? ` · ${profile.oshiGroup}` : ""}
                </p>
              )}
            </header>

            <div className="flex items-center gap-5 rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
              <div className="relative h-[120px] w-[120px] shrink-0" role="img" aria-label={`100件事已完成 ${stats.done} 件`}>
                <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
                  <circle cx="60" cy="60" r="52" fill="none" stroke="var(--surface2)" strokeWidth="10" />
                  <circle cx="60" cy="60" r="52" fill="none" stroke="var(--accent)" strokeWidth="10" strokeLinecap="round"
                    strokeDasharray={ring} strokeDashoffset={ring * (1 - pct / 100)} />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-display text-3xl font-bold">{stats.done}</span>
                  <span className="text-xs text-[var(--dim)]">/ 100 件事</span>
                </div>
              </div>
              <div className="min-w-0 flex-1 space-y-2 text-sm">
                <p>进行中 <strong>{stats.doing}</strong> 件 · 已列 <strong>{data.wishes.length}</strong> 件</p>
                <p>应援连续打卡 <strong>{stats.streak}</strong> 天 · 累计 {data.checkins.length} 次</p>
                <p>周边已投入 <strong>{money(stats.spent)}</strong></p>
                <button type="button" className={btnPrimary} disabled={stats.checkedToday || quickCheckin.isPending}
                  onClick={() => quickCheckin.mutate()}>
                  {stats.checkedToday ? "今日已打卡 ✓" : "今日应援打卡"}
                </button>
              </div>
            </div>

            <h2 className="font-display mb-2 mt-6 text-xl font-bold">接下来的活动</h2>
            {stats.upcoming.length === 0 ? (
              <div className="rounded-3xl bg-[var(--surface)] p-5 text-sm text-[var(--dim)]">
                还没有排上的活动。
                <button type="button" className="ml-2 font-semibold text-[var(--accent)]" onClick={() => { setTab("fan"); setFanSub("events"); setEventForm("new"); }}>添加一个 →</button>
              </div>
            ) : (
              <ul className="space-y-2">
                {stats.upcoming.slice(0, 3).map((e) => <EventRow key={e.id} e={e} onEdit={() => setEventForm(e)} />)}
              </ul>
            )}

            <h2 className="font-display mb-2 mt-6 text-xl font-bold">正在推进的愿望</h2>
            {data.wishes.filter((w) => w.status !== "done").length === 0 ? (
              <div className="rounded-3xl bg-[var(--surface)] p-5 text-sm text-[var(--dim)]">
                清单空空的。
                <button type="button" className="ml-2 font-semibold text-[var(--accent)]" onClick={() => { setTab("wishes"); setWishForm("new"); }}>写下第一件事 →</button>
              </div>
            ) : (
              <ul className="space-y-2">
                {data.wishes.filter((w) => w.status !== "done").slice(0, 3).map((w) => (
                  <WishRow key={w.id} w={w} onEdit={() => setWishForm(w)} onDelete={() => deleteWish.mutate(w.id)} />
                ))}
              </ul>
            )}

            <div className="mt-10 border-t border-dashed border-[var(--border)] pt-4 text-sm text-[var(--dim)]">
              <p className="mb-2">数据保存在这个空间里，换设备打开也在。</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={btnGhost} onClick={() => setEditingProfile(true)}>编辑资料与偶像档案</button>
                <button type="button" className={btnGhost} disabled={loadSample.isPending} onClick={() => loadSample.mutate()}>载入示例数据</button>
                <button type="button" className={`${btnGhost} text-red-500`} onClick={() => setConfirmClear(true)}>清空全部数据</button>
              </div>
            </div>
          </section>
        ) : tab === "wishes" ? (
          <WishesTab wishes={data.wishes} done={stats.done}
            onNew={() => setWishForm("new")} onEdit={setWishForm}
            onDelete={(id) => deleteWish.mutate(id)} />
        ) : tab === "fan" ? (
          <section aria-label="推活应援">
            <div className="rounded-3xl p-5 text-white shadow-sm" style={{ background: `linear-gradient(135deg, ${profile.oshiColor}, var(--accent2))` }}>
              <p className="text-sm opacity-85">我的推</p>
              <h2 className="font-display text-3xl font-bold">{profile.oshiName || "还没填写"}</h2>
              <p className="mt-1 text-sm opacity-90">
                {[profile.oshiGroup, profile.oshiBirthday && `生日 ${fmtDate(profile.oshiBirthday)}`, profile.oshiDebut && `出道 ${profile.oshiDebut}`].filter(Boolean).join(" · ") || "点下方按钮补全档案"}
              </p>
              {profile.oshiNote && <p className="mt-2 text-sm opacity-90">{profile.oshiNote}</p>}
              <button type="button" className="mt-3 rounded-full bg-white/90 px-4 py-1.5 text-sm font-semibold text-[var(--accent)]"
                onClick={() => setEditingProfile(true)}>编辑档案</button>
            </div>

            <div className="mt-4 flex gap-2" role="tablist" aria-label="推活分类">
              {([["events", "活动日程"], ["merch", "周边收藏"], ["checkin", "应援打卡"]] as [FanSub, string][]).map(([k, label]) => (
                <button key={k} type="button" role="tab" aria-selected={fanSub === k} className={chip(fanSub === k)} onClick={() => setFanSub(k)}>{label}</button>
              ))}
            </div>

            {fanSub === "events" && (
              <div className="mt-4">
                <button type="button" className={btnPrimary} onClick={() => setEventForm("new")}>＋ 添加活动</button>
                {data.events.length === 0
                  ? <p className="mt-4 rounded-3xl bg-[var(--surface)] p-5 text-sm text-[var(--dim)]">演出、直播、抢票日、生日应援……都记在这里，会自动算倒计时。</p>
                  : <ul className="mt-3 space-y-2">{data.events.map((e) => (
                      <EventRow key={e.id} e={e} onEdit={() => setEventForm(e)} onDelete={() => deleteEvent.mutate(e.id)} />
                    ))}</ul>}
              </div>
            )}

            {fanSub === "merch" && (
              <div className="mt-4">
                <div className="mb-3 flex flex-wrap items-center gap-3 rounded-3xl bg-[var(--surface)] p-4 text-sm">
                  <span>已收藏 <strong>{data.merch.filter((m) => m.status === "owned").length}</strong> 件</span>
                  <span>已投入 <strong className="text-[var(--accent)]">{money(stats.spent)}</strong></span>
                  <span>种草待买 <strong>{money(stats.wishlistCost)}</strong></span>
                </div>
                <button type="button" className={btnPrimary} onClick={() => setMerchForm("new")}>＋ 记一件周边</button>
                {data.merch.length === 0
                  ? <p className="mt-4 rounded-3xl bg-[var(--surface)] p-5 text-sm text-[var(--dim)]">小卡、应援棒、专辑、徽章……记下价格和照片，花费一目了然。</p>
                  : <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">{data.merch.map((m) => (
                      <li key={m.id} className="overflow-hidden rounded-3xl bg-[var(--surface)] shadow-sm">
                        {m.photoUrl
                          ? <img src={m.photoUrl} alt={m.name} className="aspect-square w-full object-cover" />
                          : <div className="flex aspect-square items-center justify-center bg-[var(--surface2)] text-4xl" aria-hidden>🎀</div>}
                        <div className="p-3 text-sm">
                          <p className="font-semibold leading-snug">{m.name}</p>
                          <p className="mt-0.5 text-[var(--dim)]">{m.category} · ×{m.quantity}</p>
                          <p className="mt-0.5">{money(m.priceCents)}{m.status === "wishlist" && <span className="ml-1.5 rounded-full bg-[var(--surface2)] px-2 py-0.5 text-xs">种草中</span>}</p>
                          {m.note && <p className="mt-1 text-xs text-[var(--dim)]">{m.note}</p>}
                          <div className="mt-2 flex gap-2">
                            <button type="button" className="text-sm font-medium text-[var(--accent)]" onClick={() => setMerchForm(m)}>编辑</button>
                            <button type="button" className="text-sm text-[var(--dim)]" aria-label={`删除${m.name}`} onClick={() => deleteMerch.mutate(m.id)}>删除</button>
                          </div>
                        </div>
                      </li>
                    ))}</ul>}
              </div>
            )}

            {fanSub === "checkin" && (
              <CheckinPanel checkins={data.checkins} streak={stats.streak}
                onDelete={(id) => deleteCheckin.mutate(id)} onError={fail}
                onDone={() => { invalidate(); setNotice("打卡成功 💗"); }} />
            )}
          </section>
        ) : (
          <MemoriesTab wishes={data.wishes} onEdit={setWishForm} goWishes={() => setTab("wishes")} />
        )}
      </main>

      {profile.onboarded && (
        <nav aria-label="主导航" className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)] pb-safe">
          <div className="mx-auto grid max-w-3xl grid-cols-4">
            {([["home", "🏠", "总览"], ["wishes", "✨", "愿望清单"], ["fan", "💗", "推活应援"], ["memories", "📸", "回忆墙"]] as [Tab, string, string][]).map(([k, icon, label]) => (
              <button key={k} type="button" aria-current={tab === k ? "page" : undefined} onClick={() => setTab(k)}
                className={`flex flex-col items-center gap-0.5 py-2.5 text-xs ${tab === k ? "font-bold text-[var(--accent)]" : "text-[var(--dim)]"}`}>
                <span className="text-xl leading-none" aria-hidden>{icon}</span>{label}
              </button>
            ))}
          </div>
        </nav>
      )}

      {editingProfile && (
        <ProfileForm initial={profile} title="资料与偶像档案"
          onClose={() => setEditingProfile(false)}
          onDone={() => { setEditingProfile(false); invalidate(); setNotice("档案已保存。"); }} onError={fail} />
      )}
      {wishForm && (
        <WishForm initial={wishForm === "new" ? null : wishForm} onClose={() => setWishForm(null)}
          onDone={() => { setWishForm(null); invalidate(); setNotice("愿望已保存。"); }} onError={fail} />
      )}
      {eventForm && (
        <EventForm initial={eventForm === "new" ? null : eventForm} onClose={() => setEventForm(null)}
          onDone={() => { setEventForm(null); invalidate(); setNotice("活动已保存。"); }} onError={fail} />
      )}
      {merchForm && (
        <MerchForm initial={merchForm === "new" ? null : merchForm} onClose={() => setMerchForm(null)}
          onDone={() => { setMerchForm(null); invalidate(); setNotice("周边已保存。"); }} onError={fail} />
      )}
      {confirmClear && (
        <Sheet title="清空全部数据？" onClose={() => setConfirmClear(false)}>
          <p className="text-sm text-[var(--dim)]">资料、愿望、活动、周边和打卡都会被删掉，回到首次填写状态。这个操作不能撤销。</p>
          <div className="mt-5 flex gap-2">
            <button type="button" className="rounded-full bg-red-500 px-5 py-2.5 font-semibold text-white disabled:opacity-50"
              disabled={clearAll.isPending}
              onClick={() => { clearAll.mutate(); setConfirmClear(false); setTab("home"); }}>确认清空</button>
            <button type="button" className={btnGhost} onClick={() => setConfirmClear(false)}>再想想</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

function usePhoto(initialKey: string | null, initialUrl: string | null, onError: (e: unknown) => void) {
  const [photoKey, setPhotoKey] = useState<string | null>(initialKey);
  const [preview, setPreview] = useState<string | null>(initialUrl);
  const [busy, setBusy] = useState(false);
  const pick = async (file: File) => {
    if (file.size > 2_800_000) { onError(new Error("照片太大了，请选 2.8MB 以内的图片")); return; }
    setBusy(true);
    try {
      const { dataBase64, mimeType } = await fileToBase64(file);
      const res = await api.uploadPhoto({ dataBase64, mimeType });
      setPhotoKey(res.photoKey);
      setPreview(URL.createObjectURL(file));
    } catch (e) { onError(e); } finally { setBusy(false); }
  };
  return { photoKey, preview, busy, pick };
}

function ProfileFields({ v, set }: { v: Record<string, string>; set: (k: string, val: string) => void }) {
  return (
    <div className="space-y-3">
      <Field label="你的昵称"><input aria-label="你的昵称" {...FIELDS.saveProfile.nickname} className={inputCls} value={v.nickname} onChange={(e) => set("nickname", e.target.value)} placeholder="怎么称呼你" /></Field>
      <Field label="一句话座右铭"><input aria-label="一句话座右铭" {...FIELDS.saveProfile.motto} className={inputCls} value={v.motto} onChange={(e) => set("motto", e.target.value)} placeholder="把喜欢过成日常" /></Field>
      <Field label="你推的名字"><input aria-label="你推的名字" {...FIELDS.saveProfile.oshiName} className={inputCls} value={v.oshiName} onChange={(e) => set("oshiName", e.target.value)} placeholder="偶像 / 角色 / 乐队都可以" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="所属组合 / 作品"><input aria-label="所属组合或作品" {...FIELDS.saveProfile.oshiGroup} className={inputCls} value={v.oshiGroup} onChange={(e) => set("oshiGroup", e.target.value)} /></Field>
        <Field label="应援色">
          <div className="flex flex-wrap gap-1.5 pt-1">
            {COLORS.map((c) => (
              <button key={c} type="button" aria-label={`应援色 ${c}`} aria-pressed={v.oshiColor === c}
                onClick={() => set("oshiColor", c)}
                className={`h-8 w-8 rounded-full ${v.oshiColor === c ? "ring-2 ring-[var(--text)] ring-offset-2 ring-offset-[var(--surface)]" : ""}`}
                style={{ background: c }} />
            ))}
          </div>
        </Field>
        <Field label="生日"><input aria-label="偶像生日" type="date" className={inputCls} value={v.oshiBirthday} onChange={(e) => set("oshiBirthday", e.target.value)} /></Field>
        <Field label="出道日"><input aria-label="偶像出道日" type="date" className={inputCls} value={v.oshiDebut} onChange={(e) => set("oshiDebut", e.target.value)} /></Field>
      </div>
      <Field label="入坑小记"><textarea aria-label="入坑小记" {...FIELDS.saveProfile.oshiNote} className={inputCls} rows={3} value={v.oshiNote} onChange={(e) => set("oshiNote", e.target.value)} placeholder="第一次心动是什么时候？" /></Field>
    </div>
  );
}

function Onboarding({ onSample, sampleBusy, onDone, onError }: {
  onSample: () => void; sampleBusy: boolean; onDone: () => void; onError: (e: unknown) => void;
}) {
  const [v, setV] = useState<Record<string, string>>({
    nickname: "", motto: "", oshiName: "", oshiGroup: "", oshiBirthday: "", oshiDebut: "", oshiColor: "#ec4899", oshiNote: "",
  });
  const set = (k: string, val: string) => setV((p) => ({ ...p, [k]: val }));
  const save = useMutation({
    mutationFn: () => api.saveProfile({
      nickname: v.nickname ?? "", motto: v.motto ?? "", oshiName: v.oshiName ?? "", oshiGroup: v.oshiGroup ?? "",
      oshiBirthday: v.oshiBirthday ?? "", oshiDebut: v.oshiDebut ?? "", oshiColor: v.oshiColor ?? "#ec4899", oshiNote: v.oshiNote ?? "",
    }),
    onSuccess: onDone, onError,
  });
  return (
    <section aria-label="首次填写" className="mx-auto max-w-lg">
      <div className="py-6 text-center">
        <p className="text-5xl" aria-hidden>💗</p>
        <h1 className="font-display mt-3 text-3xl font-bold">愿望清单与推活应援</h1>
        <p className="mt-2 text-sm text-[var(--dim)]">想做的 100 件事，加上为喜欢的人应援的每一天。先填几项属于你的信息，之后随时能改。</p>
      </div>
      <div className="rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
        <ProfileFields v={v} set={set} />
        <button type="button" className={`${btnPrimary} mt-5 w-full`} disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "保存中…" : "开始我的手帐"}
        </button>
        <button type="button" className={`${btnGhost} mt-2 w-full`} disabled={sampleBusy} onClick={onSample}>
          {sampleBusy ? "载入中…" : "先载入示例逛一逛（可一键清空）"}
        </button>
      </div>
    </section>
  );
}

function ProfileForm({ initial, title, onClose, onDone, onError }: {
  initial: State["profile"]; title: string; onClose: () => void; onDone: () => void; onError: (e: unknown) => void;
}) {
  const [v, setV] = useState<Record<string, string>>({
    nickname: initial.nickname, motto: initial.motto, oshiName: initial.oshiName, oshiGroup: initial.oshiGroup,
    oshiBirthday: initial.oshiBirthday, oshiDebut: initial.oshiDebut, oshiColor: initial.oshiColor, oshiNote: initial.oshiNote,
  });
  const set = (k: string, val: string) => setV((p) => ({ ...p, [k]: val }));
  const save = useMutation({
    mutationFn: () => api.saveProfile({
      nickname: v.nickname ?? "", motto: v.motto ?? "", oshiName: v.oshiName ?? "", oshiGroup: v.oshiGroup ?? "",
      oshiBirthday: v.oshiBirthday ?? "", oshiDebut: v.oshiDebut ?? "", oshiColor: v.oshiColor ?? "#ec4899", oshiNote: v.oshiNote ?? "",
    }),
    onSuccess: onDone, onError,
  });
  return (
    <Sheet title={title} onClose={onClose}>
      <ProfileFields v={v} set={set} />
      <button type="button" className={`${btnPrimary} mt-5 w-full`} disabled={save.isPending} onClick={() => save.mutate()}>保存档案</button>
    </Sheet>
  );
}

const STATUS_LABEL: Record<Wish["status"], string> = { todo: "想做", doing: "进行中", done: "已完成" };

function WishRow({ w, onEdit, onDelete }: { w: Wish; onEdit: () => void; onDelete?: () => void }) {
  const done = w.status === "done";
  return (
    <li className="flex gap-3 rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
      {w.photoUrl && <img src={w.photoUrl} alt={w.title} className="h-16 w-16 shrink-0 rounded-2xl object-cover" />}
      <div className="min-w-0 flex-1">
        <p className={`font-semibold leading-snug ${done ? "text-[var(--dim)] line-through" : ""}`}>
          {done ? "✓ " : ""}{w.title}
          {w.priority === 3 && !done && <span className="ml-1.5 rounded-full bg-[var(--surface2)] px-2 py-0.5 text-xs text-[var(--accent)]">超想做</span>}
        </p>
        <p className="mt-0.5 text-xs text-[var(--dim)]">
          {w.category} · {STATUS_LABEL[w.status]}
          {w.targetDate && !done ? ` · 目标 ${fmtDate(w.targetDate)}` : ""}
          {done && w.doneDate ? ` · ${fmtDate(w.doneDate)} 完成` : ""}
        </p>
        {w.note && <p className="mt-1 text-sm text-[var(--dim)]">{w.note}</p>}
        <div className="mt-1.5 flex gap-3">
          <button type="button" className="text-sm font-medium text-[var(--accent)]" onClick={onEdit}>编辑</button>
          {onDelete && <button type="button" className="text-sm text-[var(--dim)]" aria-label={`删除愿望${w.title}`} onClick={onDelete}>删除</button>}
        </div>
      </div>
    </li>
  );
}

function EventRow({ e, onEdit, onDelete }: { e: EventItem; onEdit: () => void; onDelete?: () => void }) {
  const d = daysUntil(e.date);
  const badge = d < 0 ? "已结束" : d === 0 ? "就是今天！" : d === 1 ? "明天" : `还有 ${d} 天`;
  return (
    <li className="flex gap-3 rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
      <div className="flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-[var(--surface2)]">
        <span className="font-display text-xl font-bold leading-none">{Number(e.date.split("-")[2] ?? 0)}</span>
        <span className="mt-1 text-xs text-[var(--dim)]">{Number(e.date.split("-")[1] ?? 0)}月</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-semibold leading-snug">{e.title}</p>
        <p className="mt-0.5 text-xs text-[var(--dim)]">
          {e.kind}{e.time ? ` · ${e.time}` : ""}{e.location ? ` · ${e.location}` : ""} · {e.ticketStatus}
        </p>
        {e.note && <p className="mt-1 text-sm text-[var(--dim)]">{e.note}</p>}
        <div className="mt-1.5 flex items-center gap-3">
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${d >= 0 && d <= 7 ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface2)] text-[var(--dim)]"}`}>{badge}</span>
          <button type="button" className="text-sm font-medium text-[var(--accent)]" onClick={onEdit}>编辑</button>
          {onDelete && <button type="button" className="text-sm text-[var(--dim)]" aria-label={`删除活动${e.title}`} onClick={onDelete}>删除</button>}
        </div>
      </div>
    </li>
  );
}

function WishesTab({ wishes, done, onNew, onEdit, onDelete }: {
  wishes: Wish[]; done: number; onNew: () => void; onEdit: (w: Wish) => void; onDelete: (id: number) => void;
}) {
  const [cat, setCat] = useState("全部");
  const [status, setStatus] = useState<"all" | Wish["status"]>("all");
  const cats = ["全部", ...WISH_CATS.filter((c) => wishes.some((w) => w.category === c))];
  const list = wishes.filter((w) => (cat === "全部" || w.category === cat) && (status === "all" || w.status === status));
  const byCat = WISH_CATS.map((c) => {
    const all = wishes.filter((w) => w.category === c);
    return { c, total: all.length, done: all.filter((w) => w.status === "done").length };
  }).filter((x) => x.total > 0);
  return (
    <section aria-label="愿望清单">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">想做的 100 件事</h2>
          <p className="mt-0.5 text-sm text-[var(--dim)]">已完成 {done} / 100 · 已列 {wishes.length} 件{done >= 100 ? " · 全部达成，太了不起了 🎉" : ""}</p>
        </div>
        <button type="button" className={`${btnPrimary} shrink-0`} onClick={onNew}>＋ 加一件</button>
      </div>
      <div className="mt-3 h-3 overflow-hidden rounded-full bg-[var(--surface2)]" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={100} aria-label="100件事完成进度">
        <div className="h-full rounded-full bg-[var(--accent)] transition-all" style={{ width: `${Math.min(100, done)}%` }} />
      </div>
      {byCat.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5 text-xs text-[var(--dim)]">
          {byCat.map((x) => <span key={x.c} className="rounded-full bg-[var(--surface)] px-2.5 py-1">{x.c} {x.done}/{x.total}</span>)}
        </div>
      )}
      <div className="mt-4 flex gap-2 overflow-x-auto pb-1" aria-label="按分类筛选">
        {cats.map((c) => <button key={c} type="button" className={chip(cat === c)} onClick={() => setCat(c)}>{c}</button>)}
      </div>
      <div className="mt-2 flex gap-2" aria-label="按状态筛选">
        {([["all", "全部状态"], ["todo", "想做"], ["doing", "进行中"], ["done", "已完成"]] as const).map(([k, label]) => (
          <button key={k} type="button" className={chip(status === k)} onClick={() => setStatus(k)}>{label}</button>
        ))}
      </div>
      {list.length === 0
        ? <p className="mt-4 rounded-3xl bg-[var(--surface)] p-5 text-sm text-[var(--dim)]">这个筛选下还没有愿望。想到什么就先写下来，慢慢凑满 100 件。</p>
        : <ul className="mt-3 space-y-2">{list.map((w) => <WishRow key={w.id} w={w} onEdit={() => onEdit(w)} onDelete={() => onDelete(w.id)} />)}</ul>}
    </section>
  );
}

function MemoriesTab({ wishes, onEdit, goWishes }: { wishes: Wish[]; onEdit: (w: Wish) => void; goWishes: () => void }) {
  const done = wishes.filter((w) => w.status === "done");
  const withPhoto = done.filter((w) => w.photoUrl);
  const noPhoto = done.filter((w) => !w.photoUrl);
  return (
    <section aria-label="回忆墙">
      <h2 className="font-display text-2xl font-bold">回忆墙</h2>
      <p className="mt-0.5 text-sm text-[var(--dim)]">完成过的 {done.length} 件事，都在这里闪闪发光。</p>
      {done.length === 0 ? (
        <div className="mt-4 rounded-3xl bg-[var(--surface)] p-6 text-center text-sm text-[var(--dim)]">
          <p className="text-4xl" aria-hidden>🌱</p>
          <p className="mt-2">还没有完成的愿望。完成第一件时，别忘了拍张照片留念。</p>
          <button type="button" className={`${btnPrimary} mt-4`} onClick={goWishes}>去看看愿望清单</button>
        </div>
      ) : (
        <>
          {withPhoto.length > 0 && (
            <ul className="mt-4 grid grid-cols-2 gap-3">
              {withPhoto.map((w) => (
                <li key={w.id}>
                  <button type="button" className="block w-full overflow-hidden rounded-3xl bg-[var(--surface)] text-left shadow-sm" onClick={() => onEdit(w)} aria-label={`编辑回忆：${w.title}`}>
                    <img src={w.photoUrl ?? ""} alt={w.title} className="aspect-[4/3] w-full object-cover" />
                    <span className="block p-3">
                      <span className="block font-semibold leading-snug">{w.title}</span>
                      <span className="mt-0.5 block text-xs text-[var(--dim)]">{w.category}{w.doneDate ? ` · ${fmtDate(w.doneDate)} 完成` : ""}</span>
                      {w.note && <span className="mt-1 block text-sm text-[var(--dim)]">{w.note}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {noPhoto.length > 0 && (
            <>
              <h3 className="font-display mb-2 mt-6 text-lg font-bold">还没补照片的</h3>
              <ul className="space-y-2">{noPhoto.map((w) => <WishRow key={w.id} w={w} onEdit={() => onEdit(w)} />)}</ul>
            </>
          )}
        </>
      )}
    </section>
  );
}

function CheckinPanel({ checkins, streak, onDelete, onDone, onError }: {
  checkins: State["checkins"]; streak: number;
  onDelete: (id: number) => void; onDone: () => void; onError: (e: unknown) => void;
}) {
  const [kind, setKind] = useState("签到");
  const [mood, setMood] = useState("开心");
  const [note, setNote] = useState("");
  const add = useMutation({
    mutationFn: () => api.addCheckin({ date: todayStr(), kind, mood, note: note.trim() }),
    onSuccess: () => { setNote(""); onDone(); }, onError,
  });
  const last7 = Array.from({ length: 7 }, (_, i) => todayStr(i - 6));
  const days = new Set(checkins.map((c) => c.date));
  return (
    <div className="mt-4">
      <div className="rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
        <p className="text-sm text-[var(--dim)]">连续打卡 <strong className="text-lg text-[var(--accent)]">{streak}</strong> 天 · 累计 {checkins.length} 次</p>
        <div className="mt-3 flex justify-between" aria-label="最近七天打卡情况">
          {last7.map((d) => (
            <div key={d} className="flex flex-col items-center gap-1 text-xs text-[var(--dim)]">
              <span className={`flex h-9 w-9 items-center justify-center rounded-full text-base ${days.has(d) ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface2)]"}`} aria-hidden>
                {days.has(d) ? "♥" : "·"}
              </span>
              {Number(d.split("-")[2] ?? 0)}日
            </div>
          ))}
        </div>
        <div className="mt-4 space-y-3">
          <Field label="今天做了什么应援">
            <div className="flex flex-wrap gap-2">
              {CHECKIN_KINDS.map((k) => <button key={k} type="button" className={chip(kind === k)} onClick={() => setKind(k)}>{k}</button>)}
            </div>
          </Field>
          <Field label="心情">
            <div className="flex flex-wrap gap-2">
              {MOODS.map((m) => <button key={m} type="button" className={chip(mood === m)} onClick={() => setMood(m)}>{m}</button>)}
            </div>
          </Field>
          <Field label="一句话记录"><input aria-label="打卡一句话记录" {...FIELDS.addCheckin.note} className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="今天的舞台封神了" /></Field>
          <button type="button" className={`${btnPrimary} w-full`} disabled={add.isPending} onClick={() => add.mutate()}>
            {add.isPending ? "打卡中…" : "记录这次应援"}
          </button>
        </div>
      </div>
      {checkins.length > 0 && (
        <ul className="mt-3 space-y-2">
          {checkins.slice(0, 30).map((c) => (
            <li key={c.id} className="flex items-center gap-3 rounded-3xl bg-[var(--surface)] px-4 py-3 text-sm shadow-sm">
              <span aria-hidden>💗</span>
              <div className="min-w-0 flex-1">
                <p><strong>{c.kind}</strong> · {c.mood} <span className="text-[var(--dim)]">{fmtDate(c.date)}</span></p>
                {c.note && <p className="text-[var(--dim)]">{c.note}</p>}
              </div>
              <button type="button" className="text-[var(--dim)]" aria-label={`删除${fmtDate(c.date)}的${c.kind}打卡`} onClick={() => onDelete(c.id)}>删除</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function WishForm({ initial, onClose, onDone, onError }: {
  initial: Wish | null; onClose: () => void; onDone: () => void; onError: (e: unknown) => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [category, setCategory] = useState(initial?.category ?? "生活");
  const [status, setStatus] = useState<Wish["status"]>(initial?.status ?? "todo");
  const [priority, setPriority] = useState(initial?.priority ?? 2);
  const [targetDate, setTargetDate] = useState(initial?.targetDate ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [error, setError] = useState("");
  const photo = usePhoto(initial?.photoKey ?? null, initial?.photoUrl ?? null, onError);
  const save = useMutation({
    mutationFn: () => api.saveWish({
      id: initial?.id ?? null, title: title.trim(), category, status, priority,
      targetDate, note: note.trim(), photoKey: photo.photoKey,
      doneDate: status === "done" ? (initial?.doneDate || todayStr()) : "",
    }),
    onSuccess: onDone, onError,
  });
  const submit = () => {
    if (!title.trim()) { setError("先写下想做的事吧。"); return; }
    setError(""); save.mutate();
  };
  return (
    <Sheet title={initial ? "编辑愿望" : "加一件想做的事"} onClose={onClose}>
      <div className="space-y-3">
        <Field label="想做什么">
          <input aria-label="想做什么" {...FIELDS.saveWish.title} className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="比如：去海边看一次日落" />
        </Field>
        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
        <Field label="分类">
          <div className="flex flex-wrap gap-2">{WISH_CATS.map((c) => <button key={c} type="button" className={chip(category === c)} onClick={() => setCategory(c)}>{c}</button>)}</div>
        </Field>
        <Field label="状态">
          <div className="flex gap-2">
            {(Object.keys(STATUS_LABEL) as Wish["status"][]).map((s) => (
              <button key={s} type="button" className={chip(status === s)} onClick={() => setStatus(s)}>{STATUS_LABEL[s]}</button>
            ))}
          </div>
        </Field>
        <Field label="想做的程度">
          <div className="flex gap-2">
            {[[1, "随缘"], [2, "想做"], [3, "超想做"]].map(([n, label]) => (
              <button key={n} type="button" className={chip(priority === n)} onClick={() => setPriority(Number(n))}>{label}</button>
            ))}
          </div>
        </Field>
        <Field label="目标日期（可选）"><input aria-label="目标日期" type="date" className={inputCls} value={targetDate} onChange={(e) => setTargetDate(e.target.value)} /></Field>
        <Field label="备注 / 回忆"><textarea aria-label="愿望备注" {...FIELDS.saveWish.note} className={inputCls} rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="计划、感受，或者完成那天的故事" /></Field>
        <PhotoPicker preview={photo.preview} busy={photo.busy} onPick={photo.pick} />
        <button type="button" className={`${btnPrimary} w-full`} disabled={save.isPending || photo.busy} onClick={submit}>
          {save.isPending ? "保存中…" : "保存愿望"}
        </button>
      </div>
    </Sheet>
  );
}

function EventForm({ initial, onClose, onDone, onError }: {
  initial: EventItem | null; onClose: () => void; onDone: () => void; onError: (e: unknown) => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [kind, setKind] = useState(initial?.kind ?? "演出");
  const [date, setDate] = useState(initial?.date ?? todayStr(7));
  const [time, setTime] = useState(initial?.time ?? "");
  const [location, setLocation] = useState(initial?.location ?? "");
  const [ticketStatus, setTicketStatus] = useState(initial?.ticketStatus ?? "未购票");
  const [note, setNote] = useState(initial?.note ?? "");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveEvent({
      id: initial?.id ?? null, title: title.trim(), kind, date, time,
      location: location.trim(), ticketStatus, note: note.trim(),
    }),
    onSuccess: onDone, onError,
  });
  const submit = () => {
    if (!title.trim()) { setError("先写活动名称吧。"); return; }
    if (!date) { setError("请选择活动日期。"); return; }
    setError(""); save.mutate();
  };
  return (
    <Sheet title={initial ? "编辑活动" : "添加活动日程"} onClose={onClose}>
      <div className="space-y-3">
        <Field label="活动名称"><input aria-label="活动名称" {...FIELDS.saveEvent.title} className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="比如：巡演上海站" /></Field>
        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
        <Field label="类型">
          <div className="flex flex-wrap gap-2">{EVENT_KINDS.map((k) => <button key={k} type="button" className={chip(kind === k)} onClick={() => setKind(k)}>{k}</button>)}</div>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="日期"><input aria-label="活动日期" type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="时间（可选）"><input aria-label="活动时间" type="time" className={inputCls} value={time} onChange={(e) => setTime(e.target.value)} /></Field>
        </div>
        <Field label="地点 / 平台"><input aria-label="活动地点" {...FIELDS.saveEvent.location} className={inputCls} value={location} onChange={(e) => setLocation(e.target.value)} placeholder="体育馆 / 线上直播间" /></Field>
        <Field label="票务状态">
          <div className="flex flex-wrap gap-2">{TICKET.map((t) => <button key={t} type="button" className={chip(ticketStatus === t)} onClick={() => setTicketStatus(t)}>{t}</button>)}</div>
        </Field>
        <Field label="备注"><textarea aria-label="活动备注" {...FIELDS.saveEvent.note} className={inputCls} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="座位、集合点、要带的东西…" /></Field>
        <button type="button" className={`${btnPrimary} w-full`} disabled={save.isPending} onClick={submit}>
          {save.isPending ? "保存中…" : "保存活动"}
        </button>
      </div>
    </Sheet>
  );
}

function MerchForm({ initial, onClose, onDone, onError }: {
  initial: Merch | null; onClose: () => void; onDone: () => void; onError: (e: unknown) => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [category, setCategory] = useState(initial?.category ?? "周边");
  const [price, setPrice] = useState(initial ? String(initial.priceCents / 100) : "");
  const [quantity, setQuantity] = useState(initial?.quantity ?? 1);
  const [status, setStatus] = useState<Merch["status"]>(initial?.status ?? "owned");
  const [acquiredDate, setAcquiredDate] = useState(initial?.acquiredDate ?? todayStr());
  const [note, setNote] = useState(initial?.note ?? "");
  const [error, setError] = useState("");
  const photo = usePhoto(initial?.photoKey ?? null, initial?.photoUrl ?? null, onError);
  const save = useMutation({
    mutationFn: () => api.saveMerch({
      id: initial?.id ?? null, name: name.trim(), category,
      priceCents: Math.round((parseFloat(price) || 0) * 100), quantity, status,
      acquiredDate: status === "owned" ? acquiredDate : "", note: note.trim(), photoKey: photo.photoKey,
    }),
    onSuccess: onDone, onError,
  });
  const submit = () => {
    if (!name.trim()) { setError("先写周边名称吧。"); return; }
    if (price && (Number.isNaN(parseFloat(price)) || parseFloat(price) < 0)) { setError("价格请填 0 以上的数字。"); return; }
    setError(""); save.mutate();
  };
  return (
    <Sheet title={initial ? "编辑周边" : "记一件周边"} onClose={onClose}>
      <div className="space-y-3">
        <Field label="周边名称"><input aria-label="周边名称" {...FIELDS.saveMerch.name} className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="比如：二巡限定小卡" /></Field>
        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
        <Field label="分类">
          <div className="flex flex-wrap gap-2">{MERCH_CATS.map((c) => <button key={c} type="button" className={chip(category === c)} onClick={() => setCategory(c)}>{c}</button>)}</div>
        </Field>
        <Field label="状态">
          <div className="flex gap-2">
            <button type="button" className={chip(status === "owned")} onClick={() => setStatus("owned")}>已入手</button>
            <button type="button" className={chip(status === "wishlist")} onClick={() => setStatus("wishlist")}>种草中</button>
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="单价（元）"><input aria-label="单价（元）" type="number" inputMode="decimal" className={inputCls} value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" /></Field>
          <Field label="数量"><input aria-label="数量" {...FIELDS.saveMerch.quantity} type="number" inputMode="numeric" className={inputCls} value={quantity} onChange={(e) => setQuantity(Math.max(1, Math.min(999, Number(e.target.value) || 1)))} /></Field>
        </div>
        {status === "owned" && (
          <Field label="入手日期"><input aria-label="入手日期" type="date" className={inputCls} value={acquiredDate} onChange={(e) => setAcquiredDate(e.target.value)} /></Field>
        )}
        <Field label="备注"><textarea aria-label="周边备注" {...FIELDS.saveMerch.note} className={inputCls} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="版本、入手渠道、摆放位置…" /></Field>
        <PhotoPicker preview={photo.preview} busy={photo.busy} onPick={photo.pick} />
        <button type="button" className={`${btnPrimary} w-full`} disabled={save.isPending || photo.busy} onClick={submit}>
          {save.isPending ? "保存中…" : "保存周边"}
        </button>
      </div>
    </Sheet>
  );
}
