// Certificates and letters issued on request: internship completion, salary / employment, warning, NOC.
// Same block format as drive/letters.ts so the Drive bridge renders them with the company letterhead.
export type Block = { t: "title" | "h" | "p" | "kv" | "sign" | "note"; text?: string; rows?: [string, string][] };
export type Letter = { kind: string; title: string; blocks: Block[] };
export type Person = { name: string; role: string; dept?: string; company?: string; etype?: string; location?: string; join?: string; code?: string; ctc?: number; basic?: number; hra?: number };
export type Signer = { name: string; title: string; email?: string };

export const TITLE: Record<string, string> = { ICC: "Internship Completion Certificate", SAL: "Salary Certificate", EMP: "Employment Certificate", WRN: "Warning Letter", NOC: "No Objection Certificate" };
export const inr = (n: number) => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");
export const dmy = (ds: string) => { if (!ds) return ""; const [y, m, d] = ds.slice(0, 10).split("-"); return `${d}/${m}/${y}`; };
export function addDays(ds: string, n: number) { const d = new Date(ds.slice(0, 10) + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
export function todayIST() { return new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); }
export function split(gross: number, b?: { basic?: number; hra?: number }) {
  const g = Math.round(Number(gross) || 0);
  const basic = Math.round(b && b.basic ? b.basic : g * 0.5), hra = Math.round(b && b.hra ? b.hra : g * 0.2);
  return { gross: g, basic, hra, special: Math.max(0, g - basic - hra) };
}
const signOff = (s: Signer): Block[] => [{ t: "p", text: "Yours sincerely," }, { t: "p", text: `${s.name}\n${s.title} | Atraski India${s.email ? "\n" + s.email : ""}` }];
const head = (ref: string, date: string): Block => ({ t: "p", text: `Date: ${dmy(date)}\nRef No: ${ref}` });
const where = (p: Person) => `${p.role}${p.dept ? " in " + p.dept : ""}`;

export function letterInternship(p: Person, s: Signer, o: { ref: string; date: string; from: string; to: string; note?: string }): Letter {
  return { kind: "ICC", title: TITLE.ICC, blocks: [
    head(o.ref, o.date), { t: "title", text: "INTERNSHIP COMPLETION CERTIFICATE" }, { t: "p", text: "To Whom It May Concern," },
    { t: "p", text: `This is to certify that ${p.name} completed an internship with ${p.company || "Atraski India"} as ${where(p)} from ${dmy(o.from)} to ${dmy(o.to)}.` },
    { t: "p", text: o.note || `During the internship, ${p.name.split(" ")[0]} worked on live projects with our team and showed sincerity and a willingness to learn.` },
    { t: "p", text: "We wish them every success in their future endeavours." }, ...signOff(s),
  ] };
}
export function letterSalaryCert(p: Person, s: Signer, o: { ref: string; date: string; purpose: string; showSalary: boolean }): Letter {
  const sal = split(p.ctc || 0, { basic: p.basic, hra: p.hra }), kind = o.showSalary ? "SAL" : "EMP";
  return { kind, title: TITLE[kind], blocks: [
    head(o.ref, o.date), { t: "title", text: TITLE[kind].toUpperCase() }, { t: "p", text: "To Whom It May Concern," },
    { t: "p", text: `This is to certify that ${p.name} (Employee Code: ${p.code || "—"}) has been working with ${p.company || "Atraski India"} since ${dmy(p.join || "")} and is presently employed as ${where(p)}${p.location ? ", " + p.location : ""}.` },
    ...(o.showSalary ? [{ t: "h", text: "Current monthly salary" } as Block, { t: "kv", rows: [["Basic", inr(sal.basic)], ["House rent allowance", inr(sal.hra)], ["Special allowance", inr(sal.special)], ["Gross monthly salary", inr(sal.gross)], ["Gross annual salary", inr(sal.gross * 12)]] } as Block] : []),
    { t: "p", text: `This certificate is issued at the employee's request${o.purpose ? " for " + o.purpose : ""}, and carries no liability on the part of the company.` },
    ...signOff(s),
  ] };
}
export function letterWarning(p: Person, s: Signer, o: { ref: string; date: string; subject: string; details: string; expect: string; respondBy: string }): Letter {
  return { kind: "WRN", title: TITLE.WRN, blocks: [
    head(o.ref, o.date), { t: "p", text: `To,\n${p.name} (${p.code || "—"})\n${p.role}${p.dept ? ", " + p.dept : ""}` },
    { t: "title", text: "WARNING LETTER" }, { t: "p", text: `Subject: ${o.subject}` }, { t: "p", text: `Dear ${p.name.split(" ")[0]},` },
    { t: "p", text: "This letter is a formal warning about the matter below, which is not in line with the standards expected of you under your appointment letter and the Atraski People policies." },
    { t: "h", text: "What happened" }, { t: "p", text: o.details },
    { t: "h", text: "What we expect from now on" }, { t: "p", text: o.expect },
    { t: "p", text: `If you wish to explain your side, please reply in writing by ${dmy(o.respondBy)}. A repeat of this conduct may lead to further disciplinary action, up to and including termination of employment.` },
    { t: "p", text: "We are confident you will take this seriously, and we are here to support you in improving." },
    ...signOff(s), { t: "note", text: "A copy of this letter is kept in your employee file." },
  ] };
}
export function letterNoc(p: Person, s: Signer, o: { ref: string; date: string; purpose: string; to?: string }): Letter {
  return { kind: "NOC", title: TITLE.NOC, blocks: [
    head(o.ref, o.date), { t: "p", text: o.to ? `To,\n${o.to}` : "To Whom It May Concern," }, { t: "title", text: "NO OBJECTION CERTIFICATE" },
    { t: "p", text: `This is to certify that ${p.name} (Employee Code: ${p.code || "—"}) is employed with ${p.company || "Atraski India"} as ${where(p)} since ${dmy(p.join || "")}.` },
    { t: "p", text: `The company has no objection to ${p.name.split(" ")[0]} ${o.purpose}.` },
    { t: "p", text: "This certificate does not change any term of their employment with the company, and is issued at their request." },
    ...signOff(s),
  ] };
}
