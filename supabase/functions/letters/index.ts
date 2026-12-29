// Atraski People: certificates and letters on request (internship completion, salary / employment, warning, NOC).
// Raised by the CEO or HR Admin into the Letter Desk queue; the CEO releases it from the Letter Desk.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import * as C from "./certs.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
class Fail extends Error { constructor(m: string, public status = 400) { super(m); } }
const need = (c: unknown, m: string, s = 400) => { if (!c) throw new Fail(m, s); };
type Doc = Record<string, any>;
let CFG: Doc | null = null;

async function getDoc(path: string): Promise<Doc | null> { const { data, error } = await admin.from("docs").select("data").eq("path", path).maybeSingle(); if (error) throw error; return data ? data.data : null; }
async function putDoc(path: string, data: Doc) { const { error } = await admin.from("docs").upsert({ path, collection: path.split("/")[0], data }, { onConflict: "path" }); if (error) throw error; }
async function cfg() { if (!CFG) { const { data, error } = await admin.rpc("drive_service"); if (error) throw error; CFG = data || {}; } return CFG!; }
async function nextRef(kind: string) { const { data, error } = await admin.rpc("next_ref", { p_kind: kind }); if (error) throw error; return data as string; }
async function members() { const { data, error } = await admin.from("members").select("user_id,name,email,role"); if (error) throw error; return (data || []) as any[]; }
const cleanName = (s: string) => String(s || "").replace(/[\\/:*?"<>|#]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
const esc = (s: string) => String(s || "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

async function gas(payload: Doc) {
  const c = await cfg(); need(c.drive_url, "Google Drive isn't connected yet. The CEO connects it on the Policy settings page.", 409);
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
  const { data: m } = await admin.from("members").select("role").eq("user_id", data!.user!.id).maybeSingle();
  return { uid: data!.user!.id, role: (m && m.role) || "pending" };
}

// Letters are never sent from here any more: the request goes to the Letter Desk queue and reaches the employee only after the CEO releases it.
async function issue(c: { uid: string; role: string }, b: Doc) {
  need(c.role === "owner" || c.role === "hr", "Only the CEO or HR Admin can raise letters.", 403);
  const what = String(b.what || ""); need(["ICC", "SAL", "WRN", "NOC"].includes(what), "Unknown letter.");
  const t = (v: unknown, n: number) => String(v || "").trim().slice(0, n), isD = (v: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ""));
  const uid = String(b.uid || "");
  const [rolesDoc, ms, onb] = await Promise.all([getDoc("config/roles"), members(), getDoc(`onboard/${uid}`)]);
  const u = ((rolesDoc && rolesDoc.users) || {})[uid]; need(u, "Employee not found.", 404);
  const m = ms.find(x => x.user_id === uid), me = ms.find(x => x.user_id === c.uid), name = ((onb && onb.f) || {}).fullName || (m && m.name) || u.name || "Employee";
  let fields: Doc;
  if (what === "ICC") { need(u.etype === "intern", "The internship certificate is only for interns."); fields = { from: isD(b.from) ? b.from : u.join, to: isD(b.to) ? b.to : C.todayIST(), note: t(b.note, 600) }; }
  else if (what === "SAL") { need(!b.showSalary || c.role === "owner", "Only the CEO can raise a certificate that shows salary.", 403); fields = { purpose: t(b.purpose, 120), showSalary: !!b.showSalary }; }
  else if (what === "WRN") {
    const subject = t(b.subject, 120), details = t(b.details, 1500), expect = t(b.expect, 800);
    need(subject && details.length >= 20 && expect.length >= 10, "Write the subject, what happened (at least a sentence) and what you expect.");
    fields = { subject, details, expect, respondBy: isD(b.respondBy) ? b.respondBy : C.addDays(C.todayIST(), 3) };
  } else { const purpose = t(b.purpose, 200); need(purpose.length >= 5, "Write what the NOC is for, e.g. \"applying for a passport\"."); fields = { purpose, addressedTo: t(b.to, 200) }; }
  for (const k of Object.keys(fields)) if (fields[k] === "" || fields[k] === undefined) delete fields[k];
  const title = what === "SAL" ? (fields.showSalary ? "Salary Certificate" : "Employment Certificate") : C.TITLE[what];
  const id = Date.now().toString(36) + crypto.getRandomValues(new Uint32Array(1))[0].toString(36);
  const { error } = await admin.from("docs").upsert({ path: `hradmin/lq/q/${id}`, collection: "hradmin/lq/q", data: { id, kind: what, title, uid, name, fields, status: "pending", by: c.uid, byName: (me && me.name) || "", byRole: c.role, at: Date.now(), source: "letter request" } }, { onConflict: "path" });
  if (error) throw error;
  return { ok: true, queued: true, letter: { kind: what, title, ref: "", url: "" }, emailed: false };
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "POST only" }, 405);
  CFG = null;
  try {
    const b = await req.json().catch(() => ({}));
    const c = await caller(req);
    if (b.op === "cert_issue") return json(await issue(c, b));
    throw new Fail("Unknown request.");
  } catch (e) {
    const status = e instanceof Fail ? e.status : 500;
    if (!(e instanceof Fail)) console.error(e);
    return json({ ok: false, error: String((e as any)?.message || e) }, status);
  }
});
