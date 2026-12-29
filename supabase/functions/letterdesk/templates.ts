// Atraski People letter templates: one fixed format per letter; the variable parts come from the employee record and the form.
// Every letter can carry a "specific points" section written by the CEO or HR Admin. Pure functions, no network.
export type Block = { t: "title" | "h" | "p" | "kv" | "sign" | "note"; text?: string; rows?: [string, string][] };
export type Letter = { kind: string; title: string; blocks: Block[] };
export type Person = { name: string; email?: string; phone?: string; address?: string; role: string; dept?: string; company?: string;
  etype?: string; tenure?: number; location?: string; manager?: string; managerRole?: string; join?: string; code?: string;
  ctc?: number; basic?: number; hra?: number; probMonths?: number; probEnd?: string; confirmed?: string };
export type Signer = { name: string; title: string };
export type F = Record<string, any>;

export const TITLE: Record<string, string> = {
  APT: "Appointment Letter", INT: "Internship Letter", TRN: "Traineeship Letter", CNF: "Confirmation Letter", EXT: "Probation Extension Letter",
  INC: "Salary Revision Letter", PRO: "Promotion / Role Change Letter", SAL: "Salary Certificate", EMP: "Employment Certificate",
  ADR: "Address Proof Letter", NOC: "No Objection Certificate", WRN: "Warning Letter", SCN: "Show Cause Notice", TRM: "Termination Letter",
  RSA: "Resignation Acceptance Letter", NDC: "No Dues Certificate", RL: "Relieving Letter", EXP: "Experience Certificate", ICC: "Internship Completion Certificate",
};
const ETYPE: Record<string, string> = { employee: "Full-time employee", trainee: "Trainee", intern: "Intern" };
export const inr = (n: number) => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");
export const dmy = (ds: string) => { if (!ds) return "—"; const [y, m, d] = String(ds).slice(0, 10).split("-"); return `${d}/${m}/${y}`; };
export function addDays(ds: string, n: number) { const d = new Date(ds.slice(0, 10) + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
export function addMonths(ds: string, n: number) { const d = new Date(ds.slice(0, 10) + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); }
export function todayIST() { return new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); }
export function split(gross: number, b?: { basic?: number; hra?: number }) {
  const g = Math.round(Number(gross) || 0), basic = Math.round(b && b.basic ? b.basic : g * 0.5), hra = Math.round(b && b.hra ? b.hra : g * 0.2);
  return { gross: g, basic, hra, special: Math.max(0, g - basic - hra) };
}
const first = (p: Person) => p.name.split(" ")[0];
const co = (p: Person) => p.company || "Atraski India";
const where = (p: Person) => `${p.role}${p.dept ? " in " + p.dept : ""}`;
const head = (ref: string, date: string): Block => ({ t: "p", text: `Date: ${dmy(date)}\nRef No: ${ref}` });
const toEmp = (p: Person): Block => ({ t: "p", text: `To,\n${p.name}${p.code ? " (" + p.code + ")" : ""}\n${where(p)}` });
const signOff = (s: Signer): Block[] => [{ t: "p", text: "Yours sincerely," }, { t: "p", text: `${s.name}\n${s.title} | Atraski India` }];
const special = (f: F): Block[] => f.special && String(f.special).trim() ? [{ t: "h", text: "Specific terms" }, { t: "p", text: String(f.special).trim() }] : [];
const salRows = (g: number, p: Person): [string, string][] => { const s = split(g, { basic: p.basic, hra: p.hra }); return [["Gross (monthly)", inr(s.gross)], ["Basic", inr(s.basic)], ["HRA", inr(s.hra)], ["Special allowance", inr(s.special)], ["Annual CTC", inr(s.gross * 12)]]; };

export function build(kind: string, p: Person, s: Signer, f: F, ref: string, date: string): Letter {
  const L = (k: string, blocks: Block[]): Letter => ({ kind: k, title: TITLE[k], blocks });
  switch (kind) {
    case "APT": case "INT": case "TRN": {
      const k = p.etype === "intern" ? "INT" : p.etype === "trainee" ? "TRN" : "APT";
      const ctc = Number(f.ctc ?? p.ctc) || 0, pm = Number(f.probMonths ?? p.probMonths ?? 6), ten = Number(f.tenure ?? p.tenure ?? 3);
      const dur = k === "APT" ? (pm > 0 ? `${pm} month${pm === 1 ? "" : "s"} from the date of joining. Confirmation is subject to a satisfactory review; probation can be extended once, by up to 3 months.` : "Not applicable – you are confirmed from the date of joining.")
        : `${ten} month${ten === 1 ? "" : "s"} from the date of joining${k === "INT" ? " (extendable once, by mutual agreement)" : ""}.`;
      return L(k, [head(ref, date), { t: "p", text: `To,\n${p.name}${p.address ? "\n" + p.address : ""}` }, { t: "title", text: TITLE[k].toUpperCase() },
        { t: "p", text: `Subject: ${k === "APT" ? "Appointment" : k === "INT" ? "Internship" : "Traineeship"} as ${f.role || p.role} – ${co(p)}` },
        { t: "p", text: `Dear ${first(p)},` },
        { t: "p", text: `With reference to your application, interviews and discussions, we are pleased to ${k === "APT" ? "appoint you" : "engage you"} as ${f.role || p.role}${(f.dept || p.dept) ? " in " + (f.dept || p.dept) : ""} at ${co(p)} on the following terms and conditions:` },
        { t: "kv", rows: [["Date of joining", dmy(f.join || p.join || "")], ["Employee code", p.code || "—"], ["Designation", f.role || p.role], ["Department", f.dept || p.dept || "—"],
          ["Reporting manager", f.manager || (p.manager ? `${p.manager}${p.managerRole ? ", " + p.managerRole : ""}` : "—")], ["Place of posting", f.location || p.location || "—"], ["Employment type", ETYPE[p.etype || "employee"]]] },
        { t: "h", text: k === "APT" ? "Compensation" : "Stipend" }, { t: "kv", rows: k === "APT" ? salRows(ctc, p) : [["Monthly stipend", inr(ctc)]] },
        { t: "h", text: k === "APT" ? "Probation" : "Duration" }, { t: "p", text: dur },
        { t: "h", text: "Working hours" }, { t: "p", text: "Punch in by 11:00 AM and work 8 hours a day. Weekly off and holidays follow the company calendar." },
        { t: "h", text: "Notice period" }, { t: "p", text: k === "APT" ? "During probation: 15 days. After confirmation: 30 days. Notice is given in writing by either party; paid leave is not taken during notice." : "15 days, in writing, by either party." },
        { t: "h", text: "Policies, confidentiality and conduct" },
        { t: "p", text: "Leave, WFH, attendance, expenses, conduct, confidentiality and exit follow the Atraski People policies available in the portal. You will keep all company, client and operational information confidential during and after your engagement. The company may end this engagement without notice for proven misconduct, fraud or a material breach of these terms." },
        ...special(f), { t: "p", text: "Please accept this letter in Atraski People to confirm the terms. We look forward to a long and rewarding association with you." }, ...signOff(s)]);
    }
    case "CNF": return L("CNF", [head(ref, date), toEmp(p), { t: "title", text: "CONFIRMATION OF EMPLOYMENT" }, { t: "p", text: `Dear ${first(p)},` },
      { t: "p", text: `Further to the review of your performance during probation, we are pleased to confirm your employment as ${where(p)} with effect from ${dmy(f.effective || date)}.` },
      { t: "p", text: "As a confirmed employee your notice period is now 30 days and you are eligible for the leave and benefits applicable to confirmed staff. All other terms of your appointment letter remain unchanged." },
      ...special(f), { t: "p", text: "Congratulations, and thank you for your contribution so far." }, ...signOff(s)]);
    case "EXT": return L("EXT", [head(ref, date), toEmp(p), { t: "title", text: "EXTENSION OF PROBATION" }, { t: "p", text: `Dear ${first(p)},` },
      { t: "p", text: `Following your probation review, your probation as ${p.role} is extended until ${dmy(f.until)}.` },
      { t: "h", text: "Reasons and goals for the extended period" }, { t: "p", text: f.reason || "—" }, ...special(f),
      { t: "p", text: "Your manager will review your progress before the new end date. All other terms of your appointment letter remain unchanged." }, ...signOff(s)]);
    case "INC": return L("INC", [head(ref, date), toEmp(p), { t: "title", text: "SALARY REVISION LETTER" }, { t: "p", text: `Dear ${first(p)},` },
      { t: "p", text: `In recognition of your performance and contribution, we are pleased to revise your compensation with effect from ${dmy(f.effective)}.` },
      { t: "kv", rows: [["Previous gross (monthly)", inr(Number(f.oldCtc) || p.ctc || 0)], ["Revised gross (monthly)", inr(f.newCtc)], ["Revised annual CTC", inr((Number(f.newCtc) || 0) * 12)]] },
      { t: "h", text: "Revised break-up (monthly)" }, { t: "kv", rows: salRows(Number(f.newCtc) || 0, { ...p, basic: undefined, hra: undefined }).slice(1, 4) },
      ...special(f), { t: "p", text: "All other terms of your employment remain unchanged. This letter is confidential; please do not discuss your compensation with colleagues." }, ...signOff(s)]);
    case "PRO": return L("PRO", [head(ref, date), toEmp(p), { t: "title", text: f.promotion === false ? "ROLE CHANGE LETTER" : "PROMOTION LETTER" }, { t: "p", text: `Dear ${first(p)},` },
      { t: "p", text: f.promotion === false ? `We are writing to confirm a change in your role with effect from ${dmy(f.effective)}.` : `We are pleased to promote you with effect from ${dmy(f.effective)}, in recognition of your performance and the responsibility you have shown.` },
      { t: "kv", rows: [["Previous designation", p.role], ["New designation", f.newRole || "—"], ["Department", f.newDept || p.dept || "—"], ["Reporting manager", f.newManager || p.manager || "—"],
        ...(f.newCtc ? [["Revised gross (monthly)", inr(f.newCtc)] as [string, string]] : [])] },
      ...special(f), { t: "p", text: "All other terms of your employment remain unchanged. We wish you continued success in your new role." }, ...signOff(s)]);
    case "SAL": case "EMP": {
      const k = f.showSalary ? "SAL" : "EMP";
      return L(k, [head(ref, date), { t: "p", text: f.addressedTo ? `To,\n${f.addressedTo}` : "To Whom It May Concern," }, { t: "title", text: TITLE[k].toUpperCase() },
        { t: "p", text: `This is to certify that ${p.name} (Employee Code: ${p.code || "—"}) has been working with ${co(p)} since ${dmy(p.join || "")} and is presently employed as ${where(p)}${p.location ? ", " + p.location : ""}.` },
        ...(f.showSalary ? [{ t: "h", text: "Current salary" } as Block, { t: "kv", rows: salRows(p.ctc || 0, p) } as Block] : []), ...special(f),
        { t: "p", text: `This certificate is issued at the employee's request${f.purpose ? " for " + f.purpose : ""}, and carries no liability on the part of the company.` }, ...signOff(s)]);
    }
    case "ADR": return L("ADR", [head(ref, date), { t: "p", text: f.addressedTo ? `To,\n${f.addressedTo}` : "To Whom It May Concern," }, { t: "title", text: "ADDRESS PROOF LETTER" },
      { t: "p", text: `This is to certify that ${p.name} (Employee Code: ${p.code || "—"}) is employed with ${co(p)} as ${where(p)} since ${dmy(p.join || "")}.` },
      { t: "p", text: `As per our records, ${first(p)}'s current residential address is:\n${f.address || p.address || "—"}` }, ...special(f),
      { t: "p", text: `This letter is issued at the employee's request${f.purpose ? " for " + f.purpose : ""}, and carries no liability on the part of the company.` }, ...signOff(s)]);
    case "NOC": return L("NOC", [head(ref, date), { t: "p", text: f.addressedTo ? `To,\n${f.addressedTo}` : "To Whom It May Concern," }, { t: "title", text: "NO OBJECTION CERTIFICATE" },
      { t: "p", text: `This is to certify that ${p.name} (Employee Code: ${p.code || "—"}) is employed with ${co(p)} as ${where(p)} since ${dmy(p.join || "")}.` },
      { t: "p", text: `The company has no objection to ${first(p)} ${f.purpose || "—"}.` }, ...special(f),
      { t: "p", text: "This certificate does not change any term of their employment, and is issued at their request." }, ...signOff(s)]);
    case "WRN": return L("WRN", [head(ref, date), toEmp(p), { t: "title", text: "WARNING LETTER" }, { t: "p", text: `Subject: ${f.subject || "—"}` }, { t: "p", text: `Dear ${first(p)},` },
      { t: "p", text: "This letter is a formal warning about the matter below, which is not in line with the standards expected of you under your appointment letter and the company's policies." },
      { t: "h", text: "What happened" }, { t: "p", text: f.details || "—" }, { t: "h", text: "What we expect from now on" }, { t: "p", text: f.expect || "—" }, ...special(f),
      { t: "p", text: `If you wish to explain your side, please reply in writing by ${dmy(f.respondBy || addDays(date, 3))}. A repeat of this conduct may lead to further disciplinary action, up to and including termination of employment.` },
      ...signOff(s), { t: "note", text: "A copy of this letter is kept in your employee file." }]);
    case "SCN": return L("SCN", [head(ref, date), toEmp(p), { t: "title", text: "SHOW CAUSE NOTICE" }, { t: "p", text: `Subject: ${f.subject || "—"}` }, { t: "p", text: `Dear ${first(p)},` },
      { t: "p", text: "It has been brought to the management's notice that:" }, { t: "p", text: f.details || "—" },
      { t: "p", text: "This conduct, if established, is a breach of your terms of employment and the company's Code of Conduct." }, ...special(f),
      { t: "p", text: `You are required to show cause in writing, by ${dmy(f.respondBy || addDays(date, 2))}, why disciplinary action should not be taken against you. If no reply is received by then, the management will proceed on the basis of the facts available, without further notice.` },
      ...signOff(s), { t: "note", text: "A copy of this notice is kept in your employee file." }]);
    case "TRM": return L("TRM", [head(ref, date), toEmp(p), { t: "title", text: "TERMINATION OF EMPLOYMENT" }, { t: "p", text: `Dear ${first(p)},` },
      { t: "p", text: `This is to inform you that your employment with ${co(p)} as ${p.role} is terminated with effect from ${dmy(f.lastDay)}.` },
      { t: "h", text: "Reason" }, { t: "p", text: f.reason || "—" }, { t: "h", text: "Notice" }, { t: "p", text: f.noticeTerms || "—" }, ...special(f),
      { t: "p", text: "Please complete your handover and return all company property, access and data before your last day. Your full-and-final settlement will be processed as per company policy after the handover is complete. Your confidentiality obligations continue after employment." },
      ...signOff(s)]);
    case "RSA": return L("RSA", [head(ref, date), toEmp(p), { t: "title", text: "ACCEPTANCE OF RESIGNATION" }, { t: "p", text: `Dear ${first(p)},` },
      { t: "p", text: `We acknowledge and accept your resignation dated ${dmy(f.resignedOn)}. Your last working day with ${co(p)} will be ${dmy(f.lwd)}.` }, ...special(f),
      { t: "p", text: "Please serve your notice period working normally and complete your handover before your last working day. Paid leave is not taken during notice. Your relieving letter is issued after your full-and-final settlement, and your experience certificate after the handover is signed off." },
      { t: "p", text: "Thank you for your contribution to Atraski." }, ...signOff(s)]);
    case "NDC": return L("NDC", [head(ref, date), { t: "title", text: "NO DUES CERTIFICATE" },
      { t: "kv", rows: [["Employee", `${p.name} (${p.code || "—"})`], ["Designation", p.role], ["Department", p.dept || "—"], ["Last working day", dmy(f.lwd)]] },
      ...(Array.isArray(f.signoffs) && f.signoffs.length ? [{ t: "h", text: "Handover sign-offs" } as Block, { t: "kv", rows: f.signoffs } as Block] : []), ...special(f),
      { t: "p", text: "All handover items have been signed off. The employee has no outstanding dues other than those listed in the full-and-final settlement statement." }, ...signOff(s)]);
    case "RL": return L("RL", [head(ref, date), { t: "p", text: "To Whom It May Concern," }, { t: "title", text: "RELIEVING LETTER" }, { t: "p", text: `Subject: Relieving Letter – ${p.name} | ${p.role}` },
      { t: "p", text: `This is to certify that ${p.name} (Employee Code: ${p.code || "—"}) was employed with ${co(p)} as ${where(p)} from ${dmy(p.join || "")} to ${dmy(f.lwd)}.` },
      { t: "p", text: `${first(p)} has been relieved from their duties effective ${dmy(f.lwd)}, after completing the handover and the full-and-final settlement, and has no dues pending with the company.` }, ...special(f),
      { t: "p", text: "We wish them the very best in all future endeavours." }, { t: "note", text: "Confidentiality and non-solicitation obligations continue after employment." }, ...signOff(s)]);
    case "EXP": return L("EXP", [head(ref, date), { t: "title", text: "EXPERIENCE CERTIFICATE" }, { t: "p", text: "To Whom It May Concern," },
      { t: "p", text: `This is to certify that ${p.name} worked with ${co(p)} as ${where(p)} from ${dmy(p.join || "")} to ${dmy(f.lwd)}.` },
      { t: "p", text: f.conduct || `During their tenure, ${first(p)} was a committed member of the team, and we appreciate their contribution to Atraski.` }, ...special(f),
      { t: "p", text: "This certificate is issued on request for employment verification." }, ...signOff(s)]);
    case "ICC": return L("ICC", [head(ref, date), { t: "title", text: "INTERNSHIP COMPLETION CERTIFICATE" }, { t: "p", text: "To Whom It May Concern," },
      { t: "p", text: `This is to certify that ${p.name} completed an internship with ${co(p)} as ${where(p)} from ${dmy(f.from || p.join || "")} to ${dmy(f.to || date)}.` },
      { t: "p", text: f.note || `During the internship, ${first(p)} worked on live projects with our team and showed sincerity and a willingness to learn.` }, ...special(f),
      { t: "p", text: "We wish them every success in their future endeavours." }, ...signOff(s)]);
  }
  throw new Error("Unknown letter type.");
}
