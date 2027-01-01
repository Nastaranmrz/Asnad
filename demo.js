// Asnad, demo without a server. The pages are the product's own; this file answers them from recorded sample data.
// Changes (approve, correct, rename, move …) live in this tab only and are gone when the page is loaded again.
(() => {
  const EN = (() => { try { return localStorage.getItem("lang") === "en"; } catch { return false; } })();
  const NO = EN ? "Not available in this demo" : "در این نسخه در دسترس نیست";
  const NOASK = EN ? "This demo answers only the sample questions. Please choose one of the suggested questions."
    : "در این نسخه فقط پرسش‌های نمونه پاسخ داده می‌شوند. لطفاً یکی از پرسش‌های پیشنهادی را انتخاب کنید.";
  // a new visit starts on the first page, not where the last visit ended
  try { if (!sessionStorage.getItem("asnad-on")) { sessionStorage.setItem("asnad-on", "1"); Object.keys(localStorage).filter(k => /^asnad:.*:(place|draft:|cell:)/.test(k)).forEach(k => localStorage.removeItem(k)); } } catch { /* private window */ }

  const real = window.fetch.bind(window), copy = x => x === undefined ? x : JSON.parse(JSON.stringify(x));
  const ready = real(`data/${EN ? "en" : "fa"}.json`).then(r => r.json()).then(d => { D = d; first = copy({ docs: d.docs, doc: Object.fromEntries(Object.entries(d).filter(([k]) => k.startsWith("doc?"))) }); });
  let D, first, next = 100000, trash = {};
  window.__file = id => D?.names[id] || "files/none";
  window.__page = (id, p) => `files/${id}-${p}.webp`;

  const now = () => Date.now() / 1000, same = v => JSON.stringify(v ?? null), n = v => Number(v) || 0;
  const detail = id => D[`doc?id=${id}`], row = id => D.docs.find(x => x.id === id), file = id => D.files.find(x => x.id === id);
  const key = i => `${i.rule}|${i.message}`;
  function event(kind, text, id) {
    const d = id && row(id), e = { id: next++, ts: now(), doc_id: id || null, file_id: null, kind, text, who: D.overview.me.name, who_id: 1 };
    D.overview.events = [e, ...D.overview.events].slice(0, 12); D.history.unshift({ ...e, undone: null, doc_type: d?.doc_type || null, doc_no: d?.doc_no || null, rel: d?.rel || null, can: false }); if (id && detail(id)) detail(id).events.push(e);
  }
  // does a warning still hold with the values as they are now?
  function holds(i, d) {
    const v = { ...Object.fromEntries((detail(d.id)?.fields || []).map(f => [f.name, f.value])), ...d.values }, bl = D.docs.filter(x => x.doc_type === "bill_of_lading" && (v.bl_refs || []).includes(x.doc_no) && !x.copy_of);
    if (i.rule === "sum") return Math.abs(n(v.services_total) + n(v.extra_charges) + n(v.vat) - n(v.total_amount)) > 0;
    if (i.rule === "weight") return i.detail?.scope === "self" ? n(v.weight_kg) !== n(v.total_weight_kg) : bl.length > 0 && bl.reduce((s, x) => s + n(x.values.total_weight_kg), 0) !== n(v.weight_kg);
    if (i.rule === "date") return bl.some(x => String(x.values.issue_date) > String(v.invoice_date));
    if (i.rule === "bl_missing") return (v.bl_refs || []).some(r => !D.docs.some(x => x.doc_type === "bill_of_lading" && x.doc_no === r));
    if (i.rule === "resubmitted" || i.rule === "duplicate") return same(v.invoice_number) === same(first.docs.find(x => x.id === d.id).values.invoice_number);
    return true;
  }
  const said = {};      // id -> { warning: accepted }
  function weigh(d) {
    const gone = [], back = [];
    for (const list of [d.issues, detail(d.id)?.issues || []]) for (const i of list) {
      const org = (list === d.issues ? first.docs.find(x => x.id === d.id).issues : first.doc[`doc?id=${d.id}`].issues).find(x => key(x) === key(i));
      if (!org || org.action === "solved") continue;
      const was = i.action; i.action = said[d.id]?.[key(i)] ? "accepted" : holds(i, d) ? (org.action === "accepted" ? "review" : org.action) : "solved";
      if (list === d.issues && was !== i.action) (i.action === "solved" ? gone : was === "solved" ? back : []).push(i.message);
    }
    return { gone, added: back };
  }
  function state(d, s, more = {}) { Object.assign(d, { status: s }, more); const x = detail(d.id); if (x) Object.assign(x, { status: s }, more); const f = D.files.find(y => y.doc_id === d.id); if (f) f.status = s; count(); }
  const open = d => d.issues.some(i => i.action !== "accepted" && i.action !== "solved") || d.suspects.length > 0;
  function finish(d) { if (d.status === "review" && !open(d)) { state(d, "approved", { reviewed_at: now(), warned: d.issues.some(i => i.action === "accepted") ? 1 : 0 }); event("approve", EN ? "Everything was checked and the document was recorded" : "همه‌ی موارد تأیید و سند ثبت شد", d.id); } }
  function count() {
    const c = {}; D.docs.forEach(d => { const k = `${d.status}|${d.doc_type}`; c[k] = (c[k] || 0) + 1; });
    D.overview.docs = Object.entries(c).map(([k, v]) => ({ status: k.split("|")[0], doc_type: k.split("|")[1], n: v }));
    D.overview.files = D.files.reduce((o, f) => ({ ...o, [f.state]: (o[f.state] || 0) + 1 }), {}); D.overview.sources.forEach(s => { s.files = D.files.filter(f => f.source_id === s.id).length; });
  }
  function decide(id, action, note) {
    const d = row(id); if (!d) throw NO;
    if (action === "call") return event("call", (EN ? "Follow-up without an answer" : "پیگیری بی‌نتیجه") + (note ? `\n${note}` : ""), id);
    if (action === "reopen") { state(d, "review", { reviewed_at: null }); return event("reopen", EN ? "Went back to review" : "به بازبینی بازگشت", id); }
    const warned = action === "approve" && open(d) ? 1 : 0;
    state(d, { approve: "approved", dispute: "disputed", retake: "rejected" }[action], { reviewed_at: now(), warned, ...(action === "retake" && note ? { quality_issue: note } : {}) });
    event(action, (EN ? { approve: "Approved and recorded in the repository", dispute: "Follow-up recorded", retake: "A new picture was asked for" } : { approve: "تأیید و در مخزن ثبت شد", dispute: "پیگیری ثبت شد؛ منتظر نسخه‌ی اصلاح‌شده", retake: "عکس دوباره خواسته شد" })[action] + (note ? `\n${note}` : ""), id);
  }
  function field(b) {
    const d = row(b.id), x = detail(b.id), f = x?.fields.find(y => y.name === b.name); if (!d || !x) throw NO;
    const old = f ? f.value : null, changed = same(old) !== same(b.value), st = b.restore?.state || (changed ? "edited" : "verified");
    if (f) Object.assign(f, { value: b.value, state: st }, b.restore ? { why: b.restore.why } : {}); else x.fields.push({ doc_id: b.id, name: b.name, value: b.value, confidence: 1, handwritten: 0, state: st, original: null });
    d.values[b.name] = b.value; if (/^(bl|invoice)_number$/.test(b.name)) { d.doc_no = x.doc_no = b.value; const g = D.files.find(y => y.doc_id === b.id); if (g) g.doc_no = b.value; }
    const was = weighAll(); d.suspects = x.fields.filter(y => y.state === "suspect").map(y => y.name);
    if (b.restore && (st === "suspect" || open(d)) && d.status === "approved") state(d, "review", { reviewed_at: null });
    event(changed ? "edit" : "verify", changed ? `${b.name}: ${old ?? "—"} ← ${b.value ?? "—"}` : `${b.name} ✓ (${b.value ?? "—"})`, b.id);
    if (!b.restore) finish(d);
    return { changed, related: [], ...(was[b.id] || { gone: [], added: [] }) };
  }
  const weighAll = () => Object.fromEntries(D.docs.filter(d => d.issues.length).map(d => [d.id, weigh(d)]));
  const related = d => ({ ...d, related: (d.related || []).map(r => { const y = row(r.id); return y ? { ...r, values: y.values, issues: y.issues, suspects: y.suspects, status: y.status, warned: y.warned, doc_no: y.doc_no, units: y.units, currency: y.currency } : r; }) });

  // folders: only names and places change, no file is touched
  const sep = s => String(s || "").replace(/\\/g, "/"), dirOf = f => sep(f.rel).split("/").slice(0, -1).join("/"), source = id => D.overview.sources.find(s => s.id === id), under = (p, rel) => p === rel || p.startsWith(rel + "/");
  const place = (f, src, rel) => { const s = source(src); f.source_id = src; f.source = s.label; f.kind = s.kind; f.rel = rel; f.path = `${s.path}\\${rel.replace(/\//g, "\\")}`; [row(f.doc_id), detail(f.doc_id)].forEach(d => d && Object.assign(d, { source_id: src, source: s.label, rel: f.rel, path: f.path })); };
  const base = f => sep(f.rel).split("/").pop(), join = (...a) => a.filter(Boolean).join("/");
  function moveDir(src, rel, to, toRel) {
    const name = rel.split("/").pop(), at = join(toRel, name), a = source(src), b = source(to), mine = a.dirs.filter(x => under(x, rel)); if (src === to && under(at, rel)) throw EN ? "A folder cannot go into itself" : "پوشه را نمی‌توان داخل خودش برد";
    a.dirs = a.dirs.filter(x => !under(x, rel)); b.dirs = [...new Set([...b.dirs, ...mine.map(x => at + x.slice(rel.length))])].sort();
    D.files.filter(f => f.source_id === src && under(dirOf(f), rel)).forEach(f => place(f, to, at + sep(f.rel).slice(rel.length)));
  }
  const POST = {
    "auth/logout": () => ({ ok: true }), feedback: () => ({ ok: true }), scan: () => ({ new: 0 }),
    decide: b => (decide(b.id, b.action, b.note), { ok: true }), field,
    "approve-load": b => { let k = 0; (b.ids || []).forEach(id => { const d = row(id); if (d && ["review", "rejected", "disputed"].includes(d.status)) { decide(id, "approve"); k++; } }); return { n: k }; },
    "issue/accept": b => { const d = row(b.id), k = `${b.rule}|${b.message}`; (said[b.id] ||= {})[k] = !b.undo; weigh(d); if (b.undo && d.status === "approved") state(d, "review", { reviewed_at: null }); event("recheck", (EN ? (b.undo ? "Warning opened again: " : "Warning accepted: ") : (b.undo ? "هشدار دوباره باز شد: " : "هشدار پذیرفته شد: ")) + b.message, b.id); if (!b.undo) finish(d); return { ok: true }; },
    currency: b => { const d = row(b.id), x = detail(b.id); for (const y of [d, x]) if (b.field === "total_amount" || !b.field) Object.assign(y, { currency: b.unit, units: null }); else y.units = { ...(y.units || {}), [b.field]: b.unit }; return { ok: true }; },
    advice: b => D.advice_by[(b.ids || []).slice().sort((a, c) => a - c).join()] || D.advice,
    ask: b => { const q = String(b.q || "").trim(), ids = b.scope?.docs || [], a = ids.length === 1 ? D.asks_on[`${q}|${ids[0]}`] : !ids.length || ids.length >= D.docs.filter(d => !d.copy_of).length ? D.asks[q] : null; return a || { text: NOASK, suggest: D.start }; },
    chats: b => { const id = b.id || next++, c = D.chats.find(x => x.id === id), t = String(b.messages?.find(m => m.q)?.q || "").slice(0, 80); if (c) c.ts = now(); else D.chats.unshift({ id, title: t, ts: now() }); D[`chat?id=${id}`] = { id, title: c?.title || t, ts: now(), messages: copy(b.messages) }; return { id }; },
    "chats/delete": b => { D.chats = D.chats.filter(x => x.id !== b.id); return { ok: true }; },
    rules: b => { Object.assign(D.overview.rules, b); return D.overview.rules; },
    settings: b => { if ("auto_learn" in b) throw NO; Object.entries(b).forEach(([k, v]) => { if (k === "file_mode") D.overview.file_mode = v; else D.overview.settings[k] = v; }); return { ok: true }; },
    folder: b => { if (!b.parent) throw NO; const s = source(b.parent.source), p = join(sep(b.parent.rel), b.name); if (s.dirs.includes(p)) throw EN ? "A folder with this name already exists" : "پوشه‌ای با این نام وجود دارد"; s.dirs = [...s.dirs, p].sort(); return { id: s.id }; },
    rename: b => { if (b.kind === "source") { const s = source(b.source); s.label = b.name; [...D.files, ...D.docs].forEach(f => { if (f.source_id === s.id) f.source = b.name; }); }
      else if (b.kind === "file") { const f = file(b.id); f.name = b.name; const d = row(f.doc_id); if (d) d.name = detail(d.id).name = b.name; }
      else { const s = source(b.source), rel = sep(b.rel), to = join(rel.split("/").slice(0, -1).join("/"), b.name); s.dirs = s.dirs.map(x => under(x, rel) ? to + x.slice(rel.length) : x).sort(); D.files.filter(f => f.source_id === s.id && under(dirOf(f), rel)).forEach(f => place(f, s.id, to + sep(f.rel).slice(rel.length))); } event("rename", b.name); return { ok: true }; },
    move: b => { const f = file(b.id); place(f, b.source, join(sep(b.rel), base(f))); count(); event("move", base(f)); return { ok: true }; },
    movedir: b => { moveDir(b.source, sep(b.rel), b.to_source, sep(b.to_rel)); count(); event("move", sep(b.rel)); return { ok: true }; },
    "folder/delete": b => { const rel = sep(b.rel), s = source(b.source), fs = D.files.filter(f => f.source_id === s.id && under(dirOf(f), rel)), ids = new Set(fs.map(f => f.doc_id)), e = next++; trash[e] = { files: D.files, docs: D.docs, s: s.id, dirs: s.dirs };
      D.files = D.files.filter(f => !fs.includes(f)); D.docs = D.docs.filter(d => !ids.has(d.id)); s.dirs = s.dirs.filter(x => !under(x, rel)); count(); event("source", rel); return { event: e, files: fs.length }; },
    "folder/undo": b => { const t = trash[b.event]; D.files = t.files; D.docs = t.docs; source(t.s).dirs = t.dirs; count(); event("source", "↩"); return { ok: true }; },
    "sources/delete": b => { D.overview.sources = D.overview.sources.filter(s => s.id !== b.id); const ids = new Set(D.files.filter(f => f.source_id === b.id).map(f => f.doc_id)); D.files = D.files.filter(f => f.source_id !== b.id); D.docs = D.docs.filter(d => !ids.has(d.id)); count(); event("source", "−"); return { ok: true }; },
    "sources/mode": b => { source(b.id).mode = b.mode; return { ok: true }; },
    maker: b => { if (b.code) throw NO; return D.maker; },
  };
  function get(p, q) {
    if (p === "overview" || p === "files" || p === "docs") return D[p];
    if (p === "chats") { const w = (q.get("q") || "").trim(); return w ? D.chats.filter(c => c.title.includes(w) || same(D[`chat?id=${c.id}`]?.messages).includes(w)) : D.chats; }
    if (p === "doc") return detail(+q.get("id")) ? related(detail(+q.get("id"))) : undefined;
    if (p === "contact") { const d = D.docs.find(x => [x.values.customer_name, x.values.shipper_name, x.values.consignee_name].includes(q.get("name"))); return { phone: d ? (d.values.customer_name === q.get("name") ? d.values.customer_phone : "") || "" : "", email: "" }; }
    if (p === "fs") return { error: NO };
    return D[[...q].length ? `${p}?${[...q].map(x => x.join("=")).join("&")}` : p];
  }
  const answer = (x, s = 200) => new Response(JSON.stringify(x), { status: s, headers: { "Content-Type": "application/json" } });
  window.fetch = async (u, o = {}) => {
    const url = typeof u === "string" ? u : u.url; if (!url.startsWith("/api/")) return real(u, o);
    await ready; const { pathname, searchParams } = new URL(url, "http://x"), p = pathname.slice(5);
    if ((o.method || "GET") === "GET") { const x = get(p, searchParams); return x === undefined ? answer({ error: NO }, 404) : answer(x); }
    if (p === "ask") await new Promise(r => setTimeout(r, 500));
    try { if (!Object.hasOwn(POST, p)) throw NO; return answer(copy(POST[p](p === "upload" ? {} : JSON.parse(o.body || "{}")))); }
    catch (e) { if (typeof e !== "string") console.error(e); return answer({ error: typeof e === "string" ? e : NO }, 400); }
  };
})();
