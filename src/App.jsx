import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Lock, Video, Folder, ChevronDown, Home, Dumbbell, User, Plus, Check, Flame, Droplets, Moon, BookOpen, Library, Power, ListChecks, Link2, Paperclip, Undo2, Redo2, Highlighter, Footprints, Play, ChevronLeft, Users, ClipboardList, Trash2, Calendar, ChevronRight } from "lucide-react";
import { CLOUD, hasAuth, signIn, signOut, trainerPoll, trainerInit, trainerSave, trainerLogsPatch, clientGet, clientPatch, diff, mergePatch, secret, uploadMaterial, deleteMaterial } from "./cloud.js";

const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const today = () => fmt(new Date());
const shift = (s, n) => { const d = new Date(s + "T00:00:00"); d.setDate(d.getDate() + n); return fmt(d); };
const dayStr = (off) => shift(today(), off);
const ym = (s) => s.slice(0, 7);
const tok = (c) => c.token || c.id; // секретный код в персональной ссылке клиента
const exKey = (e) => e.libId || e.name.trim().toLowerCase(); // ключ упражнения для рабочих весов
const assign = (d, cid, e, w) => { const it = (((d.weights ||= {})[cid] ||= {})[exKey(e)] ||= { name: e.name, hist: [] }); if (it.hist.at(-1)?.w !== +w) it.hist.push({ date: today(), w: +w }); };
const assignAt = (d, cid, e, w, date) => { const it = (((d.weights ||= {})[cid] ||= {})[exKey(e)] ||= { name: e.name, hist: [] }); const i = it.hist.findIndex((h) => h.date === date); if (i >= 0) it.hist[i].w = +w; else it.hist.push({ date, w: +w }); it.hist.sort((a, b) => a.date.localeCompare(b.date)); };
const awOn = (W, e, date) => { let r; (W?.[exKey(e)]?.hist || []).forEach((h) => { if (h.date <= date) r = h.w; }); return r; };
const linkOf = (c) => `${window.location.origin}${window.location.pathname}#c/${tok(c)}`;
const isMissed = (p, L) => !L.done?.[p.id] && (!!L.missed?.[p.id] || p.date < today());
const ONB = Object.fromEntries(["home", "habits", "ring", "calendar", "workouts", "workout", "memos", "measures", "progress", "achievements"].map((k) => [k, `/onb-${k}.webp`])); // скриншоты для приветствия и онбординга: public/onb-*.webp
const TRAINER_PHOTO = "/trainer.webp"; // фото на приветственном экране: public/trainer.webp
const pm = (m, n) => { const d = new Date(m + "-01T00:00:00"); d.setMonth(d.getMonth() - n); return fmt(d).slice(0, 7); };
const fileToUrl = (f) => new Promise((res) => { const r = new FileReader(); r.onload = () => { const im = new Image(); im.onload = () => { const k = Math.min(1, 700 / im.width), c = document.createElement("canvas"); c.width = im.width * k; c.height = im.height * k; c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL("image/jpeg", 0.75)); }; im.src = r.result; }; r.readAsDataURL(f); });

function achievements(me, L, plans) {
  const hb = habitsOf(me), gl = (k) => hb.find((h) => h[0] === k)?.[2];
  const days = L.days || {};
  const has = (pred, s) => days[s] && pred(days[s]);
  const run = (pred) => { let best = 0; Object.keys(days).forEach((s) => { let c = 0; while (has(pred, shift(s, -c))) c++; best = Math.max(best, c); }); return best; };
  const wk = {}; Object.keys(days).forEach((s) => { if (gl("steps") && days[s].steps >= gl("steps")) { const k = shift(s, -((new Date(s + "T00:00:00").getDay() + 6) % 7)); wk[k] = (wk[k] || 0) + 1; } });
  const byM = {}; plans.forEach((p) => { (byM[ym(p.date)] ||= []).push(p); });
  const g = {}; (L.wlog || []).forEach((e) => { g[e.name] ||= {}; g[e.name][e.m] = Math.max(g[e.name][e.m] || 0, e.w); });

  return [
    { e: "👟", t: "Первый шаг", d: "Заполнить профиль и выполнить первую тренировку", ok: !!me.name && Object.keys(L.done || {}).length > 0 },
    { e: "💧", t: "Водная стихия", d: "Выполнить норму воды 7 дней подряд", ok: !!gl("water") && run((v) => v.water >= gl("water")) >= 7 },
    { e: "⚡️", t: "Машина шагов", d: "Набрать целевое количество шагов 5 дней за неделю", ok: Object.values(wk).some((c) => c >= 5) },
    { e: "🌟", t: "Идеальная неделя", d: "Закрыть все привычки все 7 дней без пропусков", ok: hb.length > 0 && run((v) => hb.every(([k, , g]) => (v[k] || 0) >= g)) >= 7 },
    { e: "🛡️", t: "Железный характер", d: "Завершить все запланированные силовые за месяц", ok: Object.values(byM).some((a) => a.every((p) => L.done?.[p.id])) },
    { e: "🏋️‍♀️", t: "Повелитель весов", d: "Увеличить рабочий вес в любом упражнении по сравнению с прошлым месяцем", ok: Object.values(g).some((mm) => { const k = Object.keys(mm).sort(); return k.some((m, i) => i && mm[m] > mm[k[i - 1]]); }) },
    { e: "🔥", t: "Преодоление", d: "Отметить сложность «Тяжело» (8–10) и дойти до конца тренировки", ok: !!L.hard },
    { e: "📸", t: "Хранитель истории", d: "Внести первые замеры тела", ok: Object.keys(L.measures || {}).length > 0 },
    { e: "✨", t: "Новая версия", d: "Вносить замеры 3 месяца подряд", ok: Object.keys(L.measures || {}).some((m) => [0, 1, 2].every((n) => L.measures?.[pm(m, n)])) },
  ];
}
const uid = () => Math.random().toString(36).slice(2, 9);

const DN = { 1: "Пн", 2: "Вт", 3: "Ср", 4: "Чт", 5: "Пт", 6: "Сб", 0: "Вс" };
const dateRu = (d) => new Date(d + "T00:00:00").toLocaleDateString("ru-RU", { weekday: "short", day: "numeric", month: "short" });
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const monLabel = (m) => cap(new Date(m + "-01T00:00:00").toLocaleDateString("ru-RU", { month: "long", year: "numeric" }).replace(/\s*г\.$/, ""));
const dayLong = (d) => cap(new Date(d + "T00:00:00").toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" }));
const nf = (x) => String(Math.round(x * 10) / 10).replace(".", ",");
const mnum = (v) => (v === "" || v == null || isNaN(+v) ? null : +v);
// «вес-повторы/повторы;вес-повторы»: 60-10/10;65-10. Старый вид 60-8-8-8 тоже читается.
const parseFact = (str) => {
  const gs = String(str || "").replace(/\s+/g, "").replace(/,/g, ".").split(";").map((g) => g.split("-").filter(Boolean)).map((t) => { const w = parseFloat(t[0]); if (!(w > 0)) return null; const reps = t.slice(1).flatMap((x) => x.split("/")).map((n) => Math.round(+n)).filter((n) => n > 0 && n < 100); return { w, reps }; }).filter(Boolean);
  const sets = gs.flatMap((g) => (g.reps.length ? g.reps.map((r) => ({ w: g.w, r })) : [{ w: g.w, r: null }]));
  if (!gs.length) return { sets: [], maxW: null, text: "", reps: "" };
  return { sets, maxW: Math.max(...gs.map((g) => g.w)), text: gs.map((g) => `${String(g.w).replace(".", ",")}${g.reps.length ? "-" + g.reps.join("/") : ""}`).join(";"), reps: sets.map((x) => x.r).filter(Boolean).join("-") };
};
const delta = (a, b, u) => { const d = Math.round((a - b) * 10) / 10; return d === 0 ? "без изменений" : `${d > 0 ? "+" : "−"}${nf(Math.abs(d))} ${u}`; };
// «3×10 · 40 кг» из структурных полей упражнения (подходы, повторы, вес)
const scheme = (e, w) => [e.rp ? `${e.rp} повт.` : e.sets && e.reps ? `${e.sets}×${e.reps}` : e.reps ? `${e.reps} повт.` : e.sets ? `${e.sets} подх.` : "", w != null && w !== "" ? `${w} кг` : ""].filter(Boolean).join(" · ");
const MEASURE_FIELDS = [["height", "Рост", "см"], ["weight", "Вес", "кг"], ["neck", "Шея", "см"], ["shoulders", "Плечи", "см"], ["chest", "Грудь", "см"], ["arm", "Рука", "см"], ["waist", "Талия", "см"], ["hips", "Бёдра", "см"], ["thigh", "Нога", "см"], ["calf", "Икра", "см"], ["muscle", "Мышечная масса (InBody)", "кг"], ["fat", "Жир (InBody)", "%"]];
const MEASURE_MEMO_ID = "track-progress"; // памятка, на которую ведёт ссылка «Как делать замеры?»

// Стартовые шаблоны программ — ЗАГОТОВКИ, замените на свои (можно менять, удалять и сохранять свои из конструктора).
// Дни: 1 = Пн … 6 = Сб, 0 = Вс. Упражнение: [название, комментарий]. Названия попадают в библиотеку упражнений — добавьте им видео один раз.
const TPL_SEED = [
  { id: "tpl-full3", name: "Фулбади · 3 дня", wk: {
    1: { title: "Фулбади A", ex: [["Приседания со штангой", "3×8–10"], ["Жим штанги лёжа", "3×8–10"], ["Тяга верхнего блока", "3×10–12"], ["Жим гантелей сидя", "3×10"], ["Планка", "3×40 сек"]] },
    3: { title: "Фулбади B", ex: [["Румынская тяга", "3×8–10"], ["Жим гантелей на наклонной", "3×10"], ["Тяга гантели в наклоне", "3×10–12 на каждую"], ["Выпады с гантелями", "3×10 на каждую"], ["Скручивания на пресс", "3×15"]] },
    5: { title: "Фулбади C", ex: [["Жим ногами", "3×10–12"], ["Отжимания", "3×максимум"], ["Тяга горизонтального блока", "3×10–12"], ["Разведение гантелей в стороны", "3×12–15"], ["Гиперэкстензия", "3×12–15"]] } } },
  { id: "tpl-ul4", name: "Верх / низ · 4 дня", wk: {
    1: { title: "Верх A", ex: [["Жим штанги лёжа", "4×6–8"], ["Тяга горизонтального блока", "3×8–10"], ["Жим гантелей сидя", "3×8–10"], ["Тяга верхнего блока", "3×10–12"], ["Сгибание рук с гантелями", "3×10–12"], ["Разгибание рук на блоке", "3×10–12"]] },
    2: { title: "Низ A", ex: [["Приседания со штангой", "4×6–8"], ["Румынская тяга", "3×8–10"], ["Жим ногами", "3×10–12"], ["Сгибание ног лёжа", "3×10–12"], ["Подъём на носки стоя", "4×12–15"], ["Планка", "3×40 сек"]] },
    4: { title: "Верх B", ex: [["Жим гантелей на наклонной", "4×8–10"], ["Тяга гантели в наклоне", "3×8–10 на каждую"], ["Сведение рук в бабочке", "3×12–15"], ["Тяга верхнего блока", "3×10–12"], ["Разведение гантелей в стороны", "3×12–15"], ["Сгибание рук с гантелями", "3×10–12"]] },
    5: { title: "Низ B", ex: [["Выпады с гантелями", "3×10 на каждую"], ["Ягодичный мостик", "4×10–12"], ["Жим ногами", "3×12–15"], ["Сгибание ног лёжа", "3×12"], ["Подъём на носки стоя", "4×15"], ["Скручивания на пресс", "3×15"]] } } },
  { id: "tpl-ppl3", name: "Push / Pull / Legs · 3 дня", wk: {
    1: { title: "Push", ex: [["Жим штанги лёжа", "4×6–8"], ["Жим гантелей на наклонной", "3×8–10"], ["Жим гантелей сидя", "3×8–10"], ["Разведение гантелей в стороны", "3×12–15"], ["Разгибание рук на блоке", "3×10–12"]] },
    3: { title: "Pull", ex: [["Тяга верхнего блока", "4×8–10"], ["Тяга горизонтального блока", "3×8–10"], ["Тяга гантели в наклоне", "3×10 на каждую"], ["Сгибание рук с гантелями", "3×10–12"], ["Гиперэкстензия", "3×12–15"]] },
    5: { title: "Legs", ex: [["Приседания со штангой", "4×6–8"], ["Румынская тяга", "3×8–10"], ["Жим ногами", "3×10–12"], ["Сгибание ног лёжа", "3×10–12"], ["Подъём на носки стоя", "4×12–15"], ["Планка", "3×40 сек"]] } } },
  { id: "tpl-new2", name: "Старт для новичка · 2 дня", wk: {
    2: { title: "Всё тело A", ex: [["Приседания с гантелью (гоблет)", "3×10–12"], ["Жим гантелей на наклонной", "3×10"], ["Тяга верхнего блока", "3×10–12"], ["Ягодичный мостик", "3×12–15"], ["Планка", "3×30 сек"]] },
    6: { title: "Всё тело B", ex: [["Жим ногами", "3×12"], ["Сведение рук в бабочке", "3×12–15"], ["Тяга горизонтального блока", "3×10–12"], ["Румынская тяга", "3×10 (лёгкий вес)"], ["Скручивания на пресс", "3×12–15"]] } } },
];

// Статьи-памятки (автор — тренер). Разметка: ## заголовок, ### подзаголовок, - список, > цитата, --- линия, **жирный**, [текст](ссылка), ![](картинка)
const MEMO_DEFS = [
  ["products", "Продукты: что покупать в Корее", "Питание", 12],
  ["nutrition-basics", "Основы питания", "Питание", 8],
  ["daily-menu", "Рацион на день", "Питание", 6],
  ["training-guide", "Как тренироваться правильно", "Тренировки", 13],
  ["body-muscles", "Мышцы тела", "Тренировки", 10],
  ["fitness-glossary", "Словарь фитнеса", "Тренировки", 8],
  ["habits-recovery", "Привычки и восстановление", "Восстановление", 6],
  ["track-progress", "Как отслеживать прогресс", "Прогресс", 8],
];
// кликабельные ссылки (кнопки Coupang) поверх страниц-картинок: { id: { номер страницы с 0: [[слева %, сверху %, ширина %, высота %, url], …] } }
const MEMO_LINKS = { products: {"2":[[10.0,22.5,30.19,3.44,"https://link.coupang.com/a/dfvGvF"],[41.49,26.67,29.08,3.44,"https://link.coupang.com/a/jw8gbwjIPs"],[10.0,30.83,28.53,3.44,"https://link.coupang.com/a/dfvpJe"],[39.83,30.83,32.97,3.44,"https://link.coupang.com/a/dfv5pV"],[10.0,35.0,41.68,3.44,"https://link.coupang.com/a/dfv7ia"],[10.0,54.58,18.34,3.44,"https://link.coupang.com/a/jw8lQjwBvE"],[29.64,54.58,32.97,3.44,"https://link.coupang.com/a/jw8oCw7VF6"],[37.6,58.75,21.49,3.44,"https://link.coupang.com/a/jw8rpYQlBA"],[10.0,62.92,27.79,3.44,"https://link.coupang.com/a/jw8zwsiCe4"]],"3":[[23.16,22.5,29.64,3.44,"https://link.coupang.com/a/jw8D24I12O"],[10.0,26.67,18.89,3.44,"https://link.coupang.com/a/jw8IlYCMy4"],[30.19,26.67,17.97,3.44,"https://link.coupang.com/a/dfvAlM"],[49.46,26.67,33.16,3.44,"https://link.coupang.com/a/jw8LTmtGKa"],[10.0,42.08,15.19,3.44,"https://link.coupang.com/a/jw8VidrEiW"],[47.42,57.5,37.6,3.44,"https://link.coupang.com/a/jw8QJoakdE"],[40.94,62.4,6.11,2.4,"https://link.coupang.com/a/jw82GawkLs"],[48.16,62.4,6.48,2.4,"https://link.coupang.com/a/jw87LbsejI"],[48.16,66.98,6.3,2.4,"https://link.coupang.com/a/jw9i0mSkwK"],[55.57,66.98,6.48,2.4,"https://link.coupang.com/a/jw9rTMn5C8"],[10.0,70.83,36.86,3.44,"https://link.coupang.com/a/jw9vyyZYcu"],[48.16,70.83,38.9,3.44,"https://link.coupang.com/a/jw9ztekAz6"]],"4":[[10.0,22.5,22.78,3.44,"https://link.coupang.com/a/dfvCeo"],[55.2,22.5,33.34,3.44,"https://link.coupang.com/a/jw9M0bCOpo"],[10.0,26.67,51.87,3.44,"https://link.coupang.com/a/jw932uRGPQ"],[10.0,35.0,20.01,3.44,"https://link.coupang.com/a/dfvBeX"],[31.31,35.0,32.23,3.44,"https://link.coupang.com/a/jxacbGSPQW"],[64.83,35.0,17.6,3.44,"https://link.coupang.com/a/dfvFac"],[10.0,46.25,39.09,3.44,"https://link.coupang.com/a/dfv1Qd"],[10.0,50.42,45.94,3.44,"https://link.coupang.com/a/dfvZQL"],[51.68,55.31,6.11,2.4,"https://link.coupang.com/a/dfwkSN"],[58.91,55.31,6.48,2.4,"https://link.coupang.com/a/dfwl6p"],[66.5,55.31,6.67,2.4,"https://link.coupang.com/a/dfwm5D"],[10.0,59.17,32.42,3.44,"https://link.coupang.com/a/jxahnhP0GO"],[10.0,70.42,23.53,3.44,"https://link.coupang.com/a/dfvm3E"],[34.83,70.42,15.75,3.44,"https://link.coupang.com/a/jw9SoQhgGa"],[10.0,81.67,16.49,3.44,"https://link.coupang.com/a/jw9UxZQRIy"],[10.0,85.83,39.27,3.44,"https://link.coupang.com/a/jw9XUUKTRI"]],"5":[[10.0,22.5,32.97,3.44,"https://link.coupang.com/a/jxaoGF3jDE"],[44.27,22.5,26.86,3.44,"https://link.coupang.com/a/jxayYIobJs"],[10.0,53.33,20.19,3.44,"https://link.coupang.com/a/dfvT1Y"],[31.49,53.33,13.89,3.44,"https://link.coupang.com/a/dfwiJO"]],"6":[[10.0,37.5,21.49,3.44,"https://link.coupang.com/a/dfvubF"],[32.79,37.5,33.9,3.44,"https://link.coupang.com/a/dfwaky"]],"7":[[10.0,52.5,24.64,3.44,"https://link.coupang.com/a/dfweHR"]],"8":[[6.67,17.6,86.69,7.08,"https://link.coupang.com/a/jxaFGTssKa"],[6.67,26.15,86.69,7.08,"https://link.coupang.com/a/jxaIQkhwaa"],[6.67,34.69,86.69,7.08,"https://link.coupang.com/a/jxaQadYEfY"],[6.67,43.23,86.69,7.08,"https://link.coupang.com/a/jxaRnZJYXI"],[6.67,51.77,86.69,7.08,"https://link.coupang.com/a/jxaSmcYlGe"],[6.67,68.85,86.69,7.08,"https://link.coupang.com/a/jxa4pDtU5I"]],"9":[[6.67,17.6,86.69,7.08,"https://link.coupang.com/a/dfvJGG"],[6.67,26.15,86.69,7.08,"https://link.coupang.com/a/dfvLJC"],[6.67,34.69,86.69,9.27,"https://link.coupang.com/a/dfvQs4"],[6.67,45.42,86.69,7.08,"https://link.coupang.com/a/dfvRZd"]],"10":[[6.67,17.6,86.69,7.08,"https://link.coupang.com/a/cndWaL"],[6.67,26.15,86.69,7.08,"https://link.coupang.com/a/jxatPdris8"],[6.67,34.69,86.69,7.08,"https://link.coupang.com/a/jxbMDRkzhQ"],[6.67,43.23,86.69,7.08,"https://link.coupang.com/a/jxbQz3MB7Q"],[6.67,51.77,86.69,7.08,"https://link.coupang.com/a/jxbS81lBBs"],[6.67,60.31,86.69,7.08,"https://link.coupang.com/a/jxbYTsLrj2"],[6.67,68.85,86.69,7.08,"https://link.coupang.com/a/jxb1BiyixU"]]} };
const ARTICLES = MEMO_DEFS.map(([id, title, cat, n]) => ({ id, title, cat, n, dir: `/memos/${id}`, link: "" }));
const OLD_MEMO_IDS = ["art1", "art2", "how-to-measure"]; // прежние памятки: заменены методичками
const memoPages = (m) => Array.from({ length: m.n || 0 }, (_, i) => `${m.dir}/${String(i + 1).padStart(2, "0")}.webp`);

const seed = {
  session: { role: "trainer", clientId: null, onboarded: false },
  clients: [{ id: "c1", name: "Алекс" }],
  plans: [{ id: "p1", clientId: "c1", date: today(), title: "Core & Strength", exercises: [
    { id: "e1", libId: "l1", name: "Жим штанги лёжа", url: "https://www.youtube.com/watch?v=rT7DgCr-3pg", comment: "3×8, контролируй негатив" },
    { id: "e2", libId: "l2", name: "Жим гантелей на наклонной", url: "", comment: "3×10" }] }],
  library: [
    { id: "l1", group: "chest", name: "Жим штанги лёжа", url: "https://www.youtube.com/watch?v=rT7DgCr-3pg", comment: "3×8, контролируй негатив" },
    { id: "l2", group: "chest", name: "Жим гантелей на наклонной", url: "", comment: "3×10" }],
  memos: ARTICLES,
  weights: {}, memosSeeded: ARTICLES.map((a) => a.id),
  logs: {}, // logs[clientId] = { days: {date:{water,steps,cal}}, done: {planId: date}, sets: {exId:{weight,rpe,ok}} }
};

function useLS(key, init) {
  const [v, setV] = useState(() => { try { return JSON.parse(localStorage.getItem(key)) || init; } catch { return init; } });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} }, [key, v]);
  useEffect(() => { const f = (e) => { if (e.key === key && e.newValue) { try { setV(JSON.parse(e.newValue)); } catch {} } }; window.addEventListener("storage", f); return () => window.removeEventListener("storage", f); }, [key]);
  return [v, setV];
}

const embed = (u) => {
  u = (u || "").trim();
  const y = u.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/|v\/))([\w-]{11})/);
  if (y) return `https://www.youtube.com/embed/${y[1]}`;
  const v = u.match(/vimeo\.com\/(?:.*\/)?(\d+)/);
  return v ? `https://player.vimeo.com/video/${v[1]}` : null;
};

/* ---------- UI primitives ---------- */
const Card = ({ className = "", ...p }) => <div className={`rounded-3xl bg-neutral-900 border border-white/5 p-4 ${className}`} {...p} />;
const Btn = ({ red = true, className = "", ...p }) => (
  <button className={`rounded-full px-5 py-3 text-sm font-semibold transition active:scale-95 ${red ? "bg-red-600 hover:bg-red-500 text-white" : "bg-neutral-800 text-neutral-200 hover:bg-neutral-700"} ${className}`} {...p} />
);
const Input = (p) => <input className="w-full rounded-2xl bg-neutral-800 px-4 py-3 text-sm text-white placeholder-neutral-500 outline-none focus:ring-2 focus:ring-red-600" {...p} />;
const InputS = ({ className = "", ...p }) => <input className={`w-full rounded-xl bg-neutral-900 px-3 py-2 text-xs text-white placeholder-neutral-500 outline-none focus:ring-2 focus:ring-red-600 ${className}`} {...p} />;
const H = ({ children }) => <h2 className="text-2xl font-extrabold tracking-tight text-white">{children}</h2>;

// Dot-matrix bar chart — signature visual from the reference
function DotBars({ data, rows = 10 }) {
  const max = Math.max(...data, 1);
  return (
    <div className="flex items-end justify-between gap-[3px]">
      {data.map((v, i) => {
        const n = Math.round((v / max) * rows);
        return (
          <div key={i} className="flex flex-col-reverse gap-[3px]">
            {Array.from({ length: rows }).map((_, j) => <span key={j} className={`h-1.5 w-1.5 rounded-full ${j < n ? "bg-red-600" : "bg-neutral-800"}`} />)}
          </div>
        );
      })}
    </div>
  );
}

function Ring({ value, max, label }) {
  const r = 42, c = 2 * Math.PI * r, p = Math.min(value / max, 1);
  return (
    <div className="relative h-28 w-28">
      <svg viewBox="0 0 100 100" className="-rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="#262626" strokeWidth="8" />
        <circle cx="50" cy="50" r={r} fill="none" stroke="#dc2626" strokeWidth="8" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - p)} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold">{value}</span><span className="text-[10px] text-neutral-500">{label}</span>
      </div>
    </div>
  );
}

