// Atraski People Letter Desk: every employee letter is raised here and reaches the employee only after the CEO releases it.
// CEO or HR Admin fills the form (fixed template + record data + specific terms). HR's letters wait in the queue; the CEO previews and releases or sends back.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import * as T from "./templates.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
class Fail extends Error { constructor(m: string, public status = 400) { super(m); } }
const need = (c: unknown, m: string, s = 400) => { if (!c) throw new Fail(m, s); };
type Doc = Record<string, any>;
const KINDS = ["APT", "CNF", "EXT", "INC", "PRO", "SAL", "ADR", "NOC", "WRN", "SCN", "TRM", "RSA", "NDC", "RL", "EXP", "ICC"];
const Q = (id: string) => `hradmin/lq/q/${id}`;

async function getDoc(path: string): Promise<Doc | null> { const { data, error } = await admin.from("docs").select("data").eq("path", path).maybeSingle(); if (error) throw error; return data ? data.data : null; }
async function putDoc(path: string, data: Doc) { const { error } = await admin.from("docs").upsert({ path, collection: path.replace(/\/[^/]+$/, ""), data }, { onConflict: "path" }); if (error) throw error; }
let CFG: Doc | null = null;
async function cfg() { if (!CFG) { const { data, error } = await admin.rpc("drive_service"); if (error) throw error; CFG = data || {}; } return CFG!; }
async function members() { const { data, error } = await admin.from("members").select("user_id,name,email,role"); if (error) throw error; return (data || []) as any[]; }
const cleanName = (s: string) => String(s || "").replace(/[\\/:*?"<>|#]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
const esc = (s: string) => String(s || "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
async function gas(payload: Doc) {
  const c = await cfg(); need(c.drive_url, "Google Drive isn't connected yet.", 409);
  const r = await fetch(c.drive_url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ ...payload, secret: c.drive_secret }), redirect: "follow" });
  let out: any; try { out = JSON.parse(await r.text()); } catch { throw new Fail(`Drive bridge answered with something unexpected (HTTP ${r.status}).`, 502); }
  if (!out.ok) throw new Fail("Drive: " + (out.error || "failed"), 502); return out;
}
async function mail(to: string, subject: string, paras: string[], attach: string[]) {
  if (!to) return null;
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.55;color:#121A2F">${paras.map(p => `<p>${p}</p>`).join("")}<p style="color:#5D667C;font-size:12px">Atraski People · sent automatically</p></div>`;
  try { return await gas({ action: "mail", to, subject, html, text: paras.join("\n\n").replace(/<[^>]+>/g, ""), attach, fromName: "Atraski People" }); } catch (e) { console.error("mail", e); return null; }
}
async function caller(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""); need(token, "Sign in first.", 401);
  const { data, error } = await admin.auth.getUser(token); need(!error && data && data.user, "Your session has ended. Sign in again.", 401);
  const { data: m } = await admin.from("members").select("role,name").eq("user_id", data!.user!.id).maybeSingle();
  const role = (m && m.role) || "pending"; need(role === "owner" || role === "hr", "Only the CEO or HR Admin can raise letters.", 403);
  return { uid: data!.user!.id, role, name: (m && m.name) || "" };
}

