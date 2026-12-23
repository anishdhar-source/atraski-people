// Atraski People: certificates and letters on request (internship completion, salary / employment, warning, NOC).
// Issued by the CEO or HR Admin; the PDF goes to the employee's Drive folder (Letters) and is emailed to them.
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

async function issue(c: { uid: string; role: string }, b: Doc) {
  need(c.role === "owner" || c.role === "hr", "Only the CEO or HR Admin can issue letters.", 403);
  const what = String(b.what || ""); need(["ICC", "SAL", "WRN", "NOC"].includes(what), "Unknown letter.");
  const t = (v: unknown, n: number) => String(v || "").trim().slice(0, n), isD = (v: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ""));
  const uid = String(b.uid || "");
  const [rolesDoc, ms, pol, pay, onb, hrd] = await Promise.all([getDoc("config/roles"), members(), getDoc("config/policy"), getDoc(`pay/${uid}`), getDoc(`onboard/${uid}`), getDoc(`hrdocs/${uid}`)]);
  const u = ((rolesDoc && rolesDoc.users) || {})[uid]; need(u, "Employee not found.", 404);
  const m = ms.find(x => x.user_id === uid), f = (onb && onb.f) || {};
  const office = ((pol && pol.offices) || []).find((x: any) => x.id === u.base);
  const p: C.Person = { name: f.fullName || (m && m.name) || u.name || "Employee", role: u.pos || "Team member", dept: u.dept || "", company: u.company || "Atraski India",
    etype: u.etype || "employee", location: office ? String(office.n).split(" · ")[0] : "", join: u.join || "", code: u.code || "", ctc: Number(pay && pay.salary) || 0, basic: u.basic, hra: u.hra };
  const owner = ms.find(x => x.role === "owner"), s: C.Signer = { name: (owner && owner.name) || "Founder", title: "Founder & CEO", email: "hr@atraski.com" };
  const date = C.todayIST(); let letter: C.Letter;
  if (what === "ICC") {
    need(p.etype === "intern", "The internship certificate is only for interns.");
    letter = C.letterInternship(p, s, { ref: await nextRef("ICC"), date, from: isD(b.from) ? b.from : (p.join || date), to: isD(b.to) ? b.to : date, note: t(b.note, 600) });
  } else if (what === "SAL") {
    need(!b.showSalary || c.role === "owner", "Only the CEO can issue a certificate that shows salary.", 403);
    need(!b.showSalary || p.ctc, "No salary is set for this employee yet.");
    letter = C.letterSalaryCert(p, s, { ref: await nextRef(b.showSalary ? "SAL" : "EMP"), date, purpose: t(b.purpose, 120), showSalary: !!b.showSalary });
  } else if (what === "WRN") {
    const subject = t(b.subject, 120), details = t(b.details, 1500), expect = t(b.expect, 800);
    need(subject && details.length >= 20 && expect.length >= 10, "Write the subject, what happened (at least a sentence) and what you expect.");
    letter = C.letterWarning(p, s, { ref: await nextRef("WRN"), date, subject, details, expect, respondBy: isD(b.respondBy) ? b.respondBy : C.addDays(date, 3) });
  } else {
    const purpose = t(b.purpose, 200); need(purpose.length >= 5, "Write what the NOC is for, e.g. \"applying for a passport\".");
    letter = C.letterNoc(p, s, { ref: await nextRef("NOC"), date, purpose, to: t(b.to, 200) });
  }
  const ref = (letter.blocks[0].text || "").match(/Ref No: (\S+)/)?.[1] || "";
  const path = (hrd && hrd.drivePath) || ["People", `${cleanName(p.name)} · ${uid.slice(0, 6)}`];
  const pdf = await gas({ action: "letter", path: [...path, "Letters"], name: `${letter.title} ${ref} - ${cleanName(p.name)}`, company: "Atraski India · At Buzz", blocks: letter.blocks });
  const life = (await getDoc(`life/${uid}`)) || {};
  await putDoc(`life/${uid}`, { ...life, letters: [...(life.letters || []), { kind: letter.kind, title: letter.title, ref, blocks: letter.blocks, url: pdf.url, id: pdf.id, issuedAt: Date.now(), by: c.uid, needsAccept: false }] });
  const to = f.email || (m && m.email) || "";
  const sent = await mail(to, `${letter.title} – ${p.company}`, [`Dear ${esc(p.name.split(" ")[0])},`, `Your ${letter.title.toLowerCase()} (${ref}) is attached. A copy is also in Atraski People under My letters.`, `${esc(s.name)}<br>${esc(s.title)}, Atraski India`], [pdf.id]);
  return { ok: true, letter: { kind: letter.kind, title: letter.title, ref, url: pdf.url }, emailed: !!sent };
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