/* ---------- Template editor ---------- */
function TemplateEditor({ db, set, init, onClose }) {
  const [name, setName] = useState(init?.name || "");
  const [wk, setWk] = useState(() => {
    const o = {};
    Object.entries(init?.wk || {}).forEach(([d, w]) => { o[d] = { title: w.title || "", exercises: w.exercises.map((e) => ({ ...e, id: uid() })) }; });
    return o;
  });
  const [dow, setDow] = useState(() => [1, 2, 3, 4, 5, 6, 0].find((i) => init?.wk?.[i]?.exercises?.length) ?? 1);
  const [custom, setCustom] = useState(""), [msg, setMsg] = useState(""), [sure, setSure] = useState(false);
  const cur = wk[dow] || { title: "", exercises: [] };
  const setCur = (v) => setWk({ ...wk, [dow]: { ...cur, ...v } });
  const upd = (id, patch) => setCur({ exercises: cur.exercises.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  const move = (i, dir) => { const a = [...cur.exercises], j = i + dir; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; setCur({ exercises: a }); };
  const addLib = (id) => { const l = (db.library || []).find((y) => y.id === id); if (l) setCur({ exercises: [...cur.exercises, { id: uid(), libId: l.id, name: l.name, url: l.url || "", comment: l.comment || "" }] }); };
  const addCustom = () => { const n = custom.trim(); if (!n) return; setCur({ exercises: [...cur.exercises, { id: uid(), libId: "", name: n, url: "", comment: "" }] }); setCustom(""); };
  const copyDay = (from) => { const w = wk[from]; if (!w) return; setCur({ title: w.title, exercises: w.exercises.map((e) => ({ ...e, id: uid() })) }); };
  const filled = [1, 2, 3, 4, 5, 6, 0].filter((i) => wk[i]?.exercises?.length);
  const save = () => {
    const n = name.trim(), out = {};
    filled.forEach((i) => { out[i] = { title: wk[i].title || "", exercises: wk[i].exercises.map((e) => ({ name: e.name, comment: e.comment || "", sets: e.sets || "", reps: e.reps || "", libId: e.libId || "", url: e.url || "" })) }; });
    if (!n) { setMsg("Введите название программы."); return; }
    if (!filled.length) { setMsg("Добавьте упражнения хотя бы в один день."); return; }
    set((d) => {
      d.templates ||= [];
      const i = d.templates.findIndex((t) => t.id === init?.id);
      const t = { id: i >= 0 ? d.templates[i].id : uid(), name: n, wk: out };
      if (i >= 0) d.templates[i] = t; else d.templates.push(t);
    });
    onClose();
  };
  return (
    <Card className="space-y-3">
      <button type="button" onClick={onClose} className="flex items-center text-sm text-neutral-400"><ChevronLeft size={18} />К списку программ</button>
      <H>{init ? "Редактирование программы" : "Новая программа"}</H>
      <Input placeholder="Название программы (например, Full body 3×)" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="flex justify-between">
        {[[1, "Пн"], [2, "Вт"], [3, "Ср"], [4, "Чт"], [5, "Пт"], [6, "Сб"], [0, "Вс"]].map(([i, l]) => (
          <button key={i} type="button" onClick={() => setDow(i)} className={`relative h-10 w-10 rounded-full text-sm ${dow === i ? "bg-red-600 text-white" : "bg-neutral-800 text-neutral-400"}`}>{l}
            {wk[i]?.exercises.length > 0 && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-white" />}</button>))}
      </div>
      <Input placeholder="Название тренировки (Pull & Back)" value={cur.title} onChange={(e) => setCur({ title: e.target.value })} />
      {cur.exercises.map((e, i) => (
        <div key={e.id} className="space-y-2 rounded-2xl bg-neutral-800 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 break-words text-sm font-semibold">{i + 1}. {e.name}</p>
            <div className="flex shrink-0 items-center gap-1 text-neutral-400">
              <button type="button" aria-label="Выше" disabled={i === 0} onClick={() => move(i, -1)} className="px-2 disabled:opacity-30">↑</button>
              <button type="button" aria-label="Ниже" disabled={i === cur.exercises.length - 1} onClick={() => move(i, 1)} className="px-2 disabled:opacity-30">↓</button>
              <button type="button" aria-label="Убрать упражнение" onClick={() => setCur({ exercises: cur.exercises.filter((x) => x.id !== e.id) })}><Trash2 size={16} className="text-neutral-500" /></button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="block"><span className="mb-1 block text-[11px] text-neutral-500">Подходы</span><InputS type="number" inputMode="numeric" min="1" placeholder="3" value={e.sets ?? ""} onChange={(ev) => upd(e.id, { sets: ev.target.value })} /></label>
            <label className="block"><span className="mb-1 block text-[11px] text-neutral-500">Повторения</span><InputS placeholder="8–10" value={e.reps ?? ""} onChange={(ev) => upd(e.id, { reps: ev.target.value })} /></label>
          </div>
          <InputS placeholder="Комментарий, техника" value={e.comment || ""} onChange={(ev) => upd(e.id, { comment: ev.target.value })} />
        </div>
      ))}
      {!cur.exercises.length && <p className="text-xs text-neutral-500">В этот день пока пусто — это день отдыха.</p>}
      <div className="space-y-2 rounded-2xl border border-dashed border-white/10 p-3">
        <LibPicker lib={db.library} onPick={(x) => addLib(x.id)} />
        <div className="flex gap-2">
          <Input placeholder="Или своё упражнение" value={custom} onChange={(e) => setCustom(e.target.value)} />
          <Btn red={false} className="shrink-0" onClick={addCustom}>Добавить</Btn>
        </div>
      </div>
      {!cur.exercises.length && filled.filter((i) => i !== dow).length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500"><span>Скопировать из:</span>
          {filled.filter((i) => i !== dow).map((i) => <button key={i} type="button" onClick={() => copyDay(i)} className="rounded-full bg-neutral-800 px-3 py-1 text-neutral-300">{DN[i]}</button>)}
        </div>
      )}
      {msg && <p className="rounded-2xl bg-neutral-800 px-4 py-2 text-xs text-neutral-300">{msg}</p>}
      <p className="text-xs text-neutral-500">Веса клиентов в программу не входят — их вы назначаете в конструкторе для конкретного клиента.</p>
      <div className="flex gap-2"><Btn className="flex-1" onClick={save}>Сохранить программу</Btn><Btn red={false} onClick={onClose}>Отмена</Btn></div>
    </Card>
  );
}

/* ---------- Trainer panel ---------- */
function Trainer({ db, set }) {
  const [tab, setTab] = useState("clients");
  const [open, setOpen] = useState(null);
  const [form, setForm] = useState(null);
  const [plan, setPlan] = useState({ clientId: db.clients[0]?.id || "", date: today(), weeks: 4, wk: {} });
  const [ex, setEx] = useState({ name: "", url: "", comment: "", sets: "", reps: "", w: "", libId: "" });
  useEffect(() => { if (db.clients[0] && !db.clients.some((c) => c.id === plan.clientId)) setPlan((p) => ({ ...p, clientId: db.clients[0].id })); }, [db.clients.length]);
  const [tierF, setTierF] = useState("all");
  const [arm, setArm] = useState(null), [note, setNote] = useState(""), [tplName, setTplName] = useState(""), [edT, setEdT] = useState(null);

  const addClient = () => {
    if (!form.name?.trim()) return;
    set((d) => { d.clients.push({ id: uid(), token: secret(), tg: d.clients[0]?.tg || "", name: form.name.trim() }); });
    setForm(null);
  };
  const [dow, setDow] = useState(1);
  const [copied, setCopied] = useState(false);
  const cur = plan.wk[dow] || { title: "", exercises: [] };
  const setCur = (v) => setPlan({ ...plan, wk: { ...plan.wk, [dow]: { ...cur, ...v } } });
  const savePlan = () => {
    const dates = [];
    for (let i = 0; i < plan.weeks * 7; i++) { const x = shift(plan.date, i), w = plan.wk[new Date(x + "T00:00:00").getDay()]; if (w?.exercises.length) dates.push([x, w]); }
    if (!plan.clientId || !dates.length) return;
    const ds = new Set(dates.map(([x]) => x));
    set((d) => {
      d.plans = d.plans.filter((p) => !(p.clientId === plan.clientId && ds.has(p.date) && !d.logs[plan.clientId]?.done?.[p.id]));
      dates.forEach(([date, w]) => d.plans.push({ id: uid(), clientId: plan.clientId, date, title: w.title || "Тренировка", exercises: w.exercises.map((e) => ({ ...e, id: uid() })) }));
      Object.values(plan.wk).forEach((w) => w.exercises.forEach((e) => { if (e.w) assign(d, plan.clientId, e, e.w); }));
    });
    setPlan({ ...plan, wk: {} });
    setTab("clients");
  };
  const flash = (m) => { setNote(m); setTimeout(() => setNote(""), 4500); };
  const armIt = (k) => { setArm(k); setTimeout(() => setArm((a) => (a === k ? null : a)), 4000); };
  const hasDraft = Object.values(plan.wk).some((w) => w.exercises.length);
  const firstDay = (wk) => [1, 2, 3, 4, 5, 6, 0].find((i) => wk[i]?.exercises?.length);
  const curW = (cid, e) => db.weights?.[cid]?.[exKey(e)]?.hist.at(-1)?.w ?? "";
  const loadWk = (wk, msg) => { setPlan((p) => ({ ...p, wk })); const f = firstDay(wk); if (f != null) setDow(f); flash(msg); };
  const updEx = (id, patch) => setCur({ exercises: cur.exercises.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  const applyTpl = (t) => {
    const wk = {};
    Object.entries(t.wk).forEach(([d, w]) => {
      wk[d] = { title: w.title || "", exercises: w.exercises.map((e) => {
        const l = (db.library || []).find((y) => y.id === e.libId);
        const x = { id: uid(), libId: e.libId || "", name: e.name, url: l?.url || e.url || "", comment: e.comment || l?.comment || "", sets: e.sets || "", reps: e.reps || "" };
        return { ...x, w: curW(plan.clientId, x) };
      }) };
    });
    loadWk(wk, `Загружено: «${t.name}». Измените под клиента и нажмите «Создать программу».`);
  };
  const tryTpl = (t) => { const k = "apply:" + t.id; if (hasDraft && arm !== k) { armIt(k); return; } setArm(null); applyTpl(t); };
  const delTpl = (t) => { const k = "del:" + t.id; if (arm !== k) { armIt(k); return; } setArm(null); set((d) => { d.templates = (d.templates || []).filter((x) => x.id !== t.id); }); };
  const loadClient = () => {
    const cid = plan.clientId, wk = {};
    db.plans.filter((p) => p.clientId === cid && p.date >= today()).sort((a, b) => a.date.localeCompare(b.date)).forEach((p) => {
      const dw = new Date(p.date + "T00:00:00").getDay(); if (wk[dw]) return;
      wk[dw] = { title: p.title, exercises: p.exercises.map((e) => ({ id: uid(), libId: e.libId || "", name: e.name, url: e.url || "", comment: e.comment || "", sets: e.sets || "", reps: e.reps || "", w: curW(cid, e) })) };
    });
    if (!Object.keys(wk).length) { flash("У этого клиента нет будущих тренировок."); return; }
    loadWk(wk, "Загружена текущая программа клиента. Измените и нажмите «Создать программу» — тренировки на эти даты заменятся.");
  };
  const saveTpl = () => {
    const name = tplName.trim(), wk = {};
    Object.entries(plan.wk).forEach(([d, w]) => { if (w.exercises.length) wk[d] = { title: w.title || "", exercises: w.exercises.map((e) => ({ name: e.name, comment: e.comment || "", sets: e.sets || "", reps: e.reps || "", libId: e.libId || "", url: e.url || "" })) }; });
    if (!name) { flash("Введите название шаблона."); return; }
    if (!Object.keys(wk).length) { flash("Сначала добавьте упражнения хотя бы в один день."); return; }
    set((d) => { d.templates ||= []; const i = d.templates.findIndex((t) => t.name.trim().toLowerCase() === name.toLowerCase()); const t = { id: i >= 0 ? d.templates[i].id : uid(), name, wk }; if (i >= 0) d.templates[i] = t; else d.templates.push(t); });
    setTplName(""); flash(`Шаблон «${name}» сохранён. Веса клиентов в шаблон не попадают.`);
  };
  const client = db.clients.find((c) => c.id === open);

  return (
    <div className="space-y-5">
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {[["clients", "Клиенты", Users], ["builder", "Конструктор", ClipboardList], ["library", "Библиотека", Library], ["memos", "Методички", BookOpen], ["access", "Доступ", Power]].map(([k, l, I]) => (
          <button key={k} onClick={() => { setTab(k); setOpen(null); }} className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm ${tab === k ? "bg-white text-black" : "bg-neutral-900 text-neutral-400"}`}><I size={16} />{l}</button>
        ))}
      </div>

      {tab === "clients" && !client && !form && (<>
        <div className="flex items-center justify-between"><H>Клиенты</H><Btn onClick={() => setForm({ name: "" })}><Plus size={16} className="mr-1 inline" />Добавить клиента</Btn></div>
        <div className="flex gap-2 text-sm">{[["all", "Все"], ["coaching", "Ведение"], ["program", "Программа"]].map(([k, l]) => <button key={k} type="button" onClick={() => setTierF(k)} className={`rounded-full px-4 py-1.5 ${tierF === k ? "bg-white text-black" : "bg-neutral-900 text-neutral-400"}`}>{l}</button>)}</div>
        <div className="grid gap-3 sm:grid-cols-2">
          {db.clients.filter((c) => tierF === "all" || tierOf(c) === tierF).map((c) => (
            <Card key={c.id} onClick={() => setOpen(c.id)} className="cursor-pointer hover:border-red-600/50">
              <div className="flex items-center justify-between">
                <div><p className="flex flex-wrap items-center gap-2 text-lg font-bold">{c.name}<span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${tierOf(c) === "coaching" ? "bg-red-600/20 text-red-400" : "bg-neutral-800 text-neutral-400"}`}>{tierOf(c) === "coaching" ? "Ведение" : "Программа"}</span></p><p className="text-sm text-neutral-500">{c.age} лет · {db.plans.filter((p) => p.clientId === c.id).length} тренировок{c.active === false && " · доступ закрыт"}</p></div>
                <ChevronRight className="text-neutral-600" />
              </div>
            </Card>
          ))}
        </div>
      </>)}

      {tab === "clients" && form && (
        <Card className="space-y-3">
          <H>Новый клиент</H>
          {[["name", "Имя"]].map(([k, l]) => (
            <Input key={k} placeholder={l} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
          ))}
          <div className="flex gap-2"><Btn onClick={addClient}>Сохранить</Btn><Btn red={false} onClick={() => setForm(null)}>Отмена</Btn></div>
        </Card>
      )}

      {tab === "clients" && client && (<>
        <button onClick={() => setOpen(null)} className="flex items-center text-sm text-neutral-400"><ChevronLeft size={18} />Назад</button>
        <H>{client.name}</H>
        <Card className="space-y-2">
          <p className="text-sm text-neutral-400">Персональная ссылка клиента</p>
          <p className="break-all text-xs text-neutral-300">{linkOf(client)}</p>
          <Btn onClick={() => { navigator.clipboard?.writeText(linkOf(client)); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>{copied ? "Скопировано" : "Скопировать ссылку"}</Btn>
        </Card>
        <TierPanel key={"t" + client.id} set={set} client={client} />
        <MacrosPanel key={"m" + client.id} set={set} client={client} />
        <GoalsPanel key={client.id} set={set} client={client} />
        <ExtendPanel key={"x" + client.id} db={db} set={set} client={client} />
        <ClientCalendar db={db} set={set} client={client} />
        <WeightsPanel db={db} set={set} client={client} />
        <Card className="space-y-3">
          <p className="font-semibold">Замеры клиента</p>
          <MeasureProgress L={db.logs[client.id]} />
          <MeasureHistory L={db.logs[client.id]} />
        </Card>
        <DeleteClient key={"d" + client.id} client={client} set={set} onDone={() => setOpen(null)} />
      </>)}

      {tab === "library" && <LibraryTab db={db} set={set} />}
      {tab === "memos" && <MemosTab db={db} set={set} />}
      {tab === "access" && <AccessTab db={db} set={set} />}
      {tab === "builder" && edT && <TemplateEditor key={edT.id || "new"} db={db} set={set} init={edT.id ? edT : null} onClose={() => setEdT(null)} />}
      {tab === "builder" && !edT && (
        <div className="space-y-5">
          <Card className="space-y-2">
            <div className="flex items-center justify-between gap-2"><p className="font-semibold">Готовые программы</p><Btn red={false} className="shrink-0 !px-4 !py-2" onClick={() => setEdT({})}><Plus size={14} className="mr-1 inline" />Новая</Btn></div>
            <p className="text-xs text-neutral-500">Выберите шаблон — он загрузится в конструктор ниже. Для каждого клиента его можно менять: упражнения, подходы, веса.</p>
            {(db.templates || []).map((t) => {
              const n = Object.values(t.wk).reduce((a, w) => a + w.exercises.length, 0), days = [1, 2, 3, 4, 5, 6, 0].filter((i) => t.wk[i]?.exercises?.length).map((i) => DN[i]).join(" · ");
              return (
                <div key={t.id} className="flex items-center gap-2 rounded-2xl bg-neutral-800 px-3 py-2">
                  <div className="min-w-0 flex-1"><p className="break-words font-medium leading-snug">{t.name}</p><p className="text-xs text-neutral-500">{days} · {n} упр.</p></div>
                  <button type="button" onClick={() => setEdT(t)} className="shrink-0 rounded-full px-2 py-1.5 text-xs text-neutral-300 underline underline-offset-4">Изменить</button>
                  <Btn className="shrink-0 !px-4 !py-2" onClick={() => tryTpl(t)}>{arm === "apply:" + t.id ? "Заменить черновик?" : "Загрузить"}</Btn>
                  <button type="button" onClick={() => delTpl(t)} aria-label="Удалить шаблон" className={`shrink-0 rounded-full px-2 py-1.5 text-xs ${arm === "del:" + t.id ? "bg-red-600 text-white" : "text-neutral-500"}`}>{arm === "del:" + t.id ? "Удалить?" : <Trash2 size={16} />}</button>
                </div>);
            })}
            {!(db.templates || []).length && <p className="text-sm text-neutral-500">Программ пока нет. Нажмите «Новая» или сохраните собранную ниже неделю как шаблон.</p>}
          </Card>
          <Card className="space-y-3">
            <H>Программа на неделю</H>
            <select className="w-full rounded-2xl bg-neutral-800 px-4 py-3 text-sm" value={plan.clientId} onChange={(e) => setPlan({ ...plan, clientId: e.target.value })}>
              {db.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <button type="button" onClick={loadClient} className="text-sm text-red-500 underline underline-offset-4">Загрузить текущую программу клиента</button>
            {note && <p className="rounded-2xl bg-neutral-800 px-4 py-2 text-xs text-neutral-300">{note}</p>}
            <div className="flex flex-wrap items-center gap-2 text-sm text-neutral-400">
              <span>Старт</span><input type="date" className="rounded-2xl bg-neutral-800 px-4 py-3 text-white [color-scheme:dark]" value={plan.date} onChange={(e) => setPlan({ ...plan, date: e.target.value })} />
              <span>на</span><input type="number" min="1" max="12" value={plan.weeks} onChange={(e) => setPlan({ ...plan, weeks: +e.target.value || 1 })} className="w-16 rounded-2xl bg-neutral-800 px-3 py-3 text-white" /><span>нед.</span>
            </div>
            <div className="flex justify-between">
              {[[1, "Пн"], [2, "Вт"], [3, "Ср"], [4, "Чт"], [5, "Пт"], [6, "Сб"], [0, "Вс"]].map(([i, l]) => (
                <button key={i} onClick={() => setDow(i)} className={`relative h-10 w-10 rounded-full text-sm ${dow === i ? "bg-red-600 text-white" : "bg-neutral-800 text-neutral-400"}`}>{l}
                  {plan.wk[i]?.exercises.length > 0 && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-white" />}</button>))}
            </div>
            <Input placeholder="Название тренировки (Pull & Back)" value={cur.title} onChange={(e) => setCur({ title: e.target.value })} />
            {cur.exercises.map((e) => (
              <div key={e.id} className="space-y-2 rounded-2xl bg-neutral-800 p-3">
                <div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold">{e.name}</p><button type="button" aria-label="Убрать упражнение" onClick={() => setCur({ exercises: cur.exercises.filter((x) => x.id !== e.id) })}><Trash2 size={16} className="text-neutral-500" /></button></div>
                <div className="grid grid-cols-3 gap-2">
                  <label className="block"><span className="mb-1 block text-[11px] text-neutral-500">Подходы</span><InputS type="number" inputMode="numeric" min="1" placeholder="3" value={e.sets ?? ""} onChange={(ev) => updEx(e.id, { sets: ev.target.value })} /></label>
                  <label className="block"><span className="mb-1 block text-[11px] text-neutral-500">Повторения</span><InputS placeholder="8–10" value={e.reps ?? ""} onChange={(ev) => updEx(e.id, { reps: ev.target.value })} /></label>
                  <label className="block"><span className="mb-1 block text-[11px] text-neutral-500">Вес, кг</span><InputS type="number" step="0.5" inputMode="decimal" placeholder="40" value={e.w ?? ""} onChange={(ev) => updEx(e.id, { w: ev.target.value })} /></label>
                </div>
                <InputS placeholder="Комментарий, техника" value={e.comment || ""} onChange={(ev) => updEx(e.id, { comment: ev.target.value })} />
              </div>
            ))}
            {!cur.exercises.length && <p className="text-xs text-neutral-500">В этот день пока пусто — это день отдыха.</p>}
            <div className="space-y-2 rounded-2xl border border-dashed border-white/10 p-3">
              <LibPicker lib={db.library} label="Выбрать из библиотеки:" onPick={(x) => setEx({ ...ex, libId: x.id, name: x.name, url: x.url || "", comment: x.comment || "" })} />
              <Input placeholder="Упражнение" value={ex.name} onChange={(e) => setEx({ ...ex, name: e.target.value })} />
              <Input placeholder="Ссылка YouTube / Vimeo" value={ex.url} onChange={(e) => setEx({ ...ex, url: e.target.value })} />
              <div className="grid grid-cols-3 gap-2">
                <label className="block"><span className="mb-1 block text-[11px] text-neutral-500">Подходы</span><Input type="number" inputMode="numeric" min="1" placeholder="3" value={ex.sets} onChange={(e) => setEx({ ...ex, sets: e.target.value })} /></label>
                <label className="block"><span className="mb-1 block text-[11px] text-neutral-500">Повторения</span><Input placeholder="8–10" value={ex.reps} onChange={(e) => setEx({ ...ex, reps: e.target.value })} /></label>
                <label className="block"><span className="mb-1 block text-[11px] text-neutral-500">Вес, кг</span><Input type="number" step="0.5" inputMode="decimal" placeholder="40" value={ex.w} onChange={(e) => setEx({ ...ex, w: e.target.value })} /></label>
              </div>
              <Input placeholder="Комментарий (техника, отдых)" value={ex.comment} onChange={(e) => setEx({ ...ex, comment: e.target.value })} />
              <Btn red={false} onClick={() => { if (ex.name) { setCur({ exercises: [...cur.exercises, { ...ex, id: uid() }] }); setEx({ name: "", url: "", comment: "", sets: "", reps: "", w: "", libId: "" }); } }}>Добавить упражнение в этот день</Btn>
            </div>
            <p className="text-xs text-neutral-500">Белая точка на дне — упражнения добавлены. Уже выполненные тренировки при пересоздании не удаляются.</p>
            <Btn onClick={savePlan} className="w-full">Создать программу</Btn>
            <div className="space-y-2 border-t border-white/5 pt-3">
              <Input placeholder="Название шаблона" value={tplName} onChange={(e) => setTplName(e.target.value)} />
              <Btn red={false} className="w-full" onClick={saveTpl}>Сохранить как шаблон</Btn>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

/* ---------- Client cabinet ---------- */
function Login({ invalid }) {
  return (
    <div className="mx-auto max-w-sm space-y-4 pt-10">
      <h1 className="text-4xl font-extrabold leading-tight">{invalid ? "Ссылка не найдена" : "Вход по персональной ссылке"}</h1>
      <p className="text-neutral-400">{invalid ? "Проверь, что скопировал ссылку целиком, или попроси тренера прислать её ещё раз." : "Открой ссылку, которую прислал тренер, — она ведёт сразу в твой кабинет."}</p>
    </div>
  );
}

function Welcome({ set }) {
  return (
    <div className="mx-auto flex min-h-[85vh] max-w-sm flex-col">
      <div className="relative overflow-hidden rounded-3xl border border-white/5 bg-neutral-900 bg-[radial-gradient(ellipse_at_50%_35%,rgba(220,38,38,0.45),transparent_65%)]">
        <img src={TRAINER_PHOTO} alt="Югай Антон" className="aspect-[4/5] w-full object-contain object-bottom" />
        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-neutral-950 via-neutral-950/60 to-transparent" />
        <div className="absolute bottom-4 left-5 right-5">
          <p className="text-3xl font-extrabold leading-tight">Югай Антон</p>
          <p className="text-sm font-medium text-red-500">Твой друг и тренер</p>
        </div>
      </div>
      <div className="space-y-4 py-6 text-[15px] leading-relaxed text-neutral-300">
        <p className="text-lg font-semibold text-white">Привет! Я Югай Антон — твой друг и тренер.</p>
        <p>За моими плечами — 9 лет стажа в спорте и постоянное погружение в биомеханику, физиологию и нутрициологию.</p>
        <p>Мой главный принцип — никакой «воды» и мифов, только тренировки по науке. Мы будем работать на результат без изнурительного голода и травм, опираясь на реальные данные вашего организма, цифры и системный подход.</p>
        <p className="font-semibold text-white">Готовы построить тело своей мечты осознанно? Давайте начнем! 🚀</p>
      </div>
      <div className="mb-6 rounded-3xl border border-white/5 bg-neutral-900 p-4">
        <p className="font-semibold text-white">Что тебя ждёт в приложении</p>
        <div className="-mx-1 mt-3 flex items-start snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2">
          {[["home", "Тренировка на сегодня"], ["habits", "Привычки каждый день"], ["achievements", "Достижения"]].map(([k, t]) => (
            <div key={k} className="w-56 shrink-0 snap-start space-y-1.5">
              <div className="overflow-hidden rounded-2xl border border-white/10 bg-neutral-950 p-1"><img src={ONB[k]} alt={t} className="w-full rounded-xl" /></div>
              <p className="text-center text-xs text-neutral-400">{t}</p>
            </div>))}
        </div>
        <p className="text-center text-[11px] text-neutral-600">Листай вбок →</p>
        <p className="mt-3 text-sm text-neutral-400">Дальше за пару минут покажу, как всем этим пользоваться — шаг за шагом.</p>
      </div>
      <div className="mt-auto pb-4"><Btn onClick={() => set((d) => { d.session.welcomed = true; })} className="w-full !py-4 text-base">Показать, как это работает</Btn></div>
    </div>
  );
}

function Onboarding({ set }) {
  const [i, setI] = useState(0);
  const steps = [
    { n: "1", t: "Заходи каждый день и отмечай привычки", img: "habits", p: "На главной — твои ежедневные привычки и цели, которые назначил тренер.", tips: ["Выполнил цель — нажми кружок слева.", "Или нажимай «+» и добавляй понемногу в течение дня."] },
    { n: "2", t: "Тренируйся по графику и записывай вес и сложность", img: "workout", p: "Сегодняшняя тренировка — на главной, вся программа — во вкладке с гантелей.", tips: ["Впиши вес, с которым работал.", "Отметь сложность от 1 до 10.", "В конце нажми «Завершить тренировку»."] },
    { n: "3", t: "Раз в месяц вноси замеры", img: "measures", p: "Профиль → замеры: вес и обхваты. Приложение само покажет, что изменилось с начала занятий и с прошлого месяца.", tips: ["Не знаешь, как мерить? Нажми «Как делать замеры?» под формой."] },
  ];
  const st = steps[i], last = i === steps.length - 1;
  useEffect(() => { try { window.scrollTo(0, 0); } catch {} }, [i]);
  const done = () => set((d) => { d.session.onboarded = true; });
  return (
    <div className="mx-auto flex min-h-[85vh] max-w-sm flex-col">
      <div className="flex items-center justify-between pb-2 text-sm text-neutral-500">
        <span>Шаг {i + 1} из {steps.length}</span>
        {!last && <button type="button" onClick={done} className="underline underline-offset-4">Пропустить</button>}
      </div>
      <div className="mb-5 flex gap-1">{steps.map((_, j) => <span key={j} className={`h-1 flex-1 rounded-full ${j <= i ? "bg-red-600" : "bg-neutral-800"}`} />)}</div>
      <div className="flex-1 space-y-4">
        {st.img && <div className="overflow-hidden rounded-3xl border border-white/10 bg-neutral-900 p-2"><img key={st.img} src={ONB[st.img]} alt={st.t} className="mx-auto max-h-[36vh] w-full rounded-2xl object-contain" /></div>}
        <div className="flex items-start gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-600 text-lg font-extrabold">{st.n}</span><h1 className="text-2xl font-extrabold leading-tight">{st.t}</h1></div>
        <p className="leading-relaxed text-neutral-300">{st.p}</p>
        {st.tabs && <div className="space-y-2">{st.tabs.map(([I, n, d]) => (
          <div key={n} className="flex items-center gap-3 rounded-2xl bg-neutral-900 p-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-600"><I size={20} /></span><p className="text-sm text-neutral-300"><b className="text-white">{n}</b> — {d}</p></div>))}</div>}
        {st.tips && <ul className="space-y-2">{st.tips.map((t) => <li key={t} className="flex gap-2 text-sm leading-relaxed text-neutral-400"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-red-600" />{t}</li>)}</ul>}
        {st.check && <ul className="space-y-2">{st.check.map((t) => <li key={t} className="flex items-start gap-3 rounded-2xl bg-neutral-900 p-3 text-sm text-neutral-200"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-600"><Check size={12} /></span>{t}</li>)}</ul>}
        {st.end && <p className="font-semibold text-white">{st.end}</p>}
      </div>
      <div className="sticky bottom-0 mt-6 flex gap-2 bg-gradient-to-t from-neutral-950 via-neutral-950 to-transparent pb-4 pt-6">
        {i > 0 && <Btn red={false} onClick={() => setI(i - 1)}>Назад</Btn>}
        <Btn onClick={() => (last ? done() : setI(i + 1))} className="flex-1">{last ? "Понятно, начинаем" : "Далее"}</Btn>
      </div>
    </div>
  );
}

// Тариф клиента: «ведение» (с обратной связью) или «программа» (только тренировки). Без отметки = ведение.
const tierOf = (c) => (c?.tier === "program" ? "program" : "coaching");
// Имя Telegram-бота (без @), которого создали в @BotFather. Пока пусто — видео отправляются тренеру в личный чат.
const BOT_USERNAME = "drugtrener_bot";
const TG_DEFAULT = "Toshidzee"; // Telegram тренера по умолчанию
const tgOf = (c) => String(c?.tg || TG_DEFAULT).trim().replace(/^(https?:\/\/)?(t\.me\/)?@?/i, "");
const openUrl = (u) => { const a = document.createElement("a"); a.href = u; a.target = "_blank"; a.rel = "noopener noreferrer"; document.body.appendChild(a); a.click(); a.remove(); };
const openTg = (tg) => { const a = document.createElement("a"); a.href = `https://t.me/${tg}`; a.target = "_blank"; a.rel = "noopener noreferrer"; document.body.appendChild(a); a.click(); a.remove(); };
const waitingChecks = (L) => Object.entries(L?.checks || {}).filter(([, v]) => v && v.st === "wait");
// Привычки: ключ, название, цель по умолчанию, шаг кнопки «+», единица, иконка
const HABIT_BASE = [["water", "Вода", 2, 0.25, "л", Droplets], ["steps", "Шаги", 10000, 1000, "шагов", Footprints], ["cal", "Калории", 2000, 250, "ккал", Flame], ["sleep", "Сон", 8, 0.5, "ч", Moon]];
// Привычки и цели конкретного клиента назначает тренер (client.goals = { water: { on, goal }, ... }).
const goalOf = (c, k) => { const b = HABIT_BASE.find((x) => x[0] === k), g = c?.goals?.[k]; const n = g && Number(g.goal) > 0 ? Number(g.goal) : b[2]; return { on: g ? g.on !== false : true, goal: n }; };
const habitsOf = (c) => HABIT_BASE.filter((b) => goalOf(c, b[0]).on).map((b) => [b[0], b[1], goalOf(c, b[0]).goal, b[3], b[4], b[5]]);

function ClientApp({ db, set }) {
  const cid = db.session.clientId;
  const me = db.clients.find((c) => c.id === cid);
  const [tab, setTab] = useState("home");
  const [sel, setSel] = useState(today()), [openP, setOpenP] = useState(null);
  const [run, setRun] = useState(null);
  const [memoOpen, setMemoOpen] = useState(null), [memoFrom, setMemoFrom] = useState(null);
  const L = db.logs[cid] || { days: {}, done: {}, sets: {} };
  const aw = (x, date) => awOn(db.weights?.[cid], x, date);
  // видео и комментарий упражнения из библиотеки подтягиваются актуальные
  const rx = (x) => { const l = x.libId && (db.library || []).find((y) => y.id === x.libId); return l ? { ...x, url: l.url || x.url, comment: x.comment || l.comment } : x; };
  const ensure = (d) => { d.logs[cid] ||= { days: {}, done: {}, sets: {} }; return d.logs[cid]; };
  const hab = habitsOf(me), prog = tierOf(me) === "program";
  const day = { water: 0, steps: 0, cal: 0, sleep: 0, ...(L.days[today()] || {}) };
  const bump = (k, inc, goal, toggle) => set((d) => { const l = ensure(d); const cur = l.days[today()] ||= { water: 0, steps: 0, cal: 0, sleep: 0 }, v = cur[k] || 0;
    cur[k] = toggle ? (v >= goal ? 0 : goal) : Math.min(goal, +(v + inc).toFixed(2)); });
  const active = (s) => { const v = L.days[s]; return (v && (v.water || v.steps || v.cal)) || Object.values(L.done).includes(s); };
  let streak = 0; for (let i = active(today()) ? 0 : 1; active(dayStr(-i)); i++) streak++;
  const plans = db.plans.filter((p) => p.clientId === cid).sort((a, b) => a.date.localeCompare(b.date));
  const week = Array.from({ length: 7 }, (_, i) => dayStr(i - 3));
  const todayPlan = plans.find((p) => p.date === today() && !L.done[p.id]);
  const mp = plans.filter((p) => ym(p.date) === ym(today()));
  const doneN = mp.filter((p) => L.done[p.id]).length;
  const missed = mp.filter((p) => isMissed(p, L)).length;
  const left = mp.length - doneN - missed;
  const wkMon = shift(sel, -((new Date(sel + "T00:00:00").getDay() + 6) % 7)), wkSun = shift(wkMon, 6);
  const wkFrom = new Date(wkMon + "T00:00:00"), wkTo = new Date(wkSun + "T00:00:00");
  const dayPlans = plans.filter((p) => p.date >= wkMon && p.date <= wkSun); // тренировки выбранной недели по порядку

  if (run) {
    const p = plans.find((x) => x.id === run);
    return <Workout p={p} L={L} rx={rx} W={db.weights?.[cid] || {}} back={() => setRun(null)} set={set} ensure={ensure} me={me} />;
  }

  return (
    <div className="space-y-5 pb-24">
      {tab === "home" && (<>
        <div><p className="text-sm text-neutral-500">{new Date().toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" })}</p><H>Привет, {me.name}</H></div>
        {todayPlan && (
          <Card className="flex items-center justify-between"><div><p className="text-xs text-neutral-500">Сегодняшняя тренировка</p><p className="text-xl font-bold">{todayPlan.title}</p><p className="text-xs text-neutral-500">{todayPlan.exercises.length} упражнений</p></div>
            <button onClick={() => setRun(todayPlan.id)} className="rounded-full bg-red-600 p-4"><Play size={22} fill="white" /></button></Card>
        )}
        <Card>
          <p className="text-xs text-neutral-500">Силовые в этом месяце</p>
          <p className="text-3xl font-extrabold">{doneN} <span className="text-lg font-semibold text-neutral-400">из {mp.length} тренировок сделано</span></p>
          <div className="my-3 flex flex-wrap gap-1.5">{mp.map((p) => <span key={p.id} className={`h-2.5 w-2.5 rounded-full ${L.done[p.id] ? "bg-red-600" : isMissed(p, L) ? "border border-red-600" : "bg-neutral-700"}`} />)}</div>
          <p className="text-sm text-neutral-400">Пропущено: {missed} · Осталось: {left}</p>
        </Card>
        <Card>
          <div className="mb-3 flex items-center justify-between"><p className="flex items-center gap-2 font-semibold"><Calendar size={16} />Календарь тренировок</p><p className="flex items-center gap-1 text-sm text-red-500"><Flame size={16} />Серия: {streak} дн.</p></div>
          <MonthCal plans={plans} L={L} />
        </Card>
        {prog ? <Upsell me={me} title="Привычки, шаги, калории и сон" text="В онлайн-ведении тренер задаёт тебе личные цели по воде, шагам, калориям и сну, следит за ними и корректирует. Здесь эта часть закрыта." /> : <>
        <Card>
          <p className="mb-3 font-semibold">Привычки на сегодня</p>
          <div className="space-y-4">
            {hab.map(([k, l, goal, inc, u, I]) => (
              <div key={k}>
                <div className="flex items-center gap-3">
                  <button onClick={() => bump(k, inc, goal, true)} className={`flex h-7 w-7 items-center justify-center rounded-full border ${day[k] >= goal ? "border-red-600 bg-red-600" : "border-neutral-600"}`}>{day[k] >= goal && <Check size={16} />}</button>
                  <I size={18} className="text-red-500" />
                  <span className="flex-1">{l}</span>
                  <span className="text-sm text-neutral-400">{day[k]} / {goal} {u}</span>
                  <button onClick={() => bump(k, inc, goal)} className="rounded-full bg-neutral-800 p-1.5"><Plus size={14} /></button>
                </div>
                <div className="ml-10 mt-2 h-1.5 rounded-full bg-neutral-800"><div className="h-full rounded-full bg-red-600" style={{ width: `${(day[k] / goal) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <p className="mb-3 font-semibold">Привычки за 7 дней</p>
          <TriRing days={L.days} habits={hab} />
        </Card>
        </>}
      </>)}

      {tab === "workouts" && (<>
        <H>Тренировки</H>
        {me && <WeightsPanel db={db} set={set} client={me} readOnly />}
        <div className="flex items-center justify-between text-sm">
          <button onClick={() => setSel(shift(sel, -7))} aria-label="Предыдущая неделя"><ChevronLeft size={18} /></button>
          <span className="text-neutral-400">{wkFrom.toLocaleDateString("ru-RU", { day: "numeric", month: "long" })} — {wkTo.toLocaleDateString("ru-RU", { day: "numeric", month: "long" })}</span>
          <button onClick={() => setSel(shift(sel, 7))} aria-label="Следующая неделя"><ChevronRight size={18} /></button>
        </div>
        {!dayPlans.length && <Card className="text-neutral-500">На этой неделе тренировок нет — отдых.</Card>}
        {dayPlans.map((p, n) => {
          const isOpen = openP === p.id, dn = !!L.done[p.id], ms = isMissed(p, L);
          return (
            <Card key={p.id} className={`!p-0 overflow-hidden transition-colors ${isOpen ? "border-red-600/60" : ""}`}>
              <button type="button" aria-expanded={isOpen} onClick={() => setOpenP(isOpen ? null : p.id)} className="flex w-full items-center gap-3 p-4 text-left">
                <span className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-2xl ${dn ? "bg-red-600 text-white" : "bg-neutral-800 text-neutral-200"}`}>{dn ? <Check size={22} /> : <><span className="text-[10px] leading-none text-neutral-400">День</span><span className="text-xl font-extrabold leading-tight">{n + 1}</span></>}</span>
                <span className="min-w-0 flex-1"><span className="block truncate text-lg font-bold">{p.title}</span><span className="block text-xs text-neutral-500">{dayLong(p.date)} · {p.exercises.length} упр.{ms && <span className="ml-1 text-red-400">· пропущена</span>}</span></span>
                <ChevronRight size={20} className={`shrink-0 text-neutral-500 transition-transform duration-300 ${isOpen ? "rotate-90" : ""}`} />
              </button>
              <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                <div className="overflow-hidden">
                  <div className="space-y-3 px-4 pb-4">
                    <div className="space-y-2">
                      {p.exercises.map((x) => (
                        <div key={x.id} className="flex items-start gap-3 rounded-2xl bg-neutral-800 px-4 py-3 text-sm">
                          <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${L.sets[x.id]?.ok ? "border-red-600 bg-red-600" : "border-neutral-600"}`}>{L.sets[x.id]?.ok && <Check size={12} />}</span>
                          <div><p className="font-medium">{x.name}</p>{scheme(x, aw(x, p.date)) && <p className="text-xs font-semibold text-red-400">{scheme(x, aw(x, p.date))}</p>}{rx(x).comment && <p className="text-xs text-neutral-500">{rx(x).comment}</p>}</div>
                        </div>))}
                    </div>
                    <Btn onClick={() => setRun(p.id)} className="w-full">{dn ? "Открыть снова" : "Начать тренировку"}</Btn>
                  </div>
                </div>
              </div>
            </Card>);
        })}
      </>)}

      {tab === "info" && <Memos memos={db.memos || []} open={memoOpen} setOpen={setMemoOpen} backLabel={memoFrom ? "К замерам" : "Все методички"} onBack={() => { setMemoOpen(null); if (memoFrom) { setTab(memoFrom); setMemoFrom(null); } }} />}

      {tab === "profile" && (<>
        <H>Профиль</H>
        <Card><p className="text-2xl font-bold">{me.name}</p></Card>
        <MacrosCard me={me} />
        <Fold title="Ежемесячные замеры" sub={monLabel(ym(today()))} defaultOpen>
          <MeasureForm L={L} onGuide={(db.memos || []).some((x) => x.id === MEASURE_MEMO_ID) ? () => { setMemoFrom("profile"); setMemoOpen(MEASURE_MEMO_ID); setTab("info"); } : null}
            save={(f) => set((d) => { const l = ensure(d); (l.measures ||= {})[ym(today())] = f; })} />
          <MeasureChart L={L} />
          <MeasureProgress L={L} />
          <MeasureHistory L={L} />
        </Fold>
        <Fold title="Прогресс по весам" sub="рост рабочих весов"><WeightsProgress db={db} me={me} L={L} /></Fold>
        {prog ? <Upsell me={me} title="Достижения" text="Награды за регулярность и результаты открываются в онлайн-ведении: тренер видит твой прогресс и поддерживает." /> : <Achievements list={achievements(me, L, plans)} />}
        <Btn red={false} onClick={() => set((d) => { d.session.clientId = null; d.session.onboarded = false; d.session.welcomed = false; })}>Выйти</Btn>
      </>)}

      <nav className="fixed inset-x-0 bottom-4 mx-auto flex w-72 justify-around rounded-full border border-white/10 bg-neutral-900/95 p-2 backdrop-blur">
        {[["home", Home], ["workouts", Dumbbell], ["info", BookOpen], ["profile", User]].map(([k, I]) => (
          <button key={k} onClick={() => { setTab(k); setMemoFrom(null); if (k === "info") setMemoOpen(null); }} className={`rounded-full p-3 ${tab === k ? "bg-red-600 text-white" : "text-neutral-400"}`}><I size={20} /></button>
        ))}
      </nav>
    </div>
  );
}

function Workout({ p, L, W, rx, back, set, ensure, me }) {
  const [cur, setCur] = useState(0);
  const e = rx(p.exercises[cur]);
  const s = L.sets[e.id] || { weight: "", rpe: 0, ok: false };
  const upd = (patch) => set((d) => { const l = ensure(d); l.sets[e.id] = { ...s, ...patch }; });
  const src = e.url && embed(e.url);
  const aw = awOn(W, e, p.date);
  const finish = () => { set((d) => { const l = ensure(d); l.done[p.id] = today(); l.wlog ||= []; p.exercises.forEach((x) => { const t = l.sets[x.id]; if (t?.weight) l.wlog.push({ name: x.name.trim().toLowerCase(), w: +t.weight, m: ym(today()) }); if (t?.rpe >= 8) l.hard = true; }); }); back(); };
  return (
    <div className="space-y-4">
      <button onClick={back} className="flex items-center text-sm text-neutral-400"><ChevronLeft size={18} />Назад</button>
      <H>{p.title}</H>
      <div className="aspect-video overflow-hidden rounded-3xl bg-neutral-900">
        {src ? <iframe title={e.name} src={src} className="h-full w-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
          : e.url ? <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-neutral-400"><span>Видео нельзя показать здесь</span><a href={e.url} target="_blank" rel="noreferrer" className="rounded-full bg-red-600 px-5 py-2 font-semibold text-white">Открыть видео</a></div>
          : <div className="flex h-full items-center justify-center text-sm text-neutral-600">Видео не добавлено</div>}
      </div>
      {src && <p className="text-center text-xs text-neutral-500">Видео не загружается? <a href={e.url} target="_blank" rel="noreferrer" className="text-red-500 underline">Открыть в браузере</a></p>}
      <Card className="space-y-3">
        <p className="text-lg font-bold">{e.name}</p>
        {scheme(e, aw) && <p className="text-base font-semibold text-red-400">Задание: {scheme(e, aw)}</p>}
        {e.comment && <p className="text-sm text-neutral-400">{e.comment}</p>}
        <Input placeholder="Вес и повторы, например 60-10/10;65-10" value={s.fact ?? [s.weight, s.reps].filter(Boolean).join("-")} onChange={(ev) => { const raw = ev.target.value.replace(/[^0-9.,\-;/ ]/g, ""), f = parseFact(raw); upd({ fact: raw, weight: f.maxW != null ? String(f.maxW) : "", reps: f.reps }); }} />
        {(() => { const f = parseFact(s.fact ?? [s.weight, s.reps].filter(Boolean).join("-")); return f.sets.length > 0 && <div className="flex flex-wrap gap-2">{f.sets.map((x, i) => <span key={i} className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${x.w === f.sets[0].w ? "border-green-900 bg-green-950/40 text-green-400" : "border-amber-900 bg-amber-950/40 text-amber-400"}`}>Подход {i + 1} · {nf(x.w)} кг{x.r ? ` × ${x.r}` : ""}</span>)}</div>; })()}
        <TechCheck me={me} p={p} e={e} L={L} set={set} ensure={ensure} />
        <div><p className="mb-2 text-xs text-neutral-500">Сложность (1–10, 8 и выше — «Тяжело»)</p>
          <div className="flex flex-wrap gap-2">{Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <button key={n} onClick={() => upd({ rpe: n })} className={`h-9 w-9 rounded-full text-sm ${s.rpe === n ? "bg-red-600 text-white" : "bg-neutral-800 text-neutral-400"}`}>{n}</button>))}</div></div>
      </Card>
      <div className="space-y-2">
        {p.exercises.map((x, i) => (
          <div key={x.id} onClick={() => setCur(i)} className={`flex cursor-pointer items-center gap-3 rounded-2xl px-4 py-3 text-sm ${i === cur ? "bg-neutral-800" : ""}`}>
            <button onClick={(ev) => { ev.stopPropagation(); set((d) => { const l = ensure(d); const o = l.sets[x.id] || { weight: "", rpe: 0, ok: false }; l.sets[x.id] = { ...o, ok: !o.ok }; }); }}
              className={`flex h-6 w-6 items-center justify-center rounded-full border ${L.sets[x.id]?.ok ? "border-red-600 bg-red-600" : "border-neutral-600"}`}>{L.sets[x.id]?.ok && <Check size={14} />}</button>
            {x.name}
          </div>
        ))}
      </div>
      <Btn onClick={finish} className="w-full">Завершить тренировку</Btn>
    </div>
  );
}

/* Кольцо делится на части по числу привычек (вода / шаги / калории / сон). В каждой части 7 сегментов = последние 7 дней, от старых к новым по часовой стрелке. */
function TriRing({ days, habits }) {
  const N = habits.length || 1, span = 360 / N, pad = 3, w = (span - 2 * pad) / 7;
  const pt = (a, r) => [100 + r * Math.cos((a * Math.PI) / 180), 100 + r * Math.sin((a * Math.PI) / 180)];
  const seg = (a1, a2) => { const [x1, y1] = pt(a1, 74), [x2, y2] = pt(a2, 74); return `M${x1} ${y1} A74 74 0 0 1 ${x2} ${y2}`; };
  const rows = habits.map(([k, l, goal, , , I]) => {
    const hits = Array.from({ length: 7 }, (_, j) => (days[dayStr(j - 6)]?.[k] || 0) >= goal);
    return { k, l, I, hits, n: hits.filter(Boolean).length };
  });
  const total = rows.reduce((t, r) => t + r.n, 0);
  return (
    <div className="flex items-center gap-4">
      <div className="relative h-44 w-44 shrink-0">
        <svg viewBox="0 0 200 200" role="img" aria-label={`Привычки за 7 дней: ${total} из ${N * 7}`}>
          {rows.map((r, h) => r.hits.map((on, j) => { const a = -90 + h * span + pad + j * w; return <path key={`${h}-${j}`} d={seg(a, a + w - 2)} fill="none" strokeWidth="12" stroke={on ? "#dc2626" : "#262626"} />; }))}
        </svg>
        {rows.map((r, h) => { const a = ((-90 + h * span + span / 2) * Math.PI) / 180; return <span key={r.k} className="absolute" style={{ left: `${50 + 25 * Math.cos(a)}%`, top: `${50 + 25 * Math.sin(a)}%`, transform: "translate(-50%,-50%)" }}><r.I size={16} className="text-red-500" /></span>; })}
        <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="text-2xl font-bold">{total}</span><span className="text-[10px] text-neutral-500">из {N * 7}</span></div>
      </div>
      <div className="flex-1 space-y-3">
        {rows.map((r) => (
          <div key={r.k} className="flex items-center gap-2 text-sm"><r.I size={16} className="text-red-500" /><span className="flex-1">{r.l}</span><span className="text-neutral-400">{r.n} / 7</span></div>
        ))}
        <p className="text-[11px] text-neutral-500">Красный сегмент — цель дня выполнена</p>
      </div>
    </div>
  );
}

/* ---------- Calendar, measures, achievements ---------- */
function MonthCal({ plans, L, onPick, sel, compact }) {
  const [off, setOff] = useState(0);
  const b = new Date(); b.setDate(1); b.setMonth(b.getMonth() + off);
  const y = b.getFullYear(), m = b.getMonth(), lead = (b.getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => fmt(new Date(y, m, i + 1)))];
  const LBL = { done: "выполнена", miss: "пропущена", plan: "впереди" };
  const stOf = (c) => { const p = plans.find((x) => x.date === c); return !p ? null : L.done?.[p.id] ? "done" : isMissed(p, L) ? "miss" : "plan"; };
  const cnt = { done: 0, miss: 0, plan: 0 }; cells.forEach((c) => { const k = c && stOf(c); if (k) cnt[k]++; });
  return (
    <div>
      <div className="mb-3 flex items-center justify-between text-sm">
        <button type="button" aria-label="Предыдущий месяц" onClick={() => setOff(off - 1)}><ChevronLeft size={18} /></button>
        <span className="font-semibold">{monLabel(fmt(b).slice(0, 7))}</span>
        <button type="button" aria-label="Следующий месяц" onClick={() => setOff(off + 1)}><ChevronRight size={18} /></button>
      </div>
      <div className={`grid grid-cols-7 text-center text-xs ${compact ? "gap-1" : "gap-1.5"}`}>
        {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((d) => <span key={d} className="pb-1 text-neutral-600">{d}</span>)}
        {cells.map((c, i) => {
          if (!c) return <span key={i} />;
          const st = stOf(c), isToday = c === today();
          const cls = st === "done" ? "bg-emerald-600 text-white" : st === "miss" ? "border border-red-500 bg-red-950 text-red-300" : st === "plan" ? "border border-white/40 bg-neutral-800 text-white" : "text-neutral-500";
          const base = `flex ${compact ? "h-10" : "h-12"} flex-col items-center justify-center rounded-xl text-sm font-semibold leading-none ${cls} ${isToday ? "ring-2 ring-white ring-offset-2 ring-offset-neutral-900" : ""} ${sel === c ? "outline outline-2 outline-offset-1 outline-white" : ""}`;
          const inner = <><span>{+c.slice(8)}</span>{st && <span className="mt-1 h-3 text-[11px] leading-none">{st === "done" ? <Check size={12} strokeWidth={3} /> : st === "miss" ? "✕" : "•"}</span>}</>;
          return onPick && st ? <button key={i} type="button" aria-label={`${+c.slice(8)}: ${LBL[st]}`} onClick={() => onPick(c)} className={base}>{inner}</button> : <span key={i} className={base}>{inner}</span>;
        })}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
        {[["done", "bg-emerald-600", "Выполнено"], ["miss", "border border-red-500 bg-red-950", "Пропущено"], ["plan", "border border-white/40 bg-neutral-800", "Впереди"]].map(([k, c, l]) => (
          <div key={k} className="flex min-w-0 items-center justify-center gap-1.5 rounded-xl bg-neutral-800 px-1.5 py-2 text-[11px]"><span className={`h-3 w-3 shrink-0 rounded ${c}`} /><span className="truncate text-neutral-300">{l}</span><b className="text-sm text-white">{cnt[k]}</b></div>))}
      </div>
    </div>
  );
}

function Fold({ title, sub, defaultOpen, children }) {
  const [o, setO] = useState(!!defaultOpen);
  return (
    <Card className="p-0">
      <button type="button" onClick={() => setO(!o)} aria-expanded={o} className="flex w-full items-center justify-between gap-3 p-5 text-left">
        <span><span className="block text-lg font-bold">{title}</span>{sub && <span className="block text-xs text-neutral-500">{sub}</span>}</span>
        <ChevronDown size={22} className={`shrink-0 text-neutral-400 transition-transform ${o ? "rotate-180" : ""}`} />
      </button>
      {o && <div className="space-y-5 border-t border-white/5 p-5">{children}</div>}
    </Card>
  );
}

function MeasureChart({ L }) {
  const m = L?.measures || {}, ks = Object.keys(m).sort();
  const fields = MEASURE_FIELDS.filter(([k]) => k !== "height" && ks.filter((x) => mnum(m[x][k]) != null).length > 0);
  const [f, setF] = useState(null);
  if (!fields.length) return null;
  const cur = fields.find(([k]) => k === f) || fields.find(([k]) => k === "weight") || fields[0];
  const [k, l, u] = cur, sk = ks.filter((x) => mnum(m[x][k]) != null), vals = sk.map((x) => mnum(m[x][k]));
  const d = vals.length > 1 ? vals.at(-1) - vals[0] : null;
  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold">График замеров</p>
      <div className="flex flex-wrap gap-2">{fields.map(([kk, ll]) => <button key={kk} type="button" onClick={() => setF(kk)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${kk === k ? "bg-red-600 text-white" : "bg-neutral-800 text-neutral-400"}`}>{ll.replace(" (InBody)", "")}</button>)}</div>
      <div className="rounded-2xl bg-neutral-800 p-3">
        <LineChart series={[{ name: l, color: "#ef4444", pts: sk.map((x) => ({ y: mnum(m[x][k]) })) }]} labels={sk.map((x) => `${x.slice(5)}.${x.slice(2, 4)}`)} unit="" />
        <p className="pt-2 text-xs text-neutral-400">{l}, {u}: {vals.length > 1 ? <>с начала занятий <b className={d < 0 ? "text-green-400" : d > 0 ? "text-red-400" : "text-white"}>{d > 0 ? "+" : ""}{nf(Math.round(d * 10) / 10)} {u}</b></> : "график появится после второго замера"}</p>
      </div>
    </div>
  );
}

function WeightsProgress({ db, me, L }) {
  const plans = db.plans.filter((p) => p.clientId === me.id && L.done?.[p.id]).sort((a, b) => L.done[a.id].localeCompare(L.done[b.id]));
  const ex = {};
  plans.forEach((p) => p.exercises.forEach((x) => { const w = mnum(L.sets?.[x.id]?.weight); if (w == null || !(w > 0)) return; (ex[exKey(x)] ||= { name: x.name, g: (db.library || []).find((l) => l.id === x.libId)?.group || "other", pts: [] }).pts.push({ date: L.done[p.id], w }); }));
  const list = Object.values(ex).map((e) => ({ ...e, base: e.pts[0].w, last: e.pts.at(-1).w, n: e.pts.length })).map((e) => ({ ...e, gr: (e.last / e.base - 1) * 100 }));
  const grown = list.filter((e) => e.n > 1);
  if (!grown.length) return <p className="text-sm text-neutral-500">{list.length ? "Прогресс появится после того, как ты повторишь упражнение хотя бы дважды." : "Записывай рабочий вес на тренировках, и здесь появится рост по упражнениям."}</p>;
  const avg = grown.reduce((t, e) => t + e.gr, 0) / grown.length, up = grown.filter((e) => e.gr > 0).length;
  const dates = [...new Set(list.flatMap((e) => e.pts.map((q) => q.date)))].sort();
  const gs = [...new Set(list.map((e) => e.g))];
  const series = gs.map((g) => ({ name: g, color: GCOL[g] || "#737373", pts: dates.map((dt) => { const v = grown.filter((e) => e.g === g).map((e) => { const q = e.pts.filter((z) => z.date <= dt).at(-1); return q ? (q.w / e.base - 1) * 100 : null; }).filter((n) => n != null); return { y: v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null }; }) })).filter((s) => s.pts.some((q) => q.y != null));
  const gName = (g) => (LGROUPS.find(([k]) => k === g) || [, "Другое"])[1];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-neutral-800 p-3"><p className="text-[11px] text-neutral-500">Рабочие веса выросли</p><p className={`text-2xl font-extrabold ${avg > 0 ? "text-green-400" : "text-white"}`}>{avg > 0 ? "+" : ""}{nf(Math.round(avg * 10) / 10)}%</p></div>
        <div className="rounded-2xl bg-neutral-800 p-3"><p className="text-[11px] text-neutral-500">Упражнений с ростом</p><p className="text-2xl font-extrabold text-green-400">{up} из {grown.length}</p></div>
      </div>
      <div className="rounded-2xl bg-neutral-800 p-3">
        <p className="pb-1 text-sm font-semibold">Рост по группам мышц, %</p>
        <LineChart series={series} labels={dates.map((dt) => `${dt.slice(8)}.${dt.slice(5, 7)}`)} unit="%" />
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">{series.map((s2) => <span key={s2.name} className="flex items-center gap-1.5 text-[11px] text-neutral-300"><span className="h-2 w-2 rounded-full" style={{ background: s2.color }} />{gName(s2.name)}</span>)}</div>
      </div>
      <div>
        <p className="pb-1 text-sm font-semibold">По упражнениям</p>
        {[...grown].sort((a, b) => b.gr - a.gr).map((e) => (
          <div key={e.name} className="flex items-center justify-between gap-3 border-t border-white/5 py-2.5">
            <div className="min-w-0"><p className="text-sm font-medium">{e.name}</p><p className="text-xs text-neutral-500">{nf(e.base)} → {nf(e.last)} кг · {gName(e.g)}</p></div>
            <span className={`shrink-0 text-sm font-bold ${e.gr > 0 ? "text-green-400" : e.gr < 0 ? "text-red-400" : "text-neutral-400"}`}>{e.gr > 0 ? "+" : ""}{nf(Math.round(e.gr * 10) / 10)}%</span>
          </div>))}
      </div>
    </div>
  );
}

function MeasureProgress({ L }) {
  const m = L?.measures || {}, ks = Object.keys(m).sort();
  if (!ks.length) return <p className="text-sm text-neutral-500">Замеров пока нет — прогресс появится после первого ввода.</p>;
  const last = ks.at(-1);
  const rows = MEASURE_FIELDS.map(([k, l, u]) => {
    const c = mnum(m[last][k]); if (c == null) return null;
    const ser = ks.filter((x) => mnum(m[x][k]) != null), first = ser[0], prev = ser.length > 1 ? ser.at(-2) : null, lines = [];
    if (k !== "height" && first !== last) lines.push(`${delta(c, mnum(m[first][k]), u)} с начала занятий`);
    if (k !== "height" && prev) lines.push(`${delta(c, mnum(m[prev][k]), u)} ${prev === pm(last, 1) ? "с прошлого месяца" : "с замера за " + monLabel(prev).toLowerCase()}`);
    return { k, l, u, c, lines };
  }).filter(Boolean);
  return (
    <div>
      <p className="mb-1 text-xs text-neutral-500">Последний замер: {monLabel(last)}{ks.length === 1 && ". Сравнение появится после следующего замера."}</p>
      {rows.map((r) => (
        <div key={r.k} className="border-b border-white/5 py-2.5 last:border-0">
          <div className="flex items-baseline justify-between"><span className="font-medium">{r.l}</span><span className="font-bold">{nf(r.c)} <span className="text-xs font-normal text-neutral-500">{r.u}</span></span></div>
          {r.lines.length > 0 && <p className="mt-0.5 text-xs text-neutral-400">{r.lines.join(" · ")}</p>}
        </div>))}
    </div>
  );
}

function MeasureHistory({ L }) {
  const m = L?.measures || {}, ks = Object.keys(m).sort().reverse(), [all, setAll] = useState(false);
  if (!ks.length) return null;
  const shown = all ? ks : ks.slice(0, 3);
  return (
    <div className="space-y-2">
      <p className="text-xs text-neutral-500">История по месяцам</p>
      {shown.map((k) => (
        <div key={k} className="rounded-2xl bg-neutral-800 p-3">
          <p className="mb-2 text-sm font-semibold">{monLabel(k)}</p>
          <div className="grid grid-cols-3 gap-x-3 gap-y-2 text-xs">
            {MEASURE_FIELDS.filter(([f]) => mnum(m[k][f]) != null).map(([f, l, u]) => <div key={f}><span className="text-neutral-500">{l}</span><p className="font-semibold text-white">{nf(mnum(m[k][f]))} <span className="font-normal text-neutral-500">{u}</span></p></div>)}
          </div>
        </div>))}
      {ks.length > 3 && <button type="button" onClick={() => setAll(!all)} className="text-sm text-red-500 underline underline-offset-4">{all ? "Свернуть" : `Показать все (${ks.length})`}</button>}
    </div>
  );
}

function MeasureForm({ L, save, onGuide }) {
  const cur = L.measures?.[ym(today())] || {};
  const prevH = Object.keys(L.measures || {}).sort().reverse().map((x) => L.measures[x].height).find((h) => mnum(h) != null); // рост переносится из прошлого замера
  const [f, setF] = useState(() => Object.fromEntries(MEASURE_FIELDS.map(([k]) => [k, cur[k] ?? (k === "height" ? prevH ?? "" : "")])));
  const [ok, setOk] = useState(false);
  const go = () => {
    const clean = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, mnum(v)]).filter(([, v]) => v != null && v > 0));
    if (!Object.keys(clean).length) return;
    save(clean); setOk(true); setTimeout(() => setOk(false), 2000);
  };
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-x-2 gap-y-3">
        {MEASURE_FIELDS.map(([k, l, u]) => (
          <label key={k} className="block">
            <span className="mb-1 block text-xs text-neutral-500">{l}, {u}</span>
            <Input type="number" inputMode="decimal" step="0.1" min="0" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
          </label>))}
      </div>
      {onGuide && <button type="button" onClick={onGuide} className="text-sm text-red-500 underline underline-offset-4">Как делать замеры?</button>}
      <Btn onClick={go} className="w-full">{ok ? "Сохранено ✓" : "Сохранить замеры"}</Btn>
    </div>
  );
}

function Achievements({ list }) {
  const [tip, setTip] = useState(null);
  return (
    <Card>
      <p className="mb-3 font-semibold">Достижения: {list.filter((a) => a.ok).length} из {list.length}</p>
      <div className="grid grid-cols-3 gap-3">
        {list.map((a) => (
          <button key={a.t} title={a.d} onClick={() => setTip(a)} className={`flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl p-2 text-center text-[11px] leading-tight ${a.ok ? "bg-gradient-to-br from-red-600 to-amber-500 text-white" : "bg-neutral-800 text-neutral-500 grayscale"}`}>
            <span className="text-3xl">{a.e}</span>{a.t}
          </button>))}
      </div>
      {tip && <p className="mt-3 text-sm text-neutral-400"><b className="text-white">{tip.t}.</b> {tip.d}</p>}
    </Card>
  );
}

const TA = "w-full rounded-2xl bg-neutral-800 px-4 py-3 text-sm text-white placeholder-neutral-500 outline-none focus:ring-2 focus:ring-red-600";

const LGROUPS = [["chest", "Грудь"], ["back", "Спина"], ["legs", "Ноги"], ["shoulders", "Плечи"], ["biceps", "Бицепс"], ["triceps", "Трицепс"], ["other", "Пресс и другое"]];
const libOpts = (lib) => LGROUPS.map(([g, l]) => { const xs = (lib || []).filter((x) => (x.group || "other") === g); return xs.length ? <optgroup key={g} label={l}>{xs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup> : null; });

function LibPicker({ lib, onPick, label }) {
  const [g, setG] = useState(null);
  const groups = LGROUPS.filter(([k]) => (lib || []).some((x) => (x.group || "other") === k));
  const items = (lib || []).filter((x) => (x.group || "other") === g);
  return (
    <div className="space-y-2">
      <p className="text-xs text-neutral-500">{label || "Добавить из библиотеки:"}</p>
      <div className="flex flex-wrap gap-2">
        {groups.map(([k, l]) => <button key={k} type="button" onClick={() => setG(g === k ? null : k)} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${g === k ? "bg-red-600 text-white" : "bg-neutral-800 text-neutral-300"}`}>{l}</button>)}
      </div>
      {g && <div className="max-h-56 space-y-1 overflow-y-auto rounded-2xl bg-neutral-900 p-1">
        {items.map((x) => <button key={x.id} type="button" onClick={() => onPick(x)} className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-neutral-800"><span>{x.name}</span><Plus size={16} className="shrink-0 text-red-500" /></button>)}
      </div>}
    </div>
  );
}

function LibraryTab({ db, set }) {
  const blank = { id: "", name: "", url: "", comment: "", group: "chest" };
  const [f, setF] = useState(blank), [fl, setFl] = useState("all");
  const save = () => { if (!f.name) return; set((d) => { d.library ||= []; if (f.id) { d.library[d.library.findIndex((x) => x.id === f.id)] = f; } else d.library.push({ ...f, id: uid() }); }); setF(blank); };
  const formCard = (
      <Card className="space-y-2 border border-red-600/40">
        <select aria-label="Группа мышц" className="w-full rounded-2xl bg-neutral-800 px-4 py-3 text-sm text-neutral-200" value={f.group || "other"} onChange={(e) => setF({ ...f, group: e.target.value })}>{LGROUPS.map(([g, l]) => <option key={g} value={g}>{l}</option>)}</select>
        <Input placeholder="Название упражнения" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <Input placeholder="Ссылка на видео (YouTube / Vimeo)" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} />
        <textarea rows={3} className={TA} placeholder="Комментарий: техника, подходы, ошибки" value={f.comment} onChange={(e) => setF({ ...f, comment: e.target.value })} />
        <div className="flex gap-2"><Btn onClick={save}>{f.id ? "Сохранить" : "Добавить в библиотеку"}</Btn>{f.id && <Btn red={false} onClick={() => setF(blank)}>Отмена</Btn>}</div>
      </Card>
  );
  return (
    <div className="space-y-4">
      <H>Библиотека упражнений</H>
      {!f.id && formCard}
      <div className="flex flex-wrap gap-2">
        {[["all", "Все", (db.library || []).length], ...LGROUPS.map(([g, l]) => [g, l, (db.library || []).filter((x) => (x.group || "other") === g).length])].filter(([g, , n]) => g === "all" || n > 0 || g !== "other").map(([g, l, n]) => (
          <button key={g} type="button" onClick={() => setFl(g)} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${fl === g ? "bg-red-600 text-white" : "bg-neutral-800 text-neutral-400"}`}>{l} <span className="opacity-60">{n}</span></button>))}
      </div>
      {LGROUPS.filter(([g]) => fl === "all" || fl === g).map(([g, l]) => {
        const xs = (db.library || []).filter((x) => (x.group || "other") === g);
        if (!xs.length) return null;
        return (
          <div key={g} className="space-y-2">
            <p className="flex items-center gap-2 pt-1 text-sm font-bold text-red-400"><Folder size={16} />{l} <span className="text-xs font-normal text-neutral-500">{xs.length}</span></p>
            {xs.map((x) => f.id === x.id ? <div key={x.id}>{formCard}</div> : (
        <Card key={x.id} className="flex items-start justify-between gap-3">
          <div><p className="font-semibold">{x.name}</p>{x.comment && <p className="text-sm text-neutral-400">{x.comment}</p>}{x.url && (embed(x.url) ? <p className="text-xs text-red-400">Видео распознано</p> : <p className="text-xs text-amber-400">Ссылка не распознана — проверьте адрес</p>)}</div>
          <div className="flex items-center gap-3"><button onClick={() => setF(x)} className="text-sm text-neutral-300">Изм.</button><button onClick={() => set((d) => { d.library = d.library.filter((y) => y.id !== x.id); })} aria-label="Удалить"><Trash2 size={18} className="text-neutral-500" /></button></div>
        </Card>))}
          </div>);
      })}
      <p className="text-xs text-neutral-500">Видео из библиотеки подтягивается в программы автоматически. Название и комментарий в уже созданных программах не меняются.</p>
    </div>
  );
}

const PROSE = "space-y-3 leading-relaxed text-neutral-300 [&_h1]:text-3xl [&_h1]:font-extrabold [&_h1]:text-white [&_h2]:pt-3 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-white [&_h3]:pt-1 [&_h3]:font-bold [&_h3]:text-white [&_b]:text-white [&_strong]:text-white [&_s]:line-through [&_strike]:line-through [&_pre]:whitespace-pre-wrap [&_pre]:rounded-xl [&_pre]:bg-neutral-900 [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-sm [&_ul]:list-disc [&_ul]:pl-5 [&_ul.dash]:list-['—_'] [&_ul.check]:list-['☐_'] [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-1 [&_blockquote]:border-l-4 [&_blockquote]:border-red-600 [&_blockquote]:pl-4 [&_a]:font-medium [&_a]:text-red-500 [&_a]:underline [&_img]:my-2 [&_img]:max-w-full [&_img]:rounded-2xl [&_hr]:border-white/10";
const OK = new Set(["P", "BR", "H1", "H2", "H3", "B", "STRONG", "I", "EM", "U", "S", "STRIKE", "PRE", "CODE", "UL", "OL", "LI", "A", "BLOCKQUOTE", "IMG", "HR", "DIV", "SPAN"]);
const DROP = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "LINK", "META", "FORM", "INPUT", "BUTTON", "SVG", "MATH", "TEXTAREA", "SELECT"]);
// Очистка HTML памятки: оставляем только безопасные теги и атрибуты
const cleanStyle = (v) => v.split(";").map((x) => x.split(":").map((y) => y.trim())).filter(([k, val]) => (k === "color" || k === "background-color") && /^(#[0-9a-f]{3,8}|rgba?\([\d\s,.]+\)|transparent)$/i.test(val)).map(([k, val]) => `${k}:${val}`).join(";");
const sanitize = (html) => {
  const doc = new DOMParser().parseFromString(`<body>${html || ""}</body>`, "text/html");
  const walk = (n) => [...n.childNodes].forEach((c) => {
    if (c.nodeType !== 1) { if (c.nodeType !== 3) c.remove(); return; }
    if (DROP.has(c.tagName.toUpperCase())) { c.remove(); return; }
    walk(c);
    if (!OK.has(c.tagName)) { c.replaceWith(...c.childNodes); return; }
    [...c.attributes].forEach((a) => {
      const v = a.value.trim(), t = c.tagName;
      if (t === "SPAN" && a.name === "style") { const cs = cleanStyle(v); if (cs) c.setAttribute("style", cs); else c.removeAttribute("style"); return; }
      if (t === "UL" && a.name === "class" && /^(dash|check)$/.test(v)) return;
      const good = (t === "A" && a.name === "href" && /^(https?:|mailto:)/i.test(v)) || (t === "IMG" && a.name === "src" && /^(https:|data:image\/(png|jpe?g|webp|gif);)/i.test(v)) || (t === "IMG" && a.name === "alt");
      if (!good) c.removeAttribute(a.name);
    });
    if (c.tagName === "A") { c.setAttribute("target", "_blank"); c.setAttribute("rel", "noopener noreferrer"); }
  });
  walk(doc.body);
  return doc.body.innerHTML;
};
// Старые памятки хранятся в простой разметке — переводим в HTML для редактора и просмотра
const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const inl = (t) => esc(t).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
const mdToHtml = (text) => {
  let out = "", list = false;
  const close = () => { if (list) { out += "</ul>"; list = false; } };
  text.split("\n").forEach((raw) => {
    const l = raw.trim();
    if (l.startsWith("- ")) { if (!list) { out += "<ul>"; list = true; } out += `<li>${inl(l.slice(2))}</li>`; return; }
    close(); if (!l) return;
    const img = l.match(/^!\[[^\]]*\]\(([^)]+)\)$/);
    out += img ? `<img src="${img[1]}">` : l === "---" ? "<hr>" : l.startsWith("## ") ? `<h2>${inl(l.slice(3))}</h2>` : l.startsWith("### ") ? `<h3>${inl(l.slice(4))}</h3>` : l.startsWith("> ") ? `<blockquote>${inl(l.slice(2))}</blockquote>` : `<p>${inl(l)}</p>`;
  });
  close();
  return out;
};

/* ---------- Памятки: блочный редактор (как в Notion) и страница чтения ---------- */
const TEXTY = ["p", "h1", "h2", "h3", "bullet", "number", "todo", "quote", "callout"];
const BT = [
  ["p", "Текст", "Обычный абзац", "text paragraph текст абзац"],
  ["h1", "Название", "Крупный заголовок", "h1 title название"],
  ["h2", "Заголовок", "Раздел", "h2 heading заголовок"],
  ["h3", "Подзаголовок", "Подраздел", "h3 подзаголовок"],
  ["bullet", "Маркированный список", "• пункты", "list bullet список маркер"],
  ["number", "Нумерованный список", "1. 2. 3.", "number список нумер"],
  ["todo", "Чек-лист", "☐ задачи", "todo check чек"],
  ["quote", "Цитата", "Мысль с красной линией", "quote цитата"],
  ["callout", "Выделенный блок", "Важное в рамке", "callout важно выделенный"],
  ["divider", "Разделитель", "Горизонтальная линия", "divider line линия"],
  ["image", "Изображение", "Загрузить фото", "image photo фото картинка"],
];
const bid = () => Math.random().toString(36).slice(2, 9);
const nb = (type = "p", text = "") => ({ id: bid(), type, text });
const plain = (t) => (t || "").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\*([^*]+)\*/g, "$1").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
const readMin = (bl) => Math.max(1, Math.round(bl.map((b) => plain(b.text)).join(" ").split(/\s+/).filter(Boolean).length / 180));

// Старые памятки (простая разметка или HTML) превращаем в блоки
const mdToBlocks = (text) => {
  const out = [];
  (text || "").split("\n").forEach((raw) => {
    const l = raw.trim(); if (!l) return;
    const im = l.match(/^!\[[^\]]*\]\(([^)]+)\)$/);
    if (im) out.push({ id: bid(), type: "image", src: im[1], caption: "" });
    else if (l === "---") out.push(nb("divider"));
    else if (l.startsWith("### ")) out.push(nb("h3", l.slice(4)));
    else if (l.startsWith("## ")) out.push(nb("h2", l.slice(3)));
    else if (l.startsWith("# ")) out.push(nb("h1", l.slice(2)));
    else if (l.startsWith("> ")) out.push(nb("quote", l.slice(2)));
    else if (l.startsWith("- ")) out.push(nb("bullet", l.slice(2)));
    else out.push(nb("p", l));
  });
  return out.length ? out : [nb()];
};
const nodeMd = (n) => {
  if (n.nodeType === 3) return n.textContent;
  if (n.nodeType !== 1) return "";
  const t = n.tagName, inner = [...n.childNodes].map(nodeMd).join("");
  if (!inner.trim()) return inner;
  if (t === "B" || t === "STRONG") return `**${inner}**`;
  if (t === "I" || t === "EM") return `*${inner}*`;
  if (t === "A" && /^https?:/i.test(n.getAttribute("href") || "")) return `[${inner}](${n.getAttribute("href")})`;
  return inner;
};
const htmlToBlocks = (html) => {
  const doc = new DOMParser().parseFromString(`<body>${html || ""}</body>`, "text/html"), out = [];
  const push = (type, text) => { text = (text || "").replace(/\s+/g, " ").trim(); if (text) out.push(nb(type, text)); };
  const img = (n) => { const src = n.getAttribute("src") || ""; if (/^(https:|data:image)/i.test(src)) out.push({ id: bid(), type: "image", src, caption: "" }); };
  const walk = (el) => [...el.childNodes].forEach((n) => {
    if (n.nodeType === 3) { push("p", n.textContent); return; }
    if (n.nodeType !== 1) return;
    const t = n.tagName;
    if (t === "H1" || t === "H2" || t === "H3") push(t.toLowerCase(), nodeMd(n));
    else if (t === "UL" || t === "OL") [...n.children].forEach((li) => push(t === "OL" ? "number" : n.className === "check" ? "todo" : "bullet", nodeMd(li)));
    else if (t === "BLOCKQUOTE") push("quote", nodeMd(n));
    else if (t === "HR") out.push(nb("divider"));
    else if (t === "IMG") img(n);
    else if (t === "P" || t === "PRE") { push("p", nodeMd(n)); n.querySelectorAll("img").forEach(img); }
    else walk(n);
  });
  walk(doc.body);
  return out.length ? out : [nb()];
};
const memoBlocks = (m) => (m.blocks?.length ? m.blocks : m.html ? htmlToBlocks(m.html) : mdToBlocks(m.body || ""));

function Inline({ t }) {
  return (t || "").split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\[[^\]]+\]\([^)]+\))/g).map((x, i) => {
    let m;
    if ((m = x.match(/^\*\*([^*]+)\*\*$/))) return <b key={i} className="font-bold text-white">{m[1]}</b>;
    if ((m = x.match(/^\*([^*]+)\*$/))) return <i key={i}>{m[1]}</i>;
    if ((m = x.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/))) return <a key={i} href={m[2]} target="_blank" rel="noreferrer noopener" className="font-medium text-red-500 underline decoration-red-500/40 underline-offset-4">{m[1]}</a>;
    return x;
  });
}

// Страница чтения: узкая колонка, крупный шрифт, большие интервалы — удобно с телефона
function Article({ m, progress }) {
  const blocks = memoBlocks(m);
  const [pr, setPr] = useState(0);
  useEffect(() => {
    if (!progress) return;
    const f = () => { const h = document.documentElement.scrollHeight - window.innerHeight; setPr(h > 0 ? Math.min(1, window.scrollY / h) : 0); };
    f(); window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  const els = []; let i = 0;
  while (i < blocks.length) {
    const b = blocks[i];
    if (b.type === "bullet" || b.type === "number" || b.type === "todo") {
      let j = i; const items = [];
      while (j < blocks.length && blocks[j].type === b.type) { items.push(blocks[j]); j++; }
      els.push(b.type === "number"
        ? <ol key={b.id} className="list-decimal space-y-2.5 pl-6 marker:font-semibold marker:text-red-500">{items.map((x) => <li key={x.id} className="whitespace-pre-wrap pl-1"><Inline t={x.text} /></li>)}</ol>
        : b.type === "bullet"
          ? <ul key={b.id} className="list-disc space-y-2.5 pl-6 marker:text-red-500">{items.map((x) => <li key={x.id} className="whitespace-pre-wrap pl-1"><Inline t={x.text} /></li>)}</ul>
          : <ul key={b.id} className="space-y-2.5">{items.map((x) => <li key={x.id} className="flex gap-3"><span className={`mt-[7px] flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${x.checked ? "border-red-600 bg-red-600" : "border-neutral-600"}`}>{x.checked && <Check size={13} />}</span><span className="whitespace-pre-wrap"><Inline t={x.text} /></span></li>)}</ul>);
      i = j; continue;
    }
    const k = b.id;
    if (b.type === "h1") els.push(<h2 key={k} className="pt-6 text-[28px] font-extrabold leading-tight tracking-tight text-white"><Inline t={b.text} /></h2>);
    else if (b.type === "h2") els.push(<h3 key={k} className="pt-5 text-[23px] font-bold leading-snug tracking-tight text-white"><Inline t={b.text} /></h3>);
    else if (b.type === "h3") els.push(<h4 key={k} className="pt-3 text-[19px] font-semibold leading-snug text-white"><Inline t={b.text} /></h4>);
    else if (b.type === "quote") els.push(<blockquote key={k} className="whitespace-pre-wrap border-l-4 border-red-600 py-1 pl-5 text-[19px] italic leading-relaxed text-neutral-200"><Inline t={b.text} /></blockquote>);
    else if (b.type === "callout") els.push(<div key={k} className="flex gap-3 rounded-2xl border border-red-600/30 bg-red-600/10 p-4"><span className="text-xl leading-7">💡</span><p className="whitespace-pre-wrap text-neutral-100"><Inline t={b.text} /></p></div>);
    else if (b.type === "divider") els.push(<hr key={k} className="my-3 border-white/10" />);
    else if (b.type === "image") { if (b.src) els.push(<figure key={k} className="space-y-2"><img src={b.src} alt={b.caption || ""} loading="lazy" onError={(e) => { e.currentTarget.style.display = "none"; }} className="w-full rounded-2xl" />{b.caption && <figcaption className="text-center text-sm text-neutral-500">{b.caption}</figcaption>}</figure>); }
    else if (b.text.trim()) els.push(<p key={k} className="whitespace-pre-wrap"><Inline t={b.text} /></p>);
    i++;
  }
  return (
    <>
      {progress && <div className="fixed inset-x-0 top-0 z-30 h-1"><div className="h-full bg-red-600 transition-[width]" style={{ width: `${pr * 100}%` }} /></div>}
      <article className="mx-auto max-w-[38rem] pb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-red-500">Памятка · {readMin(blocks)} мин чтения</p>
        <h1 className="mt-3 text-[32px] font-extrabold leading-[1.15] tracking-tight text-white">{m.title}</h1>
        <div className="mt-4 flex items-center gap-3 border-b border-white/10 pb-6">
          <img src={TRAINER_PHOTO} alt="" className="h-10 w-10 rounded-full bg-neutral-800 object-cover object-top" />
          <div className="text-sm leading-tight"><p className="font-semibold text-white">Югай Антон</p><p className="text-neutral-500">Твой друг и тренер</p></div>
        </div>
        <div className="mt-6 space-y-5 text-[17px] leading-[1.8] text-neutral-300">{els}</div>
      </article>
    </>
  );
}

function Grow({ inner, value, ...p }) {
  const r = useRef(null);
  useEffect(() => { const e = r.current; if (e) { e.style.height = "0px"; e.style.height = e.scrollHeight + "px"; } }, [value]);
  return <textarea ref={(e) => { r.current = e; inner && inner(e); }} rows={1} value={value} {...p} />;
}

const BCLS = {
  p: "text-base leading-7", h1: "text-3xl font-extrabold leading-tight", h2: "text-2xl font-bold leading-snug", h3: "text-xl font-semibold leading-snug",
  bullet: "text-base leading-7", number: "text-base leading-7", todo: "text-base leading-7",
  quote: "border-l-4 border-red-600 pl-4 text-base italic leading-7", callout: "text-base leading-7",
};

function BlockEditor({ value, onChange }) {
  const [blocks, setBlocks] = useState(() => (value && value.length ? value : [nb()]));
  const [menu, setMenu] = useState(null), [idx, setIdx] = useState(0), [dismiss, setDismiss] = useState(null), [active, setActive] = useState(null), [link, setLink] = useState(null);
  const bl = useRef(blocks); bl.current = blocks;
  const focus = useRef(null), last = useRef({ id: null, s: 0, e: 0 }), refs = useRef({}), fileEl = useRef(null), imgFor = useRef(null);
  const commit = (next, f) => { setBlocks(next); onChange(next); if (f) focus.current = f; };
  useEffect(() => {
    if (!focus.current) return;
    const { id, pos } = focus.current; focus.current = null;
    const el = refs.current[id]; if (!el) return;
    el.focus(); const p = pos == null ? el.value.length : pos; el.setSelectionRange(p, p);
  });
  const ix = (id) => blocks.findIndex((b) => b.id === id);
  const upd = (id, patch, f) => commit(blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)), f);

  const sb = blocks.find((b) => b.id === last.current.id && TEXTY.includes(b.type) && /^\/\S*$/.test(b.text) && dismiss !== b.id);
  const cur = menu || (sb ? { id: sb.id, mode: "slash", q: sb.text.slice(1).toLowerCase() } : null);
  const list = cur ? BT.filter(([, l, , k]) => !cur.q || l.toLowerCase().includes(cur.q) || k.includes(cur.q)) : [];

  const addImage = async (file, id, replace) => {
    if (!file || !file.type.startsWith("image/")) return;
    const src = await fileToUrl(file), c = bl.current, i = c.findIndex((b) => b.id === id), next = [...c];
    if (replace && i >= 0) next[i] = { ...c[i], src };
    else next.splice(i < 0 ? c.length : i + 1, 0, { id: bid(), type: "image", src, caption: "" });
    commit(next);
  };
  const askImage = (id) => { imgFor.current = id; fileEl.current.click(); };

  const pick = (type) => {
    const { id, mode } = cur, i = ix(id), b = blocks[i], next = [...blocks];
    const n = type === "image" ? { id: bid(), type, src: "", caption: "" } : nb(type);
    const media = type === "divider" || type === "image";
    let f = null;
    if (mode === "convert" && !media && TEXTY.includes(b.type)) { next[i] = { ...b, type }; f = { id, pos: b.text.length }; }
    else {
      const at = mode === "slash" ? i : i + 1;
      if (mode === "slash") next.splice(i, 1);
      const add = media ? [n, nb()] : [n];
      next.splice(at, 0, ...add);
      f = { id: media ? add[1].id : n.id, pos: 0 };
    }
    commit(next, f); setMenu(null); setIdx(0); setDismiss(null);
    if (type === "image") askImage(n.id);
  };

  const onText = (b, v) => {
    if (b.type === "p") {
      const sh = [[/^# $/, "h1"], [/^## $/, "h2"], [/^### $/, "h3"], [/^[-*] $/, "bullet"], [/^1\. $/, "number"], [/^\[\] $/, "todo"], [/^> $/, "quote"]];
      for (const [re, t] of sh) if (re.test(v)) { upd(b.id, { type: t, text: "" }, { id: b.id, pos: 0 }); return; }
      if (v === "---") { const i = ix(b.id), next = [...blocks], p = nb(); next.splice(i, 1, nb("divider"), p); commit(next, { id: p.id, pos: 0 }); return; }
    }
    upd(b.id, { text: v }); setDismiss(null); setIdx(0);
  };
  const go = (i, d) => { for (let j = i + d; j >= 0 && j < blocks.length; j += d) if (TEXTY.includes(blocks[j].type)) { focus.current = { id: blocks[j].id, pos: d < 0 ? null : 0 }; setBlocks([...blocks]); return; } };

  const onKey = (e, b) => {
    const ta = e.target, s = ta.selectionStart, en = ta.selectionEnd, i = ix(b.id);
    if (cur && cur.id === b.id && list.length) {
      if (e.key === "ArrowDown") { e.preventDefault(); setIdx((idx + 1) % list.length); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setIdx((idx + list.length - 1) % list.length); return; }
      if (e.key === "Enter") { e.preventDefault(); pick(list[Math.min(idx, list.length - 1)][0]); return; }
      if (e.key === "Escape") { e.preventDefault(); setDismiss(b.id); setMenu(null); return; }
    }
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      const listy = ["bullet", "number", "todo"].includes(b.type);
      if (listy && !b.text) { upd(b.id, { type: "p" }, { id: b.id, pos: 0 }); return; }
      const n = nb(listy ? b.type : "p", b.text.slice(en)), next = [...blocks];
      next[i] = { ...b, text: b.text.slice(0, s) }; next.splice(i + 1, 0, n);
      commit(next, { id: n.id, pos: 0 }); return;
    }
    if (e.key === "Backspace" && s === 0 && en === 0) {
      if (b.type !== "p") { e.preventDefault(); upd(b.id, { type: "p" }, { id: b.id, pos: 0 }); return; }
      if (i > 0) {
        e.preventDefault();
        const p = blocks[i - 1], next = [...blocks];
        if (TEXTY.includes(p.type)) { next[i - 1] = { ...p, text: p.text + b.text }; next.splice(i, 1); commit(next, { id: p.id, pos: p.text.length }); }
        else { next.splice(i - 1, 1); commit(next, { id: b.id, pos: 0 }); }
      }
      return;
    }
    if (e.key === "ArrowUp" && s === 0 && en === 0 && !e.shiftKey) { e.preventDefault(); go(i, -1); }
    if (e.key === "ArrowDown" && s === b.text.length && en === s && !e.shiftKey) { e.preventDefault(); go(i, 1); }
  };

  const wrap = (a, z = a, url) => {
    const { id, s, e } = last.current, b = bl.current.find((x) => x.id === id);
    if (!b || !TEXTY.includes(b.type)) return;
    const sel = b.text.slice(s, e) || "текст", ins = url ? `[${sel}](${url})` : a + sel + z;
    commit(bl.current.map((x) => (x.id === id ? { ...x, text: b.text.slice(0, s) + ins + b.text.slice(e) } : x)), { id, pos: s + ins.length });
  };
  const move = (id, d) => { const i = ix(id), j = i + d; if (j < 0 || j >= blocks.length) return; const next = [...blocks]; [next[i], next[j]] = [next[j], next[i]]; commit(next); };
  const del = (id) => { const next = blocks.filter((b) => b.id !== id); commit(next.length ? next : [nb()]); };
  const TBn = "h-9 min-w-9 rounded-xl bg-neutral-800 px-3 text-sm text-neutral-200 active:bg-red-600";
  const pd = (e) => e.preventDefault();
  let num = 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5" onMouseDown={pd}>
        <button type="button" onClick={() => wrap("**")} className={TBn} aria-label="Жирный"><b>Ж</b></button>
        <button type="button" onClick={() => wrap("*")} className={TBn} aria-label="Курсив"><i>К</i></button>
        <button type="button" onClick={() => setLink("https://")} className={TBn}>Ссылка</button>
        <button type="button" onClick={() => { setMenu({ id: blocks[blocks.length - 1].id, mode: "insert" }); setIdx(0); }} className={`${TBn} ml-auto !bg-red-600 text-white`}>+ Блок</button>
      </div>
      {link !== null && (
        <div className="flex gap-2"><Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…" /><Btn className="shrink-0 !px-4" onClick={() => { if (/^https?:\/\/\S+$/i.test(link)) { wrap("", "", link); setLink(null); } }}>ОК</Btn><Btn red={false} className="shrink-0 !px-4" onClick={() => setLink(null)}>×</Btn></div>
      )}
      <input ref={fileEl} type="file" accept="image/*" className="hidden" onChange={(e) => { const x = e.target.files[0]; e.target.value = ""; addImage(x, imgFor.current, true); }} />
      <div className="space-y-1 rounded-2xl bg-neutral-800/60 p-3 pb-6">
        {blocks.map((b, i) => {
          num = b.type === "number" ? (blocks[i - 1]?.type === "number" ? num + 1 : 1) : 0;
          const on = active === b.id;
          const ph = b.type === "p" ? (blocks.length === 1 ? "Начните писать или нажмите «/» для команд" : on ? "Введите «/» для команд" : "") : { h1: "Название", h2: "Заголовок", h3: "Подзаголовок", quote: "Цитата", callout: "Важная мысль" }[b.type] || "Элемент списка";
          const ta = TEXTY.includes(b.type) && (
            <Grow value={b.text} placeholder={ph} inner={(e) => { if (e) refs.current[b.id] = e; else delete refs.current[b.id]; }}
              onChange={(e) => onText(b, e.target.value)} onKeyDown={(e) => onKey(e, b)}
              onFocus={(e) => { setActive(b.id); last.current = { id: b.id, s: e.target.selectionStart, e: e.target.selectionEnd }; }}
              onSelect={(e) => { last.current = { id: b.id, s: e.target.selectionStart, e: e.target.selectionEnd }; }}
              onPaste={(e) => { const f = [...e.clipboardData.files].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); addImage(f, b.id, false); } }}
              className={`w-full min-w-0 flex-1 resize-none overflow-hidden bg-transparent text-white outline-none placeholder:text-neutral-600 ${BCLS[b.type]}`} />);
          let body = ta;
          if (b.type === "bullet") body = <div className="flex gap-2"><span className="w-5 shrink-0 text-center leading-7 text-red-500">•</span>{ta}</div>;
          if (b.type === "number") body = <div className="flex gap-2"><span className="w-5 shrink-0 text-right leading-7 text-red-500">{num}.</span>{ta}</div>;
          if (b.type === "todo") body = <div className="flex gap-2"><button type="button" onMouseDown={pd} onClick={() => upd(b.id, { checked: !b.checked })} aria-label="Отметить" className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${b.checked ? "border-red-600 bg-red-600" : "border-neutral-500"}`}>{b.checked && <Check size={13} />}</button>{ta}</div>;
          if (b.type === "callout") body = <div className="flex gap-2 rounded-2xl border border-red-600/30 bg-red-600/10 p-3"><span>💡</span>{ta}</div>;
          if (b.type === "divider") body = <hr className="my-3 border-white/20" />;
          if (b.type === "image") body = (
            <div className="space-y-2">
              {b.src ? <img src={b.src} alt="" className="w-full rounded-2xl" /> : <button type="button" onClick={() => askImage(b.id)} className="w-full rounded-2xl border border-dashed border-white/20 py-8 text-sm text-neutral-400">Загрузить фото</button>}
              {b.src && <div className="flex gap-2"><input value={b.caption || ""} onChange={(e) => upd(b.id, { caption: e.target.value })} placeholder="Подпись (необязательно)" className="min-w-0 flex-1 bg-transparent text-sm text-neutral-300 outline-none placeholder:text-neutral-600" /><button type="button" onClick={() => askImage(b.id)} className="text-xs text-neutral-400">Заменить</button></div>}
            </div>);
          return (
            <div key={b.id} className="relative flex items-start gap-1" onClick={() => setActive(b.id)}>
              <button type="button" aria-label="Тип блока" onMouseDown={pd} onClick={() => { setMenu(cur && cur.id === b.id && cur.mode === "convert" ? null : { id: b.id, mode: "convert" }); setIdx(0); }} className="mt-0.5 h-7 w-6 shrink-0 rounded-lg text-xs text-neutral-600 hover:bg-neutral-700 hover:text-white">⋮⋮</button>
              <div className="min-w-0 flex-1">{body}</div>
              {on && <div className="flex shrink-0 items-center" onMouseDown={pd}>
                <button type="button" aria-label="Вверх" onClick={() => move(b.id, -1)} className="h-7 w-7 rounded-lg text-neutral-400 hover:bg-neutral-700">↑</button>
                <button type="button" aria-label="Вниз" onClick={() => move(b.id, 1)} className="h-7 w-7 rounded-lg text-neutral-400 hover:bg-neutral-700">↓</button>
                <button type="button" aria-label="Удалить блок" onClick={() => del(b.id)} className="flex h-7 w-7 items-center justify-center rounded-lg text-neutral-400 hover:bg-neutral-700"><Trash2 size={14} /></button>
              </div>}
              {cur && cur.id === b.id && list.length > 0 && (
                <div className="absolute left-6 top-full z-30 mt-1 max-h-72 w-72 max-w-[85vw] overflow-auto rounded-2xl border border-white/10 bg-neutral-900 p-1 shadow-2xl" onMouseDown={pd}>
                  <p className="px-3 py-1 text-[11px] uppercase tracking-wider text-neutral-500">{cur.mode === "insert" ? "Добавить блок" : cur.mode === "convert" ? "Превратить в" : "Блоки"}</p>
                  {list.map(([t, l, h], j) => (
                    <button key={t} type="button" onMouseEnter={() => setIdx(j)} onClick={() => pick(t)} className={`flex w-full flex-col rounded-xl px-3 py-2 text-left ${j === Math.min(idx, list.length - 1) ? "bg-neutral-800" : ""}`}><span className="text-sm font-medium text-white">{l}</span><span className="text-xs text-neutral-500">{h}</span></button>))}
                </div>)}
            </div>);
        })}
      </div>
      <p className="text-xs text-neutral-500">«/» — меню блоков. Быстрые клавиши: «# », «## », «- », «1. », «[] », «&gt; », «---». Фото можно вставить из буфера обмена. Enter — новый абзац, Shift+Enter — перенос строки.</p>
    </div>
  );
}

const MAT_CATS = ["Питание", "Тренировки", "Восстановление", "Прогресс"];
function AddMaterial({ set, onClose }) {
  const [title, setTitle] = useState(""), [cat, setCat] = useState(MAT_CATS[0]), [file, setFile] = useState(null), [link, setLink] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const pick = (e) => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 45 * 1024 * 1024) { setErr("Файл больше 45 МБ. Сожмите его или дайте ссылку."); return; } setErr(""); setFile(f); if (!title.trim()) setTitle(f.name.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ")); };
  const save = async () => {
    if (!title.trim()) { setErr("Впишите название."); return; }
    const lk = link.trim();
    if (!file && !/^https?:\/\//i.test(lk)) { setErr(lk ? "Ссылка должна начинаться с http:// или https://" : "Выберите файл или вставьте ссылку."); return; }
    setBusy(true); setErr("");
    try {
      let rec = { id: uid(), title: title.trim(), cat, kind: "link", url: lk };
      if (file) {
        if (!CLOUD) throw Object.assign(new Error("local"), { code: "local" });
        const up = await uploadMaterial(file);
        rec = { ...rec, kind: file.type === "application/pdf" || /\.pdf$/i.test(file.name) ? "pdf" : "img", url: up.url, file: up.path };
      }
      set((d) => { d.memos ||= []; d.memos.push(rec); });
      onClose();
    } catch (e) {
      setErr(e.code === "local" ? "Загрузка файлов работает в онлайн-версии (с Supabase). Здесь можно добавить только ссылку." : e.code === "auth" ? "Сессия тренера закончилась. Выйдите и войдите заново." : e.code === "forbidden" ? "Нет прав на загрузку. Проверьте правила хранилища (SQL в инструкции)." : e.code === "network" ? "Нет связи. Попробуйте ещё раз." : "Не удалось загрузить файл. " + (e.message || ""));
      setBusy(false);
    }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/70 p-4" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="mt-10 w-full max-w-md space-y-4 rounded-3xl border border-white/10 bg-neutral-900 p-5">
        <h3 className="text-xl font-extrabold">Добавить материал</h3>
        <div><p className="mb-1.5 text-xs text-neutral-400">Название</p><Input placeholder="Например: Методичка продуктов" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
        <div><p className="mb-1.5 text-xs text-neutral-400">Категория</p><div className="flex flex-wrap gap-2">{MAT_CATS.map((c) => <button key={c} type="button" onClick={() => setCat(c)} className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${cat === c ? "bg-red-600 text-white" : "bg-neutral-800 text-neutral-400"}`}>{c}</button>)}</div></div>
        <div><p className="mb-1.5 text-xs text-neutral-400">Файл</p>
          <label className="block cursor-pointer rounded-2xl border border-dashed border-neutral-600 p-4 text-center text-sm font-semibold text-neutral-200">
            {file ? <>📎 {file.name}<span className="mt-1 block text-xs font-normal text-neutral-500">{Math.max(1, Math.round(file.size / 1024))} КБ · нажмите, чтобы заменить</span></> : <>📎 Выбрать PDF или картинку</>}
            <input type="file" accept="application/pdf,image/*" className="hidden" onChange={pick} />
          </label></div>
        <div><p className="mb-1.5 text-xs text-neutral-400">Или ссылка (необязательно)</p><Input placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} /></div>
        {err && <p className="text-sm text-red-400">{err}</p>}
        <div className="flex gap-2"><Btn className="flex-1" onClick={save} disabled={busy}>{busy ? "Загружаю…" : "Сохранить"}</Btn><Btn red={false} onClick={onClose} disabled={busy}>Отмена</Btn></div>
        <p className="text-xs text-neutral-500">Русские буквы в имени файла заменятся автоматически, название останется как вы написали.</p>
      </div>
    </div>);
}

function MemosTab({ db, set }) {
  const blank = { id: "", title: "", blocks: [nb()], link: "" };
  const [f, setF] = useState(blank), [ver, setVer] = useState(0), [prev, setPrev] = useState(false);
  const load = (v) => { setF(v); setVer((n) => n + 1); setPrev(false); };
  const clean = (bl) => bl.filter((b) => b.type === "divider" || b.type === "image" ? (b.type === "divider" || b.src) : b.text.trim());
  const save = () => {
    const blocks = clean(f.blocks);
    if (!f.title.trim() || !blocks.length) return;
    const m = { id: f.id, title: f.title.trim(), blocks, link: f.link || "" };
    set((d) => { d.memos ||= []; if (m.id) { const k = d.memos.findIndex((x) => x.id === m.id); if (k >= 0) d.memos[k] = m; else d.memos.push(m); } else d.memos.push({ ...m, id: uid() }); });
    load(blank);
  };
  const [addOpen, setAddOpen] = useState(false), [delArm, setDelArm] = useState(null), [view, setView] = useState(null);
  if (view && (db.memos || []).some((x) => x.id === view)) return <Memos memos={db.memos || []} open={view} setOpen={setView} onBack={() => setView(null)} backLabel="К списку материалов" />;
  const delMemo = (x) => {
    if (x.kind && delArm !== x.id) { setDelArm(x.id); return; }
    setDelArm(null); set((d) => { d.memos = d.memos.filter((y) => y.id !== x.id); });
    if (x.file) deleteMaterial(x.file).catch(() => {});
  };
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3"><H>Методички</H><Btn onClick={() => setAddOpen(true)}>+ Добавить материал</Btn></div>
      {addOpen && <AddMaterial set={set} onClose={() => setAddOpen(false)} />}
      {(db.memos || []).map((x) => (
        <Card key={x.id} className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {x.kind && <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[11px] font-extrabold ${x.kind === "link" ? "bg-sky-950 text-sky-300" : "bg-red-950 text-red-300"}`}>{x.kind === "pdf" ? "PDF" : x.kind === "img" ? "IMG" : "URL"}</span>}
            <div className="min-w-0"><p className="font-semibold">{x.title}</p><p className="text-xs text-neutral-500">{x.kind ? `${x.cat || "Материал"} · ${x.kind === "link" ? "ссылка" : x.kind === "pdf" ? "PDF" : "картинка"}` : x.n ? `${x.cat || "Методичка"} · ${x.n} стр.` : `${readMin(memoBlocks(x))} мин чтения`}</p></div>
          </div>
          <div className="flex items-center gap-3">
            {x.url ? <a href={x.url} target="_blank" rel="noreferrer noopener" className="text-sm font-semibold text-red-400">Открыть ↗</a> : <button onClick={() => setView(x.id)} className="text-sm font-semibold text-red-400">Открыть</button>}
            {delArm === x.id && <span className="text-xs text-red-300">Удалить материал? Файл тоже удалится.</span>}
            {delArm === x.id && <button onClick={() => setDelArm(null)} className="text-sm text-neutral-400">Отмена</button>}
            <button onClick={() => delMemo(x)} aria-label="Удалить">{delArm === x.id ? <span className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold">Удалить</span> : <Trash2 size={18} className="text-neutral-500" />}</button>
          </div>
        </Card>))}
    </div>
  );
}

function AccessTab({ db, set }) {
  const upd = (id, patch) => set((d) => { Object.assign(d.clients.find((y) => y.id === id), patch); });
  return (
    <div className="space-y-4">
      <H>Доступ клиентов</H>
      {db.clients.map((c) => {
        const on = c.active !== false, exp = c.paidUntil && c.paidUntil < today();
        return (
          <Card key={c.id} className="space-y-3">
            <div className="flex items-center justify-between">
              <div><p className="font-bold">{c.name}</p><p className="text-xs text-neutral-500">{on ? "Доступ открыт" : "Доступ закрыт"}{exp && <span className="ml-2 text-red-400">· срок оплаты истёк</span>}</p></div>
              <button role="switch" aria-checked={on} aria-label={`Доступ: ${c.name}`} onClick={() => upd(c.id, { active: !on })} className={`relative h-7 w-12 rounded-full transition ${on ? "bg-red-600" : "bg-neutral-700"}`}><span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-all ${on ? "left-[22px]" : "left-0.5"}`} /></button>
            </div>
            <label className="flex items-center gap-2 text-xs text-neutral-400">Оплачено до <input type="date" value={c.paidUntil || ""} onChange={(e) => upd(c.id, { paidUntil: e.target.value })} className="rounded-xl bg-neutral-800 px-3 py-2 text-white [color-scheme:dark]" /></label>
          </Card>);
      })}
    </div>
  );
}

function DeleteClient({ client, set, onDone }) {
  const [ask, setAsk] = useState(false);
  const del = () => { set((d) => { d.clients = d.clients.filter((c) => c.id !== client.id); d.plans = d.plans.filter((p) => p.clientId !== client.id); delete d.logs[client.id]; if (d.weights) delete d.weights[client.id]; }); onDone(); };
  return ask ? (
    <Card className="space-y-2 border-red-600/40">
      <p className="text-sm">Удалить клиента «{client.name}» навсегда? Пропадут его программа, замеры, веса и история. Его ссылка перестанет работать. Отменить нельзя.</p>
      <div className="flex gap-2"><Btn onClick={del}>Да, удалить</Btn><Btn red={false} onClick={() => setAsk(false)}>Отмена</Btn></div>
    </Card>
  ) : <button type="button" onClick={() => setAsk(true)} className="w-full py-2 text-sm text-red-400 underline">Удалить клиента</button>;
}

function TierPanel({ set, client }) {
  const [tg, setTg] = useState(tgOf(client)), [saved, setSaved] = useState(false), t = tierOf(client);
  const setTier = (v) => set((d) => { d.clients.find((y) => y.id === client.id).tier = v; });
  const saveTg = () => { const v = tg.trim().replace(/^(https?:\/\/)?(t\.me\/)?@?/i, ""); set((d) => { d.clients.forEach((c) => { c.tg = v; }); }); setTg(v); setSaved(true); };
  return (
    <Card className="space-y-3">
      <div><p className="font-semibold">Тариф клиента</p><p className="text-xs text-neutral-500">«Ведение» — с обратной связью по технике. «Программа» — только тренировки.</p></div>
      <div className="grid grid-cols-2 gap-2">{[["coaching", "Ведение"], ["program", "Программа"]].map(([k, l]) => <button key={k} type="button" onClick={() => setTier(k)} className={`rounded-2xl py-3 text-sm font-semibold ${t === k ? "bg-red-600 text-white" : "bg-neutral-800 text-neutral-300"}`}>{l}</button>)}</div>
      {t === "coaching" && (
        <div className="space-y-2">
          <p className="text-xs text-neutral-500">Ваш Telegram — клиенты на «Ведении» отправят видео техники сюда (один ник для всех клиентов)</p>
          <div className="flex gap-2"><Input placeholder="например, anton_trainer" value={tg} onChange={(e) => { setTg(e.target.value); setSaved(false); }} /><Btn onClick={saveTg}>{saved ? "✓" : "Сохранить"}</Btn></div>
        </div>
      )}
    </Card>
  );
}

function Upsell({ me, title, text, compact }) {
  const [msg, setMsg] = useState(""), tg = tgOf(me);
  const go = () => {
    const t = `${me.name}: хочу перейти на онлайн-ведение с обратной связью`;
    try { navigator.clipboard?.writeText(t); } catch {}
    setMsg(tg ? "Текст скопирован — вставьте его в чат с тренером." : "Напишите тренеру, что хотите онлайн-ведение.");
    if (tg) openTg(tg);
  };
  const body = (<>
    <div className="flex items-start gap-3"><span className="mt-0.5 rounded-full bg-red-600/20 p-2"><Lock size={16} className="text-red-400" /></span><div><p className="font-semibold">{title}</p><p className="text-sm text-neutral-400">{text}</p></div></div>
    <Btn onClick={go} className="w-full">Хочу онлайн-ведение</Btn>
    {msg && <p className="text-xs text-neutral-400">{msg}</p>}
  </>);
  return compact ? <div className="space-y-3 rounded-2xl bg-neutral-800 p-3">{body}</div> : <Card className="space-y-3 border-red-600/30">{body}</Card>;
}

function TechCheck({ me, p, e, L, set, ensure }) {
  const c = L.checks?.[e.id], tg = tgOf(me), [msg, setMsg] = useState(""), [nick, setNick] = useState(""), [lnk, setLnk] = useState("");
  if (tierOf(me) !== "coaching") return <Upsell me={me} compact title="Разбор техники тренером" text="Отправляешь видео — тренер разбирает технику и отвечает в Telegram. Доступно в онлайн-ведении." />;
  const send = () => {
    const text = `${me.name} · ${e.name}${scheme(e) ? " · " + scheme(e) : ""} · тренировка ${p.date.split("-").reverse().join(".")} — проверь технику`;
    if (BOT_USERNAME) {
      set((d) => { const l = ensure(d); (l.checks ||= {})[e.id] = { ...(l.checks?.[e.id] || {}), name: e.name, planId: p.id, date: p.date, st: "wait", ts: Date.now() }; });
      setMsg("Открылся Telegram: нажмите «Старт» и пришлите видео боту.");
      openUrl(`https://t.me/${BOT_USERNAME}?start=${me.token || me.id}_${e.id}`);
      return;
    }
    try { navigator.clipboard?.writeText(text); } catch {}
    set((d) => { const l = ensure(d); (l.checks ||= {})[e.id] = { name: e.name, planId: p.id, date: p.date, st: "wait", ts: Date.now() }; });
    setMsg(tg ? "Текст скопирован. Вставьте его в чат и приложите видео." : "Тренер отмечен. Отправьте ему видео в Telegram.");
    if (tg) openTg(tg);
  };
  return (
    <div className="space-y-2 rounded-2xl bg-neutral-800 p-3">
      <button type="button" onClick={send} className="flex w-full items-center justify-center gap-2 rounded-full bg-neutral-700 py-2.5 text-sm font-semibold text-neutral-100"><Video size={16} />{c ? "Отправить новое видео тренеру" : "Отправить видео тренеру"}</button>
      {msg && <p className="text-xs text-neutral-400">{msg}</p>}
      {c?.st === "wait" && !BOT_USERNAME && (
        <div className="space-y-2 border-t border-white/10 pt-2">
          <p className="text-xs text-neutral-500">Чтобы тренер быстрее нашёл видео (необязательно):</p>
          {!L.tgUser && <div className="flex gap-2"><Input placeholder="Твой ник в Telegram, @name" value={nick} onChange={(ev) => setNick(ev.target.value)} /><Btn red={false} onClick={() => { const v = nick.trim().replace(/^(https?:\/\/)?(t\.me\/)?@?/i, ""); if (v) set((d) => { ensure(d).tgUser = v; }); }}>OK</Btn></div>}
          <div className="flex gap-2"><Input placeholder="Ссылка на видео (Google Drive, YouTube…)" value={lnk} onChange={(ev) => setLnk(ev.target.value)} /><Btn red={false} onClick={() => { const v = lnk.trim(); if (v) { set((d) => { const l = ensure(d); if (l.checks?.[e.id]) l.checks[e.id].link = v; }); setLnk(""); } }}>OK</Btn></div>
          {c.link && <p className="text-xs text-neutral-400">Ссылка передана тренеру ✓</p>}
        </div>
      )}
    </div>
  );
}

const MACRO_F = [["kcal", "Калории", "ккал"], ["p", "Белки", "г"], ["f", "Жиры", "г"], ["c", "Углеводы", "г"]];
const macrosOf = (c) => { const m = c?.macros || {}; return Object.fromEntries(MACRO_F.map(([k]) => [k, Number(m[k]) > 0 ? Number(m[k]) : 0])); };

function MacrosCard({ me }) {
  const m = macrosOf(me);
  if (!m.kcal && !m.p && !m.f && !m.c) return <Card><p className="font-semibold">Питание (КБЖУ)</p><p className="text-sm text-neutral-500">Тренер скоро добавит твою норму калорий, белков, жиров и углеводов.</p></Card>;
  return (
    <Card className="space-y-3">
      <p className="font-semibold">Питание (КБЖУ) на день</p>
      <div className="grid grid-cols-2 gap-3">
        {MACRO_F.filter(([k]) => m[k]).map(([k, l, u]) => (
          <div key={k} className="rounded-2xl bg-neutral-800 p-3"><p className="text-xs text-neutral-500">{l}</p><p className="text-xl font-bold">{m[k]} <span className="text-xs text-neutral-500">{u}</span></p></div>
        ))}
      </div>
    </Card>
  );
}

function MacrosPanel({ set, client }) {
  const init = () => Object.fromEntries(MACRO_F.map(([k]) => [k, macrosOf(client)[k] ? String(macrosOf(client)[k]) : ""]));
  const [f, setF] = useState(init), [saved, setSaved] = useState(false);
  const num = (v) => { const n = parseFloat(String(v).replace(",", ".")); return n > 0 ? Math.round(n) : 0; };
  const est = num(f.p) * 4 + num(f.c) * 4 + num(f.f) * 9;
  const save = () => {
    const m = Object.fromEntries(MACRO_F.map(([k]) => [k, num(f[k])]));
    set((d) => { const c = d.clients.find((y) => y.id === client.id); c.macros = m; if (m.kcal) { c.goals = { ...(c.goals || {}) }; c.goals.cal = { on: c.goals.cal?.on ?? true, goal: m.kcal }; } });
    setSaved(true);
  };
  return (
    <Card className="space-y-3">
      <div><p className="font-semibold">Питание: КБЖУ клиента</p><p className="text-xs text-neutral-500">Клиент увидит норму в профиле. Калории также становятся целью привычки «Калории».</p></div>
      <div className="grid grid-cols-2 gap-3">
        {MACRO_F.map(([k, l, u]) => (
          <label key={k} className="space-y-1 text-xs text-neutral-500">{l}, {u}
            <input type="number" inputMode="decimal" min="0" value={f[k]} onChange={(e) => { setSaved(false); setF({ ...f, [k]: e.target.value }); }} className="w-full rounded-xl bg-neutral-800 px-3 py-2 text-base text-white outline-none focus:ring-1 focus:ring-red-500" />
          </label>
        ))}
      </div>
      {est > 0 && <p className="text-xs text-neutral-500">По Б/Ж/У выходит около {est} ккал{num(f.kcal) ? ` (задано ${num(f.kcal)})` : ""}.</p>}
      <Btn onClick={save}>{saved ? "Сохранено ✓" : "Сохранить"}</Btn>
    </Card>
  );
}

function GoalsPanel({ set, client }) {
  const init = () => Object.fromEntries(HABIT_BASE.map(([k]) => { const g = goalOf(client, k); return [k, { on: g.on, goal: String(g.goal) }]; }));
  const [f, setF] = useState(init), [saved, setSaved] = useState(false);
  const ch = (k, p) => { setSaved(false); setF((x) => ({ ...x, [k]: { ...x[k], ...p } })); };
  const save = () => {
    const goals = Object.fromEntries(HABIT_BASE.map(([k, , def]) => { const n = parseFloat(String(f[k].goal).replace(",", ".")); return [k, { on: f[k].on, goal: n > 0 ? n : def }]; }));
    set((d) => { d.clients.find((y) => y.id === client.id).goals = goals; });
    setF(Object.fromEntries(Object.entries(goals).map(([k, v]) => [k, { on: v.on, goal: String(v.goal) }])));
    setSaved(true);
  };
  return (
    <Card className="space-y-3">
      <div><p className="font-semibold">Привычки и цели клиента</p><p className="text-xs text-neutral-500">Включи нужные привычки и задай дневную цель — клиент увидит их на главной.</p></div>
      {HABIT_BASE.map(([k, l, , , u, I]) => (
        <div key={k} className={`flex items-center gap-3 rounded-2xl bg-neutral-800 p-3 ${f[k].on ? "" : "opacity-60"}`}>
          <button type="button" role="switch" aria-checked={f[k].on} aria-label={`Привычка «${l}»`} onClick={() => ch(k, { on: !f[k].on })} className={`relative h-6 w-11 shrink-0 rounded-full transition ${f[k].on ? "bg-red-600" : "bg-neutral-600"}`}>
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${f[k].on ? "left-[22px]" : "left-0.5"}`} />
          </button>
          <I size={18} className="shrink-0 text-red-500" />
          <span className="flex-1 text-sm">{l}</span>
          <input type="number" inputMode="decimal" min="0" step="any" disabled={!f[k].on} value={f[k].goal} onChange={(e) => ch(k, { goal: e.target.value })} aria-label={`Цель: ${l}`} className="w-24 rounded-xl bg-neutral-900 px-3 py-2 text-right text-sm outline-none focus:ring-1 focus:ring-red-500" />
          <span className="w-10 text-xs text-neutral-500">{u}</span>
        </div>
      ))}
      <Btn onClick={save}>{saved ? "Сохранено ✓" : "Сохранить"}</Btn>
    </Card>
  );
}

function ClientCalendar({ db, set, client }) {
  const L = db.logs[client.id] || {}, [sel, setSel] = useState(null), [askDel, setAskDel] = useState(null);
  const plans = db.plans.filter((p) => p.clientId === client.id).sort((a, b) => a.date.localeCompare(b.date));
  const doneN = plans.filter((p) => L.done?.[p.id]).length, missN = plans.filter((p) => isMissed(p, L)).length, left = plans.length - doneN - missN;
  const dayPlans = sel ? plans.filter((p) => p.date === sel) : [];
  const mark = (p, st) => set((d) => {
    d.logs[client.id] ||= { days: {}, done: {}, sets: {} };
    const l = d.logs[client.id]; l.done ||= {}; l.missed ||= {};
    delete l.done[p.id]; delete l.missed[p.id];
    if (st === "done") l.done[p.id] = p.date;
    if (st === "missed") l.missed[p.id] = true;
  });
  const dropPlans = (all) => set((d) => {
    const ids = new Set(d.plans.filter((p) => p.clientId === client.id && (all || !d.logs[client.id]?.done?.[p.id])).map((p) => p.id));
    d.plans = d.plans.filter((p) => !ids.has(p.id));
    const l = d.logs[client.id]; if (l && all) { ids.forEach((id) => { delete l.done?.[id]; delete l.missed?.[id]; }); }
  });
  const undone = plans.filter((p) => !L.done?.[p.id]).length;
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-1"><p className="font-semibold">Тренировки</p><p className="text-xs text-neutral-400">Выполнено {doneN} · пропущено {missN} · впереди {left}</p></div>
      {plans.length > 0 ? <MonthCal plans={plans} L={L} onPick={setSel} sel={sel} compact /> : <p className="text-sm text-neutral-500">Программы пока нет — создайте её в конструкторе.</p>}
      {sel && dayPlans.length > 0 && (
        <div className="space-y-3 rounded-2xl bg-neutral-800 p-3">
          <p className="text-xs text-neutral-400">{dayLong(sel)}</p>
          {dayPlans.map((p) => {
            const done = !!L.done?.[p.id], miss = !done && !!L.missed?.[p.id];
            return (
              <div key={p.id} className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold">{p.title} <span className="text-xs font-normal text-neutral-500">{p.exercises.length} упр.</span></p>
                  <button type="button" aria-label="Удалить тренировку" onClick={() => { set((d) => { d.plans = d.plans.filter((x) => x.id !== p.id); }); setSel(null); }}><Trash2 size={16} className="text-neutral-500 hover:text-red-500" /></button>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => mark(p, done ? null : "done")} className={`flex-1 rounded-full py-2 text-sm ${done ? "bg-red-600 text-white" : "bg-neutral-700 text-neutral-200"}`}>Выполнил</button>
                  <button type="button" onClick={() => mark(p, miss ? null : "missed")} className={`flex-1 rounded-full py-2 text-sm ${miss ? "border border-red-600 text-red-400" : "bg-neutral-700 text-neutral-200"}`}>Пропустил</button>
                </div>
                {!done && !miss && p.date < today() && <p className="text-xs text-neutral-500">Не отмечена — считается пропущенной</p>}
              </div>);
          })}
        </div>
      )}
      {!sel && plans.length > 0 && <p className="text-xs text-neutral-500">Нажмите на день с тренировкой, чтобы отметить, выполнена она или пропущена.</p>}
      {plans.length > 0 && (askDel ? (
        <div className="space-y-2 rounded-2xl border border-red-600/40 p-3">
          <p className="text-sm">{askDel === "all" ? `Удалить всю программу (${plans.length} трен.), включая выполненные? История выполнения пропадёт.` : `Удалить невыполненные тренировки (${undone})? Выполненные останутся в истории.`}</p>
          <div className="flex gap-2"><Btn onClick={() => { dropPlans(askDel === "all"); setSel(null); setAskDel(null); }}>Да, удалить</Btn><Btn red={false} onClick={() => setAskDel(null)}>Отмена</Btn></div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {undone > 0 && undone < plans.length && <button type="button" onClick={() => setAskDel("undone")} className="text-red-400 underline">Удалить невыполненные</button>}
          <button type="button" onClick={() => setAskDel("all")} className="text-red-400 underline">Удалить всю программу</button>
        </div>
      ))}
    </Card>
  );
}

function ExtendPanel({ db, set, client }) {
  const [n, setN] = useState("12"), [msg, setMsg] = useState("");
  const L = db.logs[client.id] || {};
  const mine = db.plans.filter((p) => p.clientId === client.id).sort((a, b) => a.date.localeCompare(b.date));
  const left = mine.filter((p) => !L.done?.[p.id] && p.date >= today()).length;
  const cnt = Math.max(0, Math.min(60, Math.round(+n) || 0));
  // шаблон продления: неделя с наибольшим числом тренировок среди последних трёх (из более поздних)
  const monOf = (d) => { const x = new Date(d + "T00:00:00"); return shift(d, -((x.getDay() + 6) % 7)); };
  const weeks = {}; mine.forEach((p) => { (weeks[monOf(p.date)] ||= []).push(p); });
  const recent = Object.keys(weeks).sort().slice(-3);
  const best = recent.reduce((b, w) => (!b || weeks[w].length >= weeks[b].length ? w : b), null);
  const pat = best ? weeks[best] : [];
  const run = () => {
    if (!cnt || !pat.length) return;
    const byDow = {}; pat.forEach((p) => { byDow[new Date(p.date + "T00:00:00").getDay()] = p; });
    const last = mine.at(-1).date, made = [];
    for (let i = 1; made.length < cnt && i < 800; i++) { const dt = shift(last, i), p = byDow[new Date(dt + "T00:00:00").getDay()]; if (p) made.push({ id: uid(), clientId: client.id, date: dt, title: p.title, exercises: p.exercises.map((e) => ({ ...e, id: uid() })) }); }
    set((d) => { d.plans.push(...made); });
    setMsg(`Добавлено ${made.length} трен. · до ${dayLong(made.at(-1).date)}. Веса продолжаются с последних назначенных.`);
  };
  return (
    <Card className="space-y-3">
      <div><p className="font-semibold">Продлить программу</p><p className="text-xs text-neutral-500">Осталось тренировок: {left}{mine.length ? ` · последняя ${dateRu(mine.at(-1).date)}` : ""}. Новые тренировки продолжают расписание после последней: те же дни недели и упражнения, что в самой полной из последних недель.</p></div>
      {!pat.length ? <p className="text-sm text-neutral-500">У клиента пока нет программы: сначала создайте её в «Конструкторе».</p> : (
        <div className="flex items-center gap-2">
          <span className="text-sm text-neutral-400">Ещё</span>
          <input type="number" inputMode="numeric" min="1" max="60" value={n} onChange={(e) => { setMsg(""); setN(e.target.value); }} aria-label="Сколько тренировок добавить" className="w-20 rounded-xl bg-neutral-800 px-3 py-2 text-center text-base font-semibold text-white outline-none focus:ring-1 focus:ring-red-500" />
          <span className="text-sm text-neutral-400">трен.</span>
          <Btn onClick={run} className="ml-auto">Продлить</Btn>
        </div>)}
      {msg && <p className="text-xs text-red-400">{msg}</p>}
    </Card>
  );
}

const GCOL = { chest: "#ef4444", back: "#e5e5e5", legs: "#f59e0b", shoulders: "#38bdf8", biceps: "#a78bfa", triceps: "#34d399", other: "#737373" };

// Простой линейный график: series = [{ name, color, pts: [{ x: label, y: number|null }] }], одинаковые подписи x у всех серий
function LineChart({ series, labels, unit = "", height = 170, width = 320 }) {
  const W = width, H = height, pl = 34, pr = 10, pt = 10, pb = 24;
  const ys = series.flatMap((s) => s.pts.map((p) => p.y).filter((v) => v != null));
  if (!ys.length || labels.length < 1) return <p className="text-sm text-neutral-500">Пока мало данных для графика.</p>;
  let lo = Math.min(...ys), hi = Math.max(...ys); if (lo === hi) { lo -= 1; hi += 1; } const pad = (hi - lo) * 0.12; lo -= pad; hi += pad;
  const X = (i) => pl + (labels.length === 1 ? (W - pl - pr) / 2 : (i * (W - pl - pr)) / (labels.length - 1)), Y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  const ticks = [lo + pad, (lo + hi) / 2, hi - pad];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="График">
      {ticks.map((t, k) => <g key={k}><line x1={pl} x2={W - pr} y1={Y(t)} y2={Y(t)} stroke="#262626" /><text x={pl - 4} y={Y(t) + 3} textAnchor="end" fontSize="9" fill="#737373">{Math.round(t * 10) / 10}{unit}</text></g>)}
      {labels.map((l, i) => (labels.length <= 6 || i % Math.ceil(labels.length / 6) === 0 || i === labels.length - 1) && <text key={i} x={X(i)} y={H - 6} textAnchor="middle" fontSize="9" fill="#737373">{l}</text>)}
      {series.map((s) => {
        const pts = s.pts.map((p, i) => (p.y == null ? null : [X(i), Y(p.y)]));
        let d = ""; pts.forEach((p) => { if (p) d += (d && !d.endsWith("M") ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); else d += d ? "M" : "";});
        return <g key={s.name}><path d={d.replace(/M$/, "")} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />{pts.map((p, i) => p && <circle key={i} cx={p[0]} cy={p[1]} r="3" fill={s.color} />)}</g>;
      })}
    </svg>
  );
}

const SHEET_GROUPS = [["all", "Все"], ["chest", "Грудь"], ["back", "Спина"], ["legs", "Ноги и ягодицы"], ["shoulders", "Плечи"], ["arms", "Руки"], ["other", "Пресс и другое"]];
function ReplaceSheet({ lib, mode, x, prev, hasFuture, onClose, onPick, onMove, onDelete, onNew }) {
  const [q, setQ] = useState(""), [g, setG] = useState("all"), [delArm, setDelArm] = useState(false), [nw, setNw] = useState(false), [nn, setNn] = useState(""), [ng, setNg] = useState("chest");
  const inG = (it) => { const k = it.group || "other"; return g === "all" || k === g || (g === "arms" && (k === "biceps" || k === "triceps")); };
  const items = (lib || []).filter((it) => inG(it) && (!q.trim() || it.name.toLowerCase().includes(q.trim().toLowerCase())));
  const gl = (k) => (LGROUPS.find(([a]) => a === (k || "other")) || [, "Другое"])[1];
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="max-h-[88vh] w-full max-w-xl overflow-auto rounded-t-3xl border border-white/10 bg-neutral-900 p-5 pb-8">
        <div className="flex items-start justify-between gap-3"><div><h3 className="text-xl font-extrabold">{mode === "swap" ? "Заменить упражнение" : "Добавить упражнение"}</h3>{mode === "swap" && <p className="text-xs text-neutral-500">Сейчас: {x.name}</p>}</div><button type="button" onClick={onClose} className="rounded-xl border border-neutral-700 px-3 py-1.5 text-sm text-neutral-300">✕</button></div>
        {!hasFuture && <p className="mt-3 rounded-xl bg-amber-950/50 p-3 text-xs text-amber-300">В этом дне нет невыполненных тренировок впереди, менять нечего. Сначала продлите программу.</p>}
        <div className="mt-3"><Input placeholder="Поиск по названию" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="mt-3 flex flex-wrap gap-2">{SHEET_GROUPS.map(([k, l]) => <button key={k} type="button" onClick={() => setG(k)} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${g === k ? "bg-red-600 text-white" : "bg-neutral-800 text-neutral-300"}`}>{l}</button>)}</div>
        {prev && mode === "swap" && <button type="button" onClick={() => onPick(prev)} className="mt-3 w-full rounded-xl border border-red-600/40 bg-red-950/30 px-3 py-2.5 text-left text-sm font-semibold text-red-300">↩ Вернуть прежнее: {prev.name}</button>}
        <div className="mt-3 max-h-64 space-y-1 overflow-y-auto rounded-2xl bg-neutral-950 p-1">
          {items.map((it) => { const cur = mode === "swap" && (it.id === x.libId || (!x.libId && it.name.trim().toLowerCase() === x.name.trim().toLowerCase())); return <button key={it.id} type="button" disabled={cur || !hasFuture} onClick={() => onPick({ libId: it.id, name: it.name, url: it.url || "", comment: it.comment || "" })} className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-neutral-800 disabled:opacity-40"><span>{it.name}</span><span className="shrink-0 text-[11px] text-neutral-500">{cur ? "сейчас" : gl(it.group)}</span></button>; })}
          {!items.length && <p className="p-3 text-sm text-neutral-500">Ничего не найдено.</p>}
        </div>
        {nw ? (
          <div className="mt-3 space-y-2 rounded-2xl border border-white/10 p-3">
            <Input placeholder="Название нового упражнения" value={nn} onChange={(e) => setNn(e.target.value)} />
            <select aria-label="Группа мышц" className="w-full rounded-2xl bg-neutral-800 px-4 py-3 text-sm text-neutral-200" value={ng} onChange={(e) => setNg(e.target.value)}>{LGROUPS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            <div className="flex gap-2"><Btn className="flex-1" disabled={!nn.trim() || !hasFuture} onClick={() => onNew(nn.trim(), ng)}>Сохранить в базу и поставить</Btn><Btn red={false} onClick={() => setNw(false)}>Отмена</Btn></div>
            <p className="text-xs text-neutral-500">Видео и описание можно добавить потом на вкладке «Библиотека».</p>
          </div>
        ) : <button type="button" onClick={() => setNw(true)} className="mt-3 w-full rounded-xl border border-dashed border-neutral-600 px-3 py-2.5 text-sm font-semibold text-neutral-200">+ Добавить новое упражнение</button>}
        {mode === "swap" && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
            <Btn red={false} disabled={!hasFuture} onClick={() => onMove(-1)}>↑ Выше</Btn>
            <Btn red={false} disabled={!hasFuture} onClick={() => onMove(1)}>↓ Ниже</Btn>
            <span className="flex-1" />
            {delArm ? <><span className="text-xs text-red-300">Удалить из дня?</span><Btn onClick={onDelete}>Удалить</Btn><Btn red={false} onClick={() => setDelArm(false)}>Нет</Btn></> : <Btn red={false} disabled={!hasFuture} onClick={() => setDelArm(true)}><span className="text-red-400">Удалить из дня</span></Btn>}
          </div>)}
        <p className="mt-3 text-xs text-neutral-500">Меняются невыполненные тренировки этого дня: название, видео и описание. Прошлые остаются как были, история весов не теряется.</p>
      </div>
    </div>);
}

function WeightsPanel({ db, set, client, readOnly }) {
  const [slotSel, setSlotSel] = useState(1), [vals, setVals] = useState({}), [wide, setWide] = useState(false), [showOld, setShowOld] = useState(false), [sheet, setSheet] = useState(null);
  useEffect(() => { if (!wide) return; const f = (e) => { if (e.key === "Escape") setWide(false); }; window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); }, [wide]);
  const L = db.logs[client.id] || {}, W = db.weights?.[client.id] || {};
  const mine = db.plans.filter((p) => p.clientId === client.id).sort((a, b) => a.date.localeCompare(b.date));
  if (!mine.some((p) => p.exercises.length)) return null;
  // «День N» = N-я по порядку тренировка недели (пн–вс), как «Тренировка N» у клиента
  const monOf = (d) => { const x = new Date(d + "T00:00:00"); return shift(d, -((x.getDay() + 6) % 7)); };
  const slotOf = {}, byWeek = {};
  mine.forEach((p) => { const w = monOf(p.date); byWeek[w] = (byWeek[w] || 0) + 1; slotOf[p.id] = byWeek[w]; });
  const slots = [...new Set(Object.values(slotOf))].sort((a, b) => a - b);
  const slot = slots.includes(slotSel) ? slotSel : slots[0];
  const inSlot = mine.filter((p) => slotOf[p.id] === slot);
  const allEx = []; inSlot.forEach((p) => p.exercises.forEach((x) => { if (!allEx.some((y) => exKey(y) === exKey(x))) allEx.push(x); }));
  // по умолчанию — только упражнения последней тренировки этого дня, остальные (из прошлых программ) под кнопкой
  const lastEx = inSlot.at(-1)?.exercises || [];
  const curEx = lastEx.map((y) => allEx.find((x) => exKey(x) === exKey(y))).filter(Boolean);
  const exs = showOld || !curEx.length ? allEx : curEx, hiddenN = allEx.length - exs.length;
  const oldBtn = (hiddenN > 0 || (showOld && curEx.length && allEx.length > curEx.length)) && <button type="button" onClick={() => setShowOld(!showOld)} className="rounded-full border border-neutral-700 px-3 py-1.5 text-xs font-semibold text-neutral-300">{showOld ? "Скрыть упражнения из прошлых программ" : `Показать упражнения из прошлых программ (${hiddenN})`}</button>;

  const at = (p, x) => p.exercises.find((y) => exKey(y) === exKey(x));
  const planRp = (y) => y?.rp || (y?.sets && /^\d+$/.test(String(y.reps || "").trim()) ? Array(Math.min(+y.sets, 12)).fill(String(y.reps).trim()).join("-") : "");
  const planText = (p, x) => { const y = at(p, x); if (!y) return null; const w = awOn(W, y, p.date), rp = planRp(y); return [w != null ? nf(w) : "", rp].filter(Boolean).join("-"); };
  const doneOf = (p, x) => { const y = at(p, x), t = y && L.sets?.[y.id]; if (!t) return null; if (t.fact) { const f = parseFact(t.fact); if (f.maxW != null) return { w: f.maxW, reps: f.reps, text: f.text }; } const w = mnum(t.weight); return w == null && !t.reps ? null : { w, reps: t.reps || "", text: [w != null ? nf(w) : "", t.reps || ""].filter(Boolean).join("-") }; };
  // эффективный вес: сделанный клиентом, а если ещё не делал и дата не в будущем — назначенный
  const effW = (p, x) => { const d = doneOf(p, x); if (d?.w != null) return d.w; const y = at(p, x); return y && p.date <= today() ? awOn(W, y, p.date) ?? null : null; };
  const rpeOf = (p) => { const r = p.exercises.map((y) => +(L.sets?.[y.id]?.rpe || 0)).filter(Boolean); return r.length ? r.reduce((a, b) => a + b, 0) / r.length : null; };
  const saveCell = (p, x) => {
    const k = x.id + p.id + slot, v = vals[k]; setVals((o) => { const q = { ...o }; delete q[k]; return q; });
    if (v == null) return; const tk = String(v).replace(/,/g, ".").split(/[^0-9.]+/).filter(Boolean); if (!tk.length) return;
    const w = parseFloat(tk[0]), reps = tk.slice(1).map((n) => Math.round(+n)).filter((n) => n > 0 && n < 100).slice(0, 12);
    if (!(w > 0)) return;
    const later = []; let stop = false; inSlot.filter((q) => q.date > p.date && !L.done?.[q.id]).forEach((q) => { const y = at(q, x); if (!stop && y) { if (y.rset) stop = true; else later.push(y.id); } });
    set((d) => {
      assignAt(d, client.id, x, w, p.date);
      if (!reps.length) return;
      const rp = reps.join("-"), same = reps.every((n) => n === reps[0]);
      const own = at(p, x).id, ids = new Set([own, ...later]);
      d.plans.forEach((q) => { if (q.clientId !== client.id) return; q.exercises.forEach((y) => { if (!ids.has(y.id)) return; y.rp = rp; y.sets = String(reps.length); y.reps = same ? String(reps[0]) : ""; if (y.id === own) y.rset = true; }); });
    });
  };
  // правка факта и сложности тренером (в широком окне)
  const saveFact = (p, x) => {
    const y = at(p, x); if (!y) return; const k = "f" + y.id, v = vals[k]; setVals((o) => { const q = { ...o }; delete q[k]; return q; });
    if (v == null) return; const f = parseFact(v);
    set((d) => { d.logs[client.id] ||= { days: {}, done: {}, sets: {} }; const l = d.logs[client.id]; l.sets ||= {}; const o = l.sets[y.id] || { weight: "", rpe: 0, ok: false }; l.sets[y.id] = { ...o, fact: f.text, weight: f.maxW != null ? String(f.maxW) : "", reps: f.reps }; });
  };
  const saveRpe = (p, x, n) => { const y = at(p, x); if (!y) return; set((d) => { d.logs[client.id] ||= { days: {}, done: {}, sets: {} }; const l = d.logs[client.id]; l.sets ||= {}; const o = l.sets[y.id] || { weight: "", rpe: 0, ok: false }; l.sets[y.id] = { ...o, rpe: n }; }); };
  // замена / перестановка / добавление упражнения в ещё не выполненных тренировках этого дня (история весов хранится за упражнением и не теряется)
  const targetIds = () => new Set(inSlot.filter((p) => !L.done?.[p.id] && p.date >= today()).map((p) => p.id));
  const edPlans = (fn) => { const ids = targetIds(); set((d) => { d.plans.forEach((p) => { if (p.clientId === client.id && ids.has(p.id)) fn(p, d); }); }); };
  const swapEx = (x, it) => edPlans((p) => { const k = p.exercises.findIndex((e) => exKey(e) === exKey(x)); if (k >= 0) { const o = p.exercises[k]; p.exercises[k] = { ...o, libId: it.libId || undefined, name: it.name, url: it.url || "", comment: it.comment || "" }; } });
  const moveEx = (x, dir) => edPlans((p) => { const k = p.exercises.findIndex((e) => exKey(e) === exKey(x)), j = k + dir; if (k >= 0 && j >= 0 && j < p.exercises.length) [p.exercises[k], p.exercises[j]] = [p.exercises[j], p.exercises[k]]; });
  const delEx = (x) => edPlans((p) => { p.exercises = p.exercises.filter((e) => exKey(e) !== exKey(x)); });
  const addEx = (it) => edPlans((p) => { if (!p.exercises.some((e) => exKey(e) === (it.libId || it.name.trim().toLowerCase()))) p.exercises.push({ id: uid(), libId: it.libId || undefined, name: it.name, url: it.url || "", comment: it.comment || "", sets: "3", reps: "10" }); });
  const newLib = (name, group) => { const id = uid(); set((d) => { d.library ||= []; d.library.push({ id, name, url: "", comment: "", group }); }); return { libId: id, name, url: "", comment: "" }; };
  const prevOf = (x) => { const tg = inSlot.find((p) => !L.done?.[p.id] && p.date >= today() && at(p, x)); if (!tg) return null; const k = tg.exercises.findIndex((e) => exKey(e) === exKey(x)), pp = inSlot[inSlot.indexOf(tg) - 1], pe = pp?.exercises[k]; return pe && exKey(pe) !== exKey(x) ? { libId: pe.libId, name: pe.name, url: pe.url || "", comment: pe.comment || "" } : null; };
  const hasFuture = targetIds().size > 0;
  // итоги и «было → стало»
  const rows = exs.map((x) => { const pts = inSlot.map((p) => ({ p, w: effW(p, x), d: doneOf(p, x) })).filter((t) => t.w != null); const a = pts[0], b = pts.at(-1); const best = pts.reduce((m, t) => (!m || t.w > m.w ? t : m), null); return { x, a, b, best, delta: pts.length > 1 ? b.w - a.w : null }; });
  const withDelta = rows.filter((r) => r.delta != null), grew = withDelta.filter((r) => r.delta > 0);
  const avg = withDelta.length ? withDelta.reduce((t, r) => t + r.delta, 0) / withDelta.length : null;
  const txt = (t) => `${nf(t.w)} кг${t.d?.reps ? " · " + t.d.reps : ""}`;
  // график: по группам мышц, рост рабочих весов в % к первой дате этого дня
  const gOf = (x) => (db.library || []).find((l) => l.id === x.libId)?.group || "other";
  const labels = inSlot.filter((p) => p.date <= today()).map((p) => `${p.date.slice(8)}.${p.date.slice(5, 7)}`);
  const past = inSlot.filter((p) => p.date <= today());
  const gs = [...new Set(exs.map(gOf))];
  const series = gs.map((g) => {
    const mem = exs.filter((x) => gOf(x) === g), base = mem.map((x) => { const f = past.map((p) => effW(p, x)).find((w) => w != null); return f ?? null; });
    return { name: g, color: GCOL[g] || "#737373", pts: past.map((p) => { const v = mem.map((x, i) => (base[i] && effW(p, x) != null ? (effW(p, x) / base[i] - 1) * 100 : null)).filter((n) => n != null); return { y: v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null }; }) };
  }).filter((s) => s.pts.some((q) => q.y != null));
  const gName = (g) => (LGROUPS.find(([k]) => k === g) || [, "Другое"])[1];
  const stCls = (p) => (L.done?.[p.id] ? "text-green-400" : isMissed(p, L) ? "text-red-400" : "text-neutral-500");
  const stTxt = (p) => (L.done?.[p.id] ? "выполнена" : isMissed(p, L) ? "пропущена" : p.date > today() ? "впереди" : "ждёт");
  const summary = withDelta.length > 0 && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-neutral-800 p-3"><p className="text-[11px] text-neutral-500">Упражнений с приростом</p><p className="text-2xl font-extrabold text-green-400">{grew.length} из {withDelta.length}</p></div>
            <div className="rounded-2xl bg-neutral-800 p-3"><p className="text-[11px] text-neutral-500">Средний прирост веса</p><p className={`text-2xl font-extrabold ${avg > 0 ? "text-green-400" : "text-white"}`}>{avg > 0 ? "+" : ""}{nf(Math.round(avg * 10) / 10)} кг</p></div>
          </div>
          <div className="rounded-2xl bg-neutral-800 p-3">
            <p className="pb-1 text-sm font-semibold">Прирост: было → стало</p>
            {withDelta.map((r) => (
              <div key={exKey(r.x)} className="flex items-center justify-between gap-3 border-t border-white/5 py-2">
                <div className="min-w-0"><p className="text-[13px] font-semibold">{r.x.name}</p><p className="text-[11px] text-neutral-500">{txt(r.a)} → {txt(r.b)} · лучший {nf(r.best.w)} кг{r.best.d?.reps ? ` × ${r.best.d.reps.split("-")[0]}` : ""}</p></div>
                <span className={`shrink-0 text-sm font-bold ${r.delta > 0 ? "text-green-400" : r.delta < 0 ? "text-red-400" : "text-neutral-400"}`}>{r.delta > 0 ? "+" : ""}{nf(Math.round(r.delta * 10) / 10)} кг</span>
              </div>))}
          </div>
        </div>);
  const chartG = series.length > 0 && past.length > 1 && (
        <div className="rounded-2xl bg-neutral-800 p-3">
          <p className="text-sm font-semibold">График прогрессии · День {slot}</p>
          <p className="pb-2 text-[11px] text-neutral-500">Рост рабочих весов по группам мышц, % к первой тренировке дня.</p>
          <LineChart series={series} labels={labels} unit="%" />
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">{series.map((s) => <span key={s.name} className="flex items-center gap-1.5 text-[11px] text-neutral-300"><span className="h-2 w-2 rounded-full" style={{ background: s.color }} />{gName(s.name)}</span>)}</div>
        </div>);
  const PAL = ["#ef4444", "#f59e0b", "#4ade80", "#38bdf8", "#a78bfa", "#f472b6", "#e5e5e5", "#fb923c"];
  const exSeries = exs.map((x, i) => ({ name: x.name, color: PAL[i % PAL.length], pts: past.map((p) => ({ y: effW(p, x) ?? null })) })).filter((q) => q.pts.some((z) => z.y != null));
  const tabs = <div className="flex gap-2">{slots.map((n) => <button key={n} type="button" onClick={() => setSlotSel(n)} className={`rounded-full px-5 py-2 text-sm font-semibold ${n === slot ? "bg-red-600 text-white" : "bg-neutral-800 text-neutral-400"}`}>День {n}</button>)}</div>;
  const wideView = wide && (
    <div className="fixed inset-0 z-50 overflow-auto bg-neutral-950">
      <div className="mx-auto max-w-[1700px] space-y-4 p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div><p className="text-xl font-extrabold">{client.name} · Рабочие веса и прогресс</p><p className="text-xs text-neutral-500">{readOnly ? "Только просмотр. Веса и повторы вписывает тренер." : "План, факт и сложность правятся прямо в клетках. Сохраняется автоматически. Esc или «Закрыть» — вернуться."}</p></div>
          <button type="button" onClick={() => setWide(false)} className="shrink-0 rounded-xl border border-neutral-700 px-4 py-2 text-sm font-semibold text-neutral-200">✕ Закрыть</button>
        </div>
        {tabs}
        {oldBtn}
        {sheet && !readOnly && <ReplaceSheet lib={db.library || []} mode={sheet.mode} x={sheet.x} prev={sheet.x ? prevOf(sheet.x) : null} hasFuture={hasFuture} onClose={() => setSheet(null)}
          onPick={(it) => { sheet.mode === "swap" ? swapEx(sheet.x, it) : addEx(it); setSheet(null); }} onMove={(dir) => moveEx(sheet.x, dir)} onDelete={() => { delEx(sheet.x); setSheet(null); }} onNew={(name, group) => { const it = newLib(name, group); sheet.mode === "swap" ? swapEx(sheet.x, it) : addEx(it); setSheet(null); }} />}
        <Card className="space-y-3">
          <div className="overflow-x-auto pb-1">
            <table className="border-separate border-spacing-0 text-sm">
              <thead><tr>
                <th className="sticky left-0 z-10 min-w-[12rem] bg-neutral-900 pb-2 pr-3 text-left font-medium text-neutral-500">Упражнение</th>
                {inSlot.map((p) => <th key={p.id} className="min-w-[9.5rem] px-1.5 pb-2 text-center font-semibold"><span className="block text-neutral-200">{dateRu(p.date)}</span><span className={`block text-[11px] font-normal ${stCls(p)}`}>{stTxt(p)}</span></th>)}
              </tr></thead>
              <tbody>
                {exs.map((x) => (
                  <tr key={exKey(x)}>
                    <td className="sticky left-0 z-10 border-t border-white/5 bg-neutral-900 py-2 pr-3 align-top text-[15px] font-bold leading-tight text-white">{readOnly ? <>{x.name}<span className="mt-0.5 block text-[11px] font-normal text-neutral-500">{gName(gOf(x))}</span></> : <button type="button" onClick={() => setSheet({ mode: "swap", x })} aria-label={`Заменить упражнение ${x.name}`} className="block w-full text-left"><span className="flex items-start justify-between gap-2"><span>{x.name}</span><span className="shrink-0 rounded-lg bg-neutral-800 px-1.5 py-0.5 text-sm text-red-400">⇄</span></span><span className="mt-0.5 block text-[11px] font-normal text-neutral-500">{gName(gOf(x))}</span></button>}</td>
                    {inSlot.map((p, ci) => {
                      const y = at(p, x);
                      if (!y) return <td key={p.id} className="border-t border-white/5 px-1.5 text-center text-neutral-700">—</td>;
                      const k = x.id + p.id + slot, fk = "f" + y.id, rp0 = +(L.sets?.[y.id]?.rpe || 0), pt = planText(p, x), dn = doneOf(p, x), prev = ci > 0 ? effW(inSlot[ci - 1], x) : null, now = effW(p, x), up = prev != null && now != null && now > prev, canFact = p.date <= today();
                      const col = rp0 >= 9 ? "text-red-400" : rp0 >= 8 ? "text-amber-400" : rp0 ? "text-green-400" : "text-neutral-500";
                      return (
                        <td key={p.id} className="border-t border-white/5 px-1.5 py-2 align-top">
                          <div className={`rounded-xl border p-1.5 ${up ? "border-green-900 bg-green-950/40" : "border-white/5 bg-neutral-950"}`}>
                            {readOnly ? <p className={`border-b border-white/5 pb-1 text-center text-[15px] font-extrabold ${up ? "text-green-400" : "text-white"}`}>{pt || "—"}</p>
                              : <input aria-label={`План ${x.name} на ${dateRu(p.date)}`} placeholder="вес-повт" value={vals[k] ?? pt ?? ""} onChange={(e) => setVals({ ...vals, [k]: e.target.value })} onBlur={() => saveCell(p, x)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} className={`w-full rounded-lg bg-transparent px-1 py-1 text-center text-[15px] font-extrabold outline-none focus:ring-1 focus:ring-red-500 ${up ? "text-green-400" : "text-white"}`} />}
                            {canFact && (
                              <div className="mt-1 flex items-center gap-1 text-[12px]"><span className="text-neutral-500">факт</span>
                                {readOnly ? <span className="ml-auto text-neutral-200">{dn ? dn.text : "—"}</span>
                                  : <input aria-label={`Факт ${x.name} на ${dateRu(p.date)}`} placeholder="—" value={vals[fk] ?? dn?.text ?? ""} onChange={(e) => setVals({ ...vals, [fk]: e.target.value })} onBlur={() => saveFact(p, x)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} className="min-w-0 flex-1 rounded-md bg-neutral-900 px-1.5 py-1 text-right text-[12px] text-neutral-100 outline-none focus:ring-1 focus:ring-red-500" />}
                              </div>)}
                            {canFact && (
                              <div className="mt-1 flex items-center gap-1 text-[12px]"><span className="text-neutral-500">сложн.</span>
                                {readOnly ? <span className={`ml-auto font-bold ${col}`}>{rp0 ? `${rp0}/10` : "—"}</span>
                                  : <select aria-label={`Сложность ${x.name} на ${dateRu(p.date)}`} value={rp0} onChange={(e) => saveRpe(p, x, +e.target.value)} className={`ml-auto rounded-md bg-neutral-900 px-1 py-1 text-[12px] font-bold outline-none focus:ring-1 focus:ring-red-500 ${col}`}><option value={0}>—</option>{[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>{n}/10</option>)}</select>}
                              </div>)}
                          </div>
                        </td>);
                    })}
                  </tr>))}
                <tr>
                  <td className="sticky left-0 z-10 border-t border-white/10 bg-neutral-900 py-2 pr-3 text-[13px] font-semibold text-neutral-400">Средняя сложность</td>
                  {inSlot.map((p) => { const r = rpeOf(p); return <td key={p.id} className={`border-t border-white/10 py-2 text-center text-sm font-bold ${r == null ? "text-neutral-700" : r >= 8 ? "text-red-400" : "text-white"}`}>{r == null ? "—" : `${nf(r)} / 10`}</td>; })}
                </tr>
              </tbody>
            </table>
          </div>
          {!readOnly && <button type="button" onClick={() => setSheet({ mode: "add" })} className="rounded-xl border border-dashed border-neutral-600 px-4 py-2 text-sm font-semibold text-neutral-200">+ Упражнение</button>}
          <p className="text-[11px] text-neutral-500">Сверху план (зелёный — вес вырос к прошлой дате), ниже факт ученика и сложность. Факт вписывается так: вес, затем повторения через слэш (42,5-8/8/7); другой вес через «;» (60-10/10;65-10).</p>
        </Card>
        {summary}
        {past.length > 1 && (
          <div className="grid gap-4 lg:grid-cols-2">
            {series.length > 0 && (
              <Card>
                <p className="text-sm font-semibold">График прогрессии по группам мышц · День {slot}</p>
                <p className="pb-2 text-[11px] text-neutral-500">Рост рабочих весов, % к первой тренировке дня.</p>
                <LineChart series={series} labels={labels} unit="%" width={640} height={260} />
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">{series.map((q) => <span key={q.name} className="flex items-center gap-1.5 text-[11px] text-neutral-300"><span className="h-2 w-2 rounded-full" style={{ background: q.color }} />{gName(q.name)}</span>)}</div>
              </Card>)}
            {exSeries.length > 0 && (
              <Card>
                <p className="text-sm font-semibold">Рабочие веса по упражнениям · День {slot}</p>
                <p className="pb-2 text-[11px] text-neutral-500">Вес в кг по датам тренировок.</p>
                <LineChart series={exSeries} labels={labels} unit="" width={640} height={260} />
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">{exSeries.map((q) => <span key={q.name} className="flex items-center gap-1.5 text-[11px] text-neutral-300"><span className="h-2 w-2 rounded-full" style={{ background: q.color }} />{q.name}</span>)}</div>
              </Card>)}
          </div>)}
      </div>
    </div>);
  if (readOnly) return (
    <>{wideView}
      <Card className="flex items-center justify-between gap-3"><div><p className="font-semibold">Рабочие веса и прогресс</p><p className="text-xs text-neutral-500">План, факт и сложность по дням</p></div><button type="button" onClick={() => setWide(true)} className="shrink-0 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold">⤢ На весь экран</button></Card>
    </>);
  return (
    <>{wideView}
    <Card className="space-y-4">
      <div className="flex items-start justify-between gap-3"><div><p className="font-semibold">Рабочие веса и прогресс</p><p className="text-xs text-neutral-500">Впиши в клетку план: вес и повторения по подходам через дефис, например <b className="text-neutral-300">40-8-8-8</b>. Он действует на эту дату и на следующие, пока не поменяешь. Прошлые даты не меняются. Зелёный — вес вырос к прошлой дате.</p></div><button type="button" onClick={() => setWide(true)} className="shrink-0 rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold">⤢ Открыть широко</button></div>
      <div className="flex gap-2">
        {slots.map((n) => <button key={n} type="button" onClick={() => setSlotSel(n)} className={`flex-1 rounded-full px-3 py-2 text-sm font-semibold ${n === slot ? "bg-red-600 text-white" : "bg-neutral-800 text-neutral-400"}`}>День {n}</button>)}
      </div>
      {oldBtn}
      <div className="-mx-4 overflow-x-auto px-4 pb-1">
        <table className="border-separate border-spacing-0 text-xs">
          <thead><tr>
            <th className="sticky left-0 z-10 min-w-[8.5rem] bg-neutral-900 pb-2 pr-2 text-left font-medium text-neutral-500">Упражнение</th>
            {inSlot.map((p) => <th key={p.id} className="min-w-[6.5rem] px-1 pb-2 text-center font-semibold"><span className="block text-neutral-200">{dateRu(p.date)}</span><span className={`block text-[10px] font-normal ${stCls(p)}`}>{stTxt(p)}</span></th>)}
          </tr></thead>
          <tbody>
            {exs.map((x) => (
              <tr key={exKey(x)}>
                <td className="sticky left-0 z-10 border-t border-white/5 bg-neutral-900 py-2 pr-2 align-middle text-[13px] font-semibold leading-tight text-white">{x.name}</td>
                {inSlot.map((p, ci) => {
                  const y = at(p, x), k = x.id + p.id + slot, rp0 = +(y && L.sets?.[y.id]?.rpe) || 0, pt = planText(p, x), dn = doneOf(p, x), prev = ci > 0 ? effW(inSlot[ci - 1], x) : null, now = effW(p, x), up = prev != null && now != null && now > prev;
                  if (!y) return <td key={p.id} className="border-t border-white/5 px-1 text-center text-neutral-700">—</td>;
                  return (
                    <td key={p.id} className="border-t border-white/5 px-1 py-1.5 align-top">
                      <input aria-label={`План ${x.name} на ${dateRu(p.date)}`} placeholder="вес-повт" value={vals[k] ?? pt ?? ""} onChange={(e) => setVals({ ...vals, [k]: e.target.value })} onBlur={() => saveCell(p, x)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} className={`w-full rounded-lg bg-neutral-800 px-1 py-1.5 text-center text-[13px] font-semibold outline-none focus:ring-1 focus:ring-red-500 ${up ? "text-green-400" : "text-white"}`} />
                      <p className={`mt-0.5 min-h-[14px] whitespace-nowrap text-center text-[10px] ${dn ? (dn.w != null && awOn(W, y, p.date) != null && dn.w > awOn(W, y, p.date) ? "text-green-400" : dn.w != null && awOn(W, y, p.date) != null && dn.w < awOn(W, y, p.date) ? "text-red-400" : "text-neutral-300") : "text-transparent"}`}>{dn ? `факт ${dn.text}` : "."}</p>
                      {(dn || rp0) && <p className={`mt-0.5 text-center text-[10px] font-bold ${rp0 >= 8 ? "text-red-400" : rp0 >= 6 ? "text-white" : rp0 ? "text-neutral-400" : "text-neutral-600"}`}>{rp0 ? `сложность ${rp0}/10` : "сложность —"}</p>}
                    </td>);
                })}
              </tr>))}
            <tr>
              <td className="sticky left-0 z-10 border-t border-white/10 bg-neutral-900 py-2 pr-2 text-[13px] font-semibold text-neutral-400">Сложность</td>
              {inSlot.map((p) => { const r = rpeOf(p); return <td key={p.id} className={`border-t border-white/10 py-2 text-center text-sm font-bold ${r == null ? "text-neutral-700" : r >= 8 ? "text-red-400" : "text-white"}`}>{r == null ? "—" : `${nf(r)} / 10`}</td>; })}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-neutral-500">«Факт» — вес и повторения клиента, ниже — сложность по этому упражнению (красная — 8 и выше, серая — 5 и ниже). Если после записи клетка не изменилась, проверь формат: вес, затем повторения (40-8-8-8).</p>
      {summary}
      {chartG}
    </Card>
    </>
  );
}

function MemoPager({ m }) {
  const pages = memoPages(m), [i, setI] = useState(0), t0 = useRef(null);
  const go = (n) => { setI(Math.max(0, Math.min(pages.length - 1, n))); window.scrollTo({ top: 0 }); };
  useEffect(() => { const f = (e) => { if (e.key === "ArrowRight") setI((x) => Math.min(pages.length - 1, x + 1)); if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1)); }; window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); }, [pages.length]);
  useEffect(() => { pages.slice(i + 1, i + 3).forEach((u) => { const im = new Image(); im.src = u; }); }, [i]);
  return (
    <div className="mx-auto max-w-[26rem] space-y-3">
      <p className="text-xs font-semibold uppercase tracking-widest text-red-500">{m.cat || "Методичка"} · {pages.length} стр.</p>
      <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-black" onTouchStart={(e) => { t0.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (t0.current == null) return; const dx = e.changedTouches[0].clientX - t0.current; t0.current = null; if (Math.abs(dx) > 50) go(i + (dx < 0 ? 1 : -1)); }}>
        <img key={i} src={pages[i]} alt={`${m.title}, страница ${i + 1}`} className="block w-full select-none" draggable={false} />
        {(MEMO_LINKS[m.id]?.[i] || []).map(([x, y, w, h, u], k) => <a key={k} href={u} target="_blank" rel="noreferrer noopener sponsored" aria-label="Открыть товар в Coupang" className="absolute z-10 rounded-md" style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }} />)}
        <button type="button" aria-label="Назад" onClick={() => go(i - 1)} className="absolute inset-y-0 left-0 w-1/4" />
        <button type="button" aria-label="Дальше" onClick={() => go(i + 1)} className="absolute inset-y-0 right-0 w-1/4" />
      </div>
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={() => go(i - 1)} disabled={i === 0} className="flex h-11 w-11 items-center justify-center rounded-full bg-neutral-800 disabled:opacity-30" aria-label="Предыдущая страница"><ChevronLeft size={20} /></button>
        <div className="flex flex-1 flex-wrap justify-center gap-1.5">{pages.map((_, k) => <button key={k} type="button" aria-label={`Страница ${k + 1}`} onClick={() => go(k)} className={`h-2 rounded-full ${k === i ? "w-5 bg-red-600" : "w-2 bg-neutral-700"}`} />)}</div>
        <button type="button" onClick={() => go(i + 1)} disabled={i === pages.length - 1} className="flex h-11 w-11 items-center justify-center rounded-full bg-red-600 disabled:opacity-30" aria-label="Следующая страница"><ChevronRight size={20} /></button>
      </div>
      <p className="text-center text-xs text-neutral-500">{i + 1} / {pages.length} · листай свайпом или нажми на край страницы</p>
    </div>
  );
}

function Memos({ memos, open, setOpen, onBack, backLabel }) {
  const [q, setQ] = useState(""), [cat, setCat] = useState("Все");
  const m = memos.find((x) => x.id === open);
  useEffect(() => { window.scrollTo(0, 0); }, [open]);
  if (m) return (
    <div className="pb-28">
      <button onClick={onBack} className="mb-5 flex items-center text-sm text-neutral-400"><ChevronLeft size={18} />{backLabel}</button>
      {m.n ? <><h1 className="mx-auto mb-3 max-w-[26rem] text-2xl font-extrabold tracking-tight">{m.title}</h1><MemoPager m={m} /></> : <Article m={m} progress />}
      {m.link && <div className="mx-auto max-w-[38rem]"><a href={m.link} target="_blank" rel="noreferrer noopener" className="inline-block rounded-full bg-red-600 px-5 py-3 text-sm font-semibold">Открыть ресурс</a></div>}
    </div>);
  const cats = ["Все", ...new Set(memos.map((x) => x.cat).filter(Boolean))];
  const shown = memos.filter((x) => (cat === "Все" || x.cat === cat) && (!q.trim() || x.title.toLowerCase().includes(q.trim().toLowerCase())));
  return (
    <div className="space-y-4 pb-24">
      <div className="relative overflow-hidden rounded-3xl border border-red-600/30 bg-neutral-900 bg-[radial-gradient(ellipse_at_85%_0%,rgba(220,38,38,0.45),transparent_60%)] p-6">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-600"><BookOpen size={24} /></span>
        <h2 className="mt-4 text-3xl font-extrabold tracking-tight">Методички</h2>
        <p className="mt-2 leading-relaxed text-neutral-200">Это мои методички, которые помогут тебе добиться своих целей в тренировках <b className="text-white">раз и навсегда</b>.</p>
        <p className="mt-3 text-sm text-neutral-400">Читай по одной, возвращайся, когда нужно, — всё просто и без мифов.</p>
      </div>
      {memos.length > 3 && <Input placeholder="Поиск по методичкам" value={q} onChange={(e) => setQ(e.target.value)} />}
      {cats.length > 2 && <div className="flex flex-wrap gap-2">{cats.map((c) => <button key={c} type="button" onClick={() => setCat(c)} className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${cat === c ? "bg-red-600 text-white" : "bg-neutral-800 text-neutral-400"}`}>{c}</button>)}</div>}
      {memos.length > 3 && <p className="text-xs text-neutral-500">Методичек: {shown.length} из {memos.length}</p>}
      {!memos.length && <p className="text-neutral-500">Тренер скоро добавит сюда материалы.</p>}
      {shown.map((x) => {
        if (x.kind && x.url) return (
          <a key={x.id} href={x.url} target="_blank" rel="noreferrer noopener" className="block">
            <Card className="flex items-center gap-4 hover:border-red-600/50">
              <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-xs font-extrabold ${x.kind === "link" ? "bg-sky-950 text-sky-300" : "bg-red-950 text-red-300"}`}>{x.kind === "pdf" ? "PDF" : x.kind === "img" ? "IMG" : "URL"}</span>
              <div className="min-w-0 flex-1"><p className="text-lg font-bold leading-snug">{x.title}</p><p className="mt-1 text-xs text-red-500">{x.cat}{x.kind === "link" ? " · ссылка" : " · откроется в новой вкладке"}</p></div>
              <span className="shrink-0 text-neutral-500">↗</span>
            </Card>
          </a>);
        if (x.n) return (
          <Card key={x.id} onClick={() => setOpen(x.id)} className="flex cursor-pointer items-center gap-4 hover:border-red-600/50">
            <img src={memoPages(x)[0]} alt="" loading="lazy" className="h-24 w-[54px] shrink-0 rounded-xl border border-white/10 bg-black object-cover object-top" />
            <div className="min-w-0 flex-1"><p className="text-lg font-bold leading-snug">{x.title}</p><p className="mt-1 text-xs text-red-500">{x.cat} · {x.n} стр.</p></div>
            <ChevronRight className="shrink-0 text-neutral-600" />
          </Card>);
        const bl = memoBlocks(x), first = bl.find((b) => b.type === "p" && b.text.trim());
        return (
          <Card key={x.id} onClick={() => setOpen(x.id)} className="cursor-pointer space-y-2 hover:border-red-600/50">
            <div className="flex items-start justify-between gap-3"><p className="text-lg font-bold leading-snug">{x.title}</p><ChevronRight className="mt-1 shrink-0 text-neutral-600" /></div>
            {first && <p className="line-clamp-2 text-sm text-neutral-400">{plain(first.text)}</p>}
            <p className="text-xs text-red-500">{readMin(bl)} мин чтения</p>
          </Card>);
      })}
    </div>
  );
}

function Blocked() {
  return (
    <div className="mx-auto max-w-sm space-y-4 pt-10">
      <h1 className="text-4xl font-extrabold leading-tight">Доступ приостановлен</h1>
      <p className="text-neutral-400">Напиши тренеру, чтобы продлить доступ, — и всё откроется снова.</p>
    </div>
  );
}

/* ---------- Root ---------- */
// Пароль тренера хранится как SHA-256 хэш. Свой хэш получите в консоли браузера:
// crypto.subtle.digest("SHA-256", new TextEncoder().encode("ВАШ_ПАРОЛЬ")).then(b => console.log([...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("")))
const ADMIN_HASH = "e2186dbdb1bb4193608605e84f33208765b5693b55edd4f730a719a100eeea6f"; // сейчас пароль: change-me
const sha256 = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");

// ВРЕМЕННО: переключатель Клиент / Тренер для разработки, вход в админку без пароля.
// Перед публикацией поставьте false — тогда админка откроется только по /#admin и паролю.
const DEV_SWITCHER = false;

function AdminLogin({ onOk }) {
  const [p, setP] = useState(""), [err, setErr] = useState(false);
  const go = async () => { (await sha256(p)) === ADMIN_HASH ? onOk() : setErr(true); };
  return (
    <div className="mx-auto max-w-sm space-y-4 pt-10">
      <h1 className="text-4xl font-extrabold leading-tight">Вход для тренера</h1>
      <Input type="password" placeholder="Пароль" value={p} onChange={(e) => { setP(e.target.value); setErr(false); }} onKeyDown={(e) => e.key === "Enter" && go()} />
      {err && <p className="text-sm text-red-500">Неверный пароль.</p>}
      <Btn onClick={go} className="w-full">Войти</Btn>
    </div>
  );
}

function useSeeding(db, set, ready) {
  useEffect(() => {
    if (!ready || db.tplSeeded) return;
    set((d) => {
      d.library ||= []; d.templates ||= [];
      const byName = new Map(d.library.map((x) => [x.name.trim().toLowerCase(), x.id]));
      const idOf = (name) => { const k = name.trim().toLowerCase(); if (!byName.has(k)) { const id = "t_" + uid(); d.library.push({ id, name, url: "", comment: "" }); byName.set(k, id); } return byName.get(k); };
      TPL_SEED.forEach((t) => {
        if (d.templates.some((x) => x.id === t.id)) return;
        const wk = {};
        Object.entries(t.wk).forEach(([dw, w]) => { wk[dw] = { title: w.title, exercises: w.ex.map(([name, comment]) => ({ name, comment, libId: idOf(name) })) }; });
        d.templates.push({ id: t.id, name: t.name, wk });
      });
      d.tplSeeded = true;
    });
  }, [ready]);
  useEffect(() => {
    if (!ready || !ARTICLES.some((a) => !(db.memosSeeded || []).includes(a.id))) return;
    set((d) => { d.memos = (d.memos || []).filter((m) => !(m.id === "m1" && (m.body || "").startsWith("Здесь будет")) && !OLD_MEMO_IDS.includes(m.id)); ARTICLES.forEach((a) => { if (!(d.memosSeeded ||= []).includes(a.id)) { d.memosSeeded.push(a.id); if (!d.memos.some((m) => m.id === a.id)) d.memos.push(a); } }); });
  }, [ready]);
}

/* ---------- Облако (Supabase) ---------- */
function useStore(adapter) {
  const [db, setDb] = useState(null), [err, setErr] = useState(null), [offline, setOffline] = useState(false);
  const R = useRef({ db: null, pending: null, busy: false, pulling: false, seq: 0, t: null });
  const flushRef = useRef();
  flushRef.current = async () => {
    const r = R.current; clearTimeout(r.t);
    if (r.busy || !r.pending) return;
    r.busy = true; const p = r.pending; r.pending = null; let ok = true;
    try { await adapter.push(p); setOffline(false); }
    catch (e) {
      ok = false; r.pending = r.pending ? adapter.merge(p, r.pending) : p;
      if (e.code === "auth" || e.code === "forbidden") setErr(e); else { setOffline(true); r.t = setTimeout(() => flushRef.current(), 5000); }
    }
    r.busy = false;
    if (ok && r.pending) r.t = setTimeout(() => flushRef.current(), 400);
  };
  const pull = useCallback(async (first) => {
    const r = R.current;
    if (r.pulling || (!first && (r.busy || r.pending))) return;
    r.pulling = true; const seq = r.seq;
    try {
      const next = await adapter.fetch(first ? null : r.db);
      if (next && r.seq === seq && !r.busy && !r.pending) { r.db = next; setDb(next); }
      setErr(null); setOffline(false);
    } catch (e) {
      if (first || e.code === "auth" || e.code === "forbidden" || e.code === "not_found") setErr(e); else setOffline(true);
    }
    r.pulling = false;
  }, [adapter]);
  useEffect(() => {
    pull(true);
    const iv = setInterval(() => pull(false), 15000);
    const vis = () => { if (document.visibilityState === "visible") pull(false); else flushRef.current(); };
    document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(iv); document.removeEventListener("visibilitychange", vis); };
  }, [pull]);
  const set = useCallback((fn) => {
    const r = R.current; if (!r.db) return;
    const prev = r.db, next = structuredClone(prev); fn(next);
    r.db = next; r.seq++; setDb(next);
    const p = adapter.pend(prev, next, r.pending);
    if (p !== r.pending) { r.pending = p; clearTimeout(r.t); r.t = setTimeout(() => flushRef.current(), 500); }
  }, [adapter]);
  const retry = () => { setErr(null); R.current.pulling = false; pull(true); };
  return { db, set, err, offline, retry };
}

const normLogs = (l) => ({ days: {}, done: {}, sets: {}, ...(l || {}) });

function trainerAdapter() {
  let ver = null, main = null, logsStr = "";
  const build = (logs) => ({ ...main, logs: Object.fromEntries(Object.entries(logs).map(([k, v]) => [k, normLogs(v)])), session: {} });
  return {
    async fetch(cur) {
      let res = await trainerPoll(ver);
      if (res.empty) { await trainerInit({ clients: [], plans: [], library: [], memos: [], templates: [], weights: {} }); ver = null; res = await trainerPoll(null); }
      const ls = JSON.stringify(res.logs);
      if (cur && res.ver === ver && ls === logsStr) return null;
      if (res.data) main = res.data;
      ver = res.ver; logsStr = ls;
      return build(res.logs);
    },
    pend(prev, next, p) {
      let main2 = null, logs = null;
      for (const k of Object.keys(next)) { if (k === "logs" || k === "session") continue; if (JSON.stringify(prev[k]) !== JSON.stringify(next[k])) (main2 ||= {})[k] = next[k]; }
      const cids = new Set([...Object.keys(prev.logs || {}), ...Object.keys(next.logs || {})]);
      for (const c of cids) { const d = diff(prev.logs?.[c] || {}, next.logs?.[c] || {}); if (d) (logs ||= {})[c] = d; }
      if (!main2 && !logs) return p;
      const out = { main: { ...(p?.main || {}), ...(main2 || {}) }, logs: { ...(p?.logs || {}) } };
      if (logs) for (const c of Object.keys(logs)) out.logs[c] = out.logs[c] ? mergePatch(out.logs[c], logs[c]) : logs[c];
      return out;
    },
    merge(a, b) {
      const out = { main: { ...a.main, ...b.main }, logs: { ...a.logs } };
      for (const c of Object.keys(b.logs)) out.logs[c] = out.logs[c] ? mergePatch(out.logs[c], b.logs[c]) : b.logs[c];
      return out;
    },
    async push(p) {
      if (Object.keys(p.main).length) { ver = await trainerSave(p.main); main = { ...main, ...p.main }; }
      for (const c of Object.keys(p.logs)) await trainerLogsPatch(c, p.logs[c]);
    },
  };
}

function clientAdapter(token) {
  let ver = null, main = null, cid = null, sig = "";
  return {
    async fetch(cur) {
      const res = await clientGet(token, main ? ver : null);
      if (!res || res.error) throw Object.assign(new Error("not_found"), { code: "not_found" });
      cid = res.client.id;
      const s2 = res.ver + "|" + JSON.stringify(res.logs) + "|" + (res.client.active === false);
      if (cur && s2 === sig) return null;
      sig = s2;
      if (res.plans !== undefined) { main = { plans: res.plans, library: res.library, memos: res.memos, weights: { [cid]: res.weights } }; ver = res.ver; }
      else if (res.blocked) { main = { plans: [], library: [], memos: [], weights: {} }; ver = res.ver; }
      return { clients: [res.client], ...main, templates: [], logs: { [cid]: normLogs(res.logs) }, session: {} };
    },
    pend(prev, next, p) { const d = diff(prev.logs?.[cid] || {}, next.logs?.[cid] || {}); return d ? (p ? mergePatch(p, d) : d) : p; },
    merge: (a, b) => mergePatch(a, b),
    push: (p) => clientPatch(token, p),
  };
}

function Loading({ err, retry, text = "Загружаю…" }) {
  if (err && err.code === "forbidden") return <div className="mx-auto max-w-sm space-y-3 pt-16 text-center"><p className="text-xl font-bold">Нет доступа</p><p className="text-neutral-400">Этот аккаунт не является аккаунтом тренера.</p></div>;
  if (err) return (
    <div className="mx-auto max-w-sm space-y-4 pt-16 text-center">
      <p className="text-xl font-bold">Нет связи с сервером</p>
      <p className="text-neutral-400">Проверь интернет и попробуй ещё раз.</p>
      <Btn onClick={retry} className="w-full">Повторить</Btn>
    </div>);
  return <p className="pt-24 text-center text-neutral-500">{text}</p>;
}

function OfflineBar({ offline }) {
  if (!offline) return null;
  return <div className="fixed inset-x-0 top-14 z-20 mx-auto w-fit max-w-[92vw] rounded-full bg-amber-500 px-4 py-1.5 text-center text-xs font-semibold text-black">Нет связи — изменения сохранятся, когда появится интернет</div>;
}

function CloudLogin({ onOk }) {
  const [email, setEmail] = useState(""), [pw, setPw] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => {
    if (!email.trim() || !pw || busy) return;
    setBusy(true); setErr("");
    try { await signIn(email, pw); onOk(); } catch (e) { setErr(e.code === "bad_credentials" ? "Неверная почта или пароль." : "Нет связи с сервером. Попробуй ещё раз."); }
    setBusy(false);
  };
  return (
    <div className="mx-auto max-w-sm space-y-4 pt-10">
      <h1 className="text-4xl font-extrabold leading-tight">Вход для тренера</h1>
      <Input type="email" autoComplete="username" placeholder="Электронная почта" value={email} onChange={(e) => { setEmail(e.target.value); setErr(""); }} />
      <Input type="password" autoComplete="current-password" placeholder="Пароль" value={pw} onChange={(e) => { setPw(e.target.value); setErr(""); }} onKeyDown={(e) => e.key === "Enter" && go()} />
      {err && <p className="text-sm text-red-500">{err}</p>}
      <Btn onClick={go} className="w-full">{busy ? "Входим…" : "Войти"}</Btn>
    </div>
  );
}

function CloudTrainer({ onLost }) {
  const adapter = useMemo(trainerAdapter, []);
  const { db, set, err, offline, retry } = useStore(adapter);
  useSeeding(db, set, !!db);
  useEffect(() => { if (err?.code === "auth") onLost(); }, [err]);
  if (!db) return <Loading err={err?.code === "auth" ? null : err} retry={retry} />;
  return <><OfflineBar offline={offline} /><Trainer db={db} set={set} /></>;
}

function CloudClient({ token, sess, setSess }) {
  const adapter = useMemo(() => clientAdapter(token), [token]);
  const { db, set, err, offline, retry } = useStore(adapter);
  if (err?.code === "not_found") return <Login invalid />;
  if (!db) return <Loading err={err} retry={retry} />;
  const me = db.clients[0], cid = me.id;
  const comp = { ...db, session: { clientId: cid, welcomed: !!sess.welcomed, onboarded: !!sess.onboarded } };
  const setC = (fn) => set((d) => {
    d.session = { clientId: cid, welcomed: !!sess.welcomed, onboarded: !!sess.onboarded };
    fn(d);
    const s2 = d.session; delete d.session;
    if (!s2.clientId) { setSess({ token: null, welcomed: false, onboarded: false }); window.location.hash = ""; }
    else if (!!s2.welcomed !== !!sess.welcomed || !!s2.onboarded !== !!sess.onboarded) setSess({ ...sess, welcomed: !!s2.welcomed, onboarded: !!s2.onboarded });
  });
  return (<>
    <OfflineBar offline={offline} />
    {me.active === false ? <Blocked /> : !sess.welcomed ? <Welcome set={setC} /> : !sess.onboarded ? <Onboarding set={setC} /> : <ClientApp db={comp} set={setC} />}
  </>);
}

function Shell({ right, children }) {
  return (
    <div className="min-h-screen bg-neutral-950 font-sans text-white antialiased" style={{ fontFamily: "Inter, -apple-system, 'SF Pro Display', system-ui, sans-serif" }}>
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-white/5 bg-neutral-950/90 px-4 py-3 backdrop-blur">
        <span className="flex items-center gap-2 font-extrabold"><img src="/icon-192.png" alt="" className="h-8 w-8 rounded-full object-cover" />Твой Друг Тренер</span>
        {right}
      </header>
      <main className="mx-auto max-w-2xl p-4">{children}</main>
    </div>
  );
}

function CloudApp() {
  const [hash, setHash] = useState(window.location.hash);
  const [authed, setAuthed] = useState(hasAuth());
  const [stored, setStored] = useState(() => { try { return JSON.parse(localStorage.getItem("fitcoach-session")) || {}; } catch { return {}; } });
  useEffect(() => { const f = () => setHash(window.location.hash); window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); }, []);
  useEffect(() => { try { localStorage.setItem("fitcoach-session", JSON.stringify(stored)); } catch {} }, [stored]);
  useEffect(() => {
    document.title = "Твой Друг Тренер";
    [["icon", "/favicon.png"], ["apple-touch-icon", "/apple-touch-icon.png"]].forEach(([rel, href]) => { let l = document.querySelector(`link[rel='${rel}']`); if (!l) { l = document.createElement("link"); l.rel = rel; document.head.appendChild(l); } l.href = href; });
  }, []);
  const adminPage = hash === "#admin";
  const lm = hash.match(/^#c\/(.+)$/);
  const sess = lm && lm[1] !== stored.token ? { token: lm[1], welcomed: false, onboarded: false } : stored;
  useEffect(() => { if (sess !== stored) setStored(sess); }, [sess === stored]);
  const out = () => { signOut(); setAuthed(false); };
  return (
    <Shell right={adminPage && authed ? <Btn red={false} className="!py-1.5" onClick={() => { out(); window.location.hash = ""; }}>Выйти</Btn> : null}>
      {adminPage ? (authed ? <CloudTrainer onLost={out} /> : <CloudLogin onOk={() => setAuthed(true)} />)
        : sess.token ? <CloudClient key={sess.token} token={sess.token} sess={sess} setSess={setStored} /> : <Login />}
    </Shell>
  );
}

export default function App() { return CLOUD ? <CloudApp /> : <LocalApp />; }

function LocalApp() {
  const [db, setDb] = useLS("fitcoach-db", seed);
  const set = (fn) => setDb((d) => { const c = structuredClone(d); fn(c); return c; });
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => { const f = () => setHash(window.location.hash); window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); }, []);
  const adminPage = hash === "#admin"; // тренер заходит по адресу вашсайт/#admin, клиентам ссылка не показывается
  const isAdmin = DEV_SWITCHER || db.session.admin === true;
  useSeeding(db, set, true);
  useEffect(() => { if (DEV_SWITCHER && !db.session.clientId && db.clients[0]) set((d) => { d.session.clientId = d.clients[0].id; }); }, [db.session.clientId, db.clients.length]);
  const replay = () => set((d) => { d.session.onboarded = false; d.session.welcomed = false; });
  const { clientId, onboarded } = db.session;
  const lm = hash.match(/^#c\/(.+)$/), linked = lm && db.clients.find((c) => tok(c) === lm[1]);
  useEffect(() => { if (linked && db.session.clientId !== linked.id) set((d) => { d.session.clientId = linked.id; d.session.onboarded = false; d.session.welcomed = false; }); }, [linked?.id]);
  useEffect(() => {
    document.title = "Твой Друг Тренер";
    [["icon", "/favicon.png"], ["apple-touch-icon", "/apple-touch-icon.png"]].forEach(([rel, href]) => { let l = document.querySelector(`link[rel='${rel}']`); if (!l) { l = document.createElement("link"); l.rel = rel; document.head.appendChild(l); } l.href = href; });
  }, []);
  return (
    <div className="min-h-screen bg-neutral-950 font-sans text-white antialiased" style={{ fontFamily: "Inter, -apple-system, 'SF Pro Display', system-ui, sans-serif" }}>
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-white/5 bg-neutral-950/90 px-4 py-3 backdrop-blur">
        <span className="flex items-center gap-2 font-extrabold"><img src="/icon-192.png" alt="" className="h-8 w-8 rounded-full object-cover" />Твой Друг Тренер</span>
        {adminPage && isAdmin && !DEV_SWITCHER && <Btn red={false} className="!py-1.5" onClick={() => { set((d) => { d.session.admin = false; }); window.location.hash = ""; }}>Выйти</Btn>}
      </header>
      {DEV_SWITCHER && (
        <div className="flex flex-wrap items-center justify-center gap-2 border-b border-white/5 bg-neutral-900/60 px-4 py-2 text-xs">
          <div className="flex rounded-full bg-neutral-900 p-1">
            {[["", "Клиент"], ["#admin", "Тренер"]].map(([h, l]) => (
              <button key={l} onClick={() => { window.location.hash = h; }} className={`rounded-full px-3 py-1.5 ${(adminPage ? "#admin" : "") === h ? "bg-red-600 text-white" : "text-neutral-400"}`}>{l}</button>))}
          </div>
          {!adminPage && (<>
            <select value={db.session.clientId || ""} onChange={(e) => set((d) => { d.session.clientId = e.target.value; })} className="rounded-full bg-neutral-900 px-3 py-1.5 text-neutral-200">
              {db.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <button onClick={replay} className="rounded-full bg-neutral-900 px-3 py-1.5 text-neutral-200">Показать приветствие и онбординг заново</button>
          </>)}
        </div>
      )}
      <main className="mx-auto max-w-2xl p-4">
        {adminPage ? (isAdmin ? <Trainer db={db} set={set} /> : <AdminLogin onOk={() => set((d) => { d.session.admin = true; })} />)
          : !clientId ? <Login invalid={!!lm && !linked} /> : db.clients.find((c) => c.id === clientId)?.active === false ? <Blocked /> : !db.session.welcomed ? <Welcome set={set} /> : !onboarded ? <Onboarding set={set} /> : <ClientApp db={db} set={set} />}
      </main>
    </div>
  );
}