async function personOf(uid: string) {
  const [rolesDoc, ms, pol, pay, onb, hrd] = await Promise.all([getDoc("config/roles"), members(), getDoc("config/policy"), getDoc(`pay/${uid}`), getDoc(`onboard/${uid}`), getDoc(`hrdocs/${uid}`)]);
  const r = (rolesDoc && rolesDoc.users) || {}, u = r[uid]; need(u, "Employee not found.", 404);
  const m = ms.find(x => x.user_id === uid), f = (onb && onb.f) || {};
  const office = ((pol && pol.offices) || []).find((x: any) => x.id === u.base);
  const mgr = u.manager ? (ms.find(x => x.user_id === u.manager) || {} as any).name : "";
  const probMonths = u.probEnd && u.join ? Math.max(0, Math.round((new Date(u.probEnd).getTime() - new Date(u.join).getTime()) / (30.44 * 864e5))) : undefined;
  const p: T.Person = { name: f.fullName || (m && m.name) || u.name || "Employee", email: f.email || (m && m.email) || "", phone: f.mobile || "",
    address: [f.curAddr, [f.curCity, f.curState, f.curPin].filter(Boolean).join(", ")].filter(Boolean).join("\n"),
    role: u.pos || "Team member", dept: u.dept || "", company: u.company || "Atraski India", etype: u.etype || "employee", tenure: Number(u.tenure) || undefined,
    location: office ? String(office.n).split(" · ")[0] : (u.base === "client" ? "Client site" : ""), manager: mgr || "", managerRole: u.manager ? ((r[u.manager] || {}).pos || "") : "",
    join: u.join || "", code: u.code || "", ctc: Number(pay && pay.salary) || 0, basic: u.basic, hra: u.hra, probMonths, probEnd: u.probEnd, confirmed: u.confirmed };
  return { p, u, hrd, email: m && m.email || f.email || "" };
}
async function signer(): Promise<T.Signer> { const o = (await members()).find(x => x.role === "owner"); return { name: (o && o.name) || "Founder", title: "Founder & CEO" }; }
const clean = (f: Doc) => { const o: Doc = {}; for (const [k, v] of Object.entries(f || {})) { if (v === null || v === undefined || v === "") continue; o[k] = typeof v === "string" ? v.slice(0, 3000) : v; } return o; };
function check(kind: string, f: Doc, role: string) {
  need(KINDS.includes(kind), "Unknown letter type.");
  const d = (k: string, label: string) => need(/^\d{4}-\d{2}-\d{2}$/.test(String(f[k] || "")), `Pick the ${label}.`);
  const t = (k: string, label: string, n = 3) => need(String(f[k] || "").trim().length >= n, `Fill in ${label}.`);
  if (kind === "EXT") { d("until", "new probation end date"); t("reason", "the reason", 5); }
  if (kind === "INC") { d("effective", "effective date"); need(Number(f.newCtc) > 0, "Enter the revised monthly gross."); }
  if (kind === "PRO") { d("effective", "effective date"); t("newRole", "the new designation", 2); }
  if (kind === "SAL") need(!f.showSalary || role === "owner", "Only the CEO can raise a certificate that shows salary.", 403);
  if (kind === "NOC") t("purpose", "what the NOC is for", 5);
  if (kind === "WRN" || kind === "SCN") { t("subject", "the subject"); t("details", "what happened", 20); }
  if (kind === "WRN") t("expect", "what you expect", 10);
  if (kind === "TRM") { d("lastDay", "last day"); t("reason", "the reason", 10); t("noticeTerms", "the notice terms", 5); }
  if (kind === "RSA") { d("resignedOn", "resignation date"); d("lwd", "last working day"); }
  if (["NDC", "RL", "EXP"].includes(kind)) d("lwd", "last working day");
}

