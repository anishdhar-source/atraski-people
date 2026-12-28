// Recruitment tracker -> Google Drive. Writes Hiring/Recruitment Tracker (one sheet, many tabs) through the Apps Script bridge.
// Callers: the CEO Console (owner or HR Admin JWT) and the nightly cron (x-cron secret). Kept separate from the drive function on purpose.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-cron", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
type Doc = Record<string, any>;

function safeEq(a: string, b: string) { if (!a || !b || a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
const STAGE: Record<string, string> = { applied: "Applied", screened: "Screened", int1: "Interview 1", int2: "Interview 2", selected: "Selected", invited: "Invited", joined: "Joined", hold: "On hold", rejected: "Rejected" };
const ORDER = ["applied", "screened", "int1", "int2", "selected", "invited", "joined", "hold", "rejected"];
const d = (ms?: number) => ms ? new Date(ms).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" }) : "";

async function sync() {
  const { data: cfg, error: ce } = await admin.rpc("drive_service"); if (ce) throw ce;
  if (!cfg || !cfg.drive_url) throw new Error("Google Drive isn't connected yet.");
  const { data: docs, error } = await admin.from("docs").select("path,data").eq("collection", "hradmin/rec/c"); if (error) throw error;
  const recs: Doc[] = (docs || []).map((x: any) => x.data).sort((a, b) => String(a.pos).localeCompare(String(b.pos)) || ORDER.indexOf(a.stage) - ORDER.indexOf(b.stage) || String(a.name).localeCompare(String(b.name)));
  const head = ["Position", "Name", "Mobile", "Email", "Source", "Stage", "Rating", "Current CTC (₹/mo)", "Expected CTC (₹/mo)", "Notice (days)", "CV link", "Latest note", "Added", "Updated"];
  const row = (r: Doc) => { const n = (r.notes || []).slice(-1)[0]; return [r.pos, r.name, r.phone || "", r.email || "", r.source || "", STAGE[r.stage] || r.stage || "", r.rating || "", r.curCtc ?? "", r.expCtc ?? "", r.notice ?? "", r.cv || "", n ? n.text : "", d(r.createdAt), d(r.updatedAt || r.createdAt)]; };
  const pos = [...new Set(recs.map(r => r.pos))];
  const summary = [["Position", "Total", ...ORDER.map(s => STAGE[s])], ...pos.map(p => { const rs = recs.filter(r => r.pos === p); return [p, rs.length, ...ORDER.map(s => rs.filter(r => r.stage === s).length)]; })];
  const tabs = [{ name: "Summary", rows: summary }, { name: "All candidates", rows: [head, ...recs.map(row)] },
    ...pos.map(p => ({ name: String(p).replace(/[\[\]*?:\/\\]/g, " ").slice(0, 90), rows: [head, ...recs.filter(r => r.pos === p).map(row)] }))];
  const r = await fetch(cfg.drive_url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, redirect: "follow",
    body: JSON.stringify({ action: "sheet", path: ["Hiring"], name: "Recruitment Tracker", tabs, secret: cfg.drive_secret }) });
  const out = JSON.parse(await r.text()); if (!out.ok) throw new Error("Drive: " + (out.error || "failed"));
  const meta = { url: out.url, folderUrl: out.folderUrl, at: Date.now(), count: recs.length };
  await admin.from("docs").upsert({ path: "hradmin/recsync", collection: "hradmin", data: meta }, { onConflict: "path" });
  return meta;
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const cron = req.headers.get("x-cron");
    if (cron) {
      const { data: s } = await admin.from("docs").select("data").eq("path", "config/automation").maybeSingle();
      if (s && s.data && s.data.driveNightly === false) return json({ skipped: true });
      const { data: cfg } = await admin.rpc("drive_service");
      if (!safeEq(cron, (cfg && cfg.cron_secret) || "")) return json({ error: "Forbidden" }, 403);
      return json(await sync());
    }
    const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await admin.auth.getUser(tok);
    if (!u || !u.user) return json({ error: "Sign in again." }, 401);
    const { data: m } = await admin.from("members").select("role").eq("user_id", u.user.id).maybeSingle();
    if (!m || !["owner", "hr"].includes(m.role)) return json({ error: "Only the CEO or HR Admin." }, 403);
    return json(await sync());
  } catch (e) { console.error(e); return json({ error: String((e as Error).message || e) }, 500); }
});