async function preview(c: Doc, b: Doc) {
  const kind = String(b.kind || ""), f = clean(b.fields); check(kind, f, c.role);
  const { p } = await personOf(String(b.uid || ""));
  return { ok: true, letter: T.build(kind, p, await signer(), f, "AT-XXX-0000-000 (given on release)", T.todayIST()) };
}
async function submit(c: Doc, b: Doc) {
  const kind = String(b.kind || ""), f = clean(b.fields); check(kind, f, c.role);
  const uid = String(b.uid || ""); const { p } = await personOf(uid);
  const id = Date.now().toString(36) + crypto.getRandomValues(new Uint32Array(1))[0].toString(36);
  const rec = { id, kind, title: T.TITLE[kind === "APT" ? (p.etype === "intern" ? "INT" : p.etype === "trainee" ? "TRN" : "APT") : kind === "SAL" && !f.showSalary ? "EMP" : kind],
    uid, name: p.name, fields: f, status: "pending", by: c.uid, byName: c.name, byRole: c.role, at: Date.now(), source: b.source || "desk" };
  await putDoc(Q(id), rec);
  if (c.role === "owner" && b.release) return await release(c, { id });
  return { ok: true, queued: true, id };
}
async function release(c: Doc, b: Doc) {
  need(c.role === "owner", "Only the CEO can release letters.", 403);
  const rq = await getDoc(Q(String(b.id || ""))); need(rq, "Letter not found.", 404); need(rq!.status === "pending", "This letter was already handled.");
  const f = b.fields ? clean(b.fields) : rq!.fields; check(rq!.kind, f, "owner");
  const { p, hrd, email } = await personOf(rq!.uid), s = await signer(), date = T.todayIST();
  const draft = T.build(rq!.kind, p, s, f, "x", date);
  const { data: ref, error } = await admin.rpc("next_ref", { p_kind: draft.kind }); if (error) throw error;
  const letter = T.build(rq!.kind, p, s, f, ref as string, date);
  const path = (hrd && hrd.drivePath) || ["People", `${cleanName(p.name)} · ${rq!.uid.slice(0, 6)}`];
  const folder = ["NDC", "RL", "EXP", "RSA", "TRM"].includes(letter.kind) ? "Exit" : "Letters";
  const pdf = await gas({ action: "letter", path: [...path, folder], name: `${letter.title} ${ref} - ${cleanName(p.name)}`, company: "Atraski India · At Buzz", blocks: letter.blocks });
  const needsAccept = ["APT", "INT", "TRN"].includes(letter.kind);
  const life = (await getDoc(`life/${rq!.uid}`)) || {};
  await putDoc(`life/${rq!.uid}`, { ...life, letters: [...(life.letters || []), { kind: letter.kind, title: letter.title, ref, blocks: letter.blocks, url: pdf.url, id: pdf.id, issuedAt: Date.now(), by: rq!.by, releasedBy: c.uid, needsAccept }] });
  if (needsAccept) { const h = (await getDoc(`hrdocs/${rq!.uid}`)) || {}; await putDoc(`hrdocs/${rq!.uid}`, { ...h, items: { ...(h.items || {}), appointment: { url: pdf.url, status: "received", at: Date.now(), by: "system", file: letter.title } } }); }
  // record facts the letter states
  if (letter.kind === "CNF" || letter.kind === "EXT") {
    const rd = (await getDoc("config/roles")) || {}, users = rd.users || {}, u = users[rq!.uid] || {};
    users[rq!.uid] = letter.kind === "CNF" ? { ...u, confirmed: f.effective || date } : { ...u, probEnd: f.until, probExtended: true };
    await putDoc("config/roles", { ...rd, users });
  }
  const sent = await mail(email, `${letter.title} – ${p.company || "Atraski India"}`, [`Dear ${esc(p.name.split(" ")[0])},`,
    `Your ${esc(letter.title.toLowerCase())} (${ref}) is attached. A copy is also in Atraski People under My letters${needsAccept ? "; please read it and accept it there" : ""}.`, `${esc(s.name)}<br>${esc(s.title)}`], [pdf.id]);
  await putDoc(Q(rq!.id), { ...rq, fields: f, status: "released", ref, url: pdf.url, releasedAt: Date.now(), releasedBy: c.uid, emailed: !!sent });
  return { ok: true, released: true, ref, url: pdf.url, emailed: !!sent };
}
async function reject(c: Doc, b: Doc) {
  const rq = await getDoc(Q(String(b.id || ""))); need(rq, "Letter not found.", 404); need(rq!.status === "pending", "This letter was already handled.");
  need(c.role === "owner" || rq!.by === c.uid, "Only the CEO can send a letter back.", 403);
  await putDoc(Q(rq!.id), { ...rq, status: c.role === "owner" ? "returned" : "withdrawn", note: String(b.note || "").slice(0, 500), closedAt: Date.now(), closedBy: c.uid });
  return { ok: true };
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  CFG = null;
  try {
    const b = await req.json().catch(() => ({})), c = await caller(req);
    if (b.op === "preview") return json(await preview(c, b));
    if (b.op === "submit") return json(await submit(c, b));
    if (b.op === "release") return json(await release(c, b));
    if (b.op === "reject") return json(await reject(c, b));
    throw new Fail("Unknown request.");
  } catch (e) {
    const status = e instanceof Fail ? e.status : 500; if (!(e instanceof Fail)) console.error(e);
    return json({ ok: false, error: String((e as any)?.message || e) }, status);
  }
});
