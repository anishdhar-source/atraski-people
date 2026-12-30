// Atraski People letter templates: one fixed format per letter; the variable parts come from the employee record and the form.
// Wording draws on Atraski's own letters (LOI, appointment and traineeship agreements, 2026) and follows the
// Atraski People Policies ATR-HR-01 to ATR-HR-12 (v3.0). Every letter can carry a "specific terms" section written
// by the CEO or HR Admin. Pure functions, no network.
export type Block = { t: "title" | "h" | "p" | "kv" | "sign" | "note"; text?: string; rows?: [string, string][] };
export type Letter = { kind: string; title: string; blocks: Block[] };
export type Person = { name: string; email?: string; phone?: string; address?: string; role: string; dept?: string; company?: string;
  etype?: string; tenure?: number; location?: string; manager?: string; managerRole?: string; join?: string; code?: string;
  ctc?: number; basic?: number; hra?: number; probMonths?: number; probEnd?: string; confirmed?: string; unpaid?: boolean };
export type Signer = { name: string; title: string };
export type F = Record<string, any>;

export const TITLE: Record<string, string> = {
  APT: "Appointment Letter", INT: "Internship Letter", TRN: "Traineeship Letter", CNF: "Confirmation Letter", EXT: "Probation Extension Letter",
  INC: "Salary Revision Letter", PRO: "Promotion / Role Change Letter", SAL: "Salary Certificate", EMP: "Employment Certificate",
  ADR: "Address Proof Letter", NOC: "No Objection Certificate", WRN: "Warning Letter", SCN: "Show Cause Notice", TRM: "Termination Letter",
  RSA: "Resignation Acceptance Letter", NDC: "No Dues Certificate", RL: "Relieving Letter", EXP: "Experience Certificate", ICC: "Internship Completion Certificate",
};
const ETYPE: Record<string, string> = { employee: "Full-time employee (on probation)", trainee: "Trainee", intern: "Intern" };

// ---------- formatting ----------
export const inr = (n: number) => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");
const num = (n: number) => Math.round(Number(n) || 0).toLocaleString("en-IN");
export const dmy = (ds: string) => { if (!ds) return "—"; const [y, m, d] = String(ds).slice(0, 10).split("-"); return `${d}/${m}/${y}`; };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const ord = (d: number) => d + (d % 100 >= 11 && d % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][d % 10] || "th");
// "24th September, 2026" – the date style used on Atraski's earlier letters
export const longDate = (ds: string) => { if (!ds) return "—"; const [y, m, d] = String(ds).slice(0, 10).split("-").map(Number); return `${ord(d)} ${MONTHS[m - 1]}, ${y}`; };
export function addDays(ds: string, n: number) { const d = new Date(ds.slice(0, 10) + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
export function addMonths(ds: string, n: number) { const d = new Date(ds.slice(0, 10) + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); }
// n working days later (Sunday is the weekly off)
export function addWorkDays(ds: string, n: number) { let d = ds; while (n > 0) { d = addDays(d, 1); if (new Date(d + "T00:00:00Z").getUTCDay() !== 0) n--; } return d; }
export function todayIST() { return new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); }
// Indian number words: 420000 -> "Four Lakh Twenty Thousand"
const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const two = (n: number) => n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : "");
const three = (n: number) => (n >= 100 ? ONES[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " : "") : "") + (n % 100 ? two(n % 100) : "");
export function words(n: number): string {
  n = Math.round(Math.abs(Number(n) || 0)); if (!n) return "Zero";
  const parts: string[] = [], cr = Math.floor(n / 1e7), lk = Math.floor(n / 1e5) % 100, th = Math.floor(n / 1e3) % 100, rest = n % 1000;
  if (cr) parts.push(words(cr) + " Crore"); if (lk) parts.push(two(lk) + " Lakh"); if (th) parts.push(two(th) + " Thousand"); if (rest) parts.push(three(rest));
  return parts.join(" ");
}
const rupees = (n: number) => `${inr(n)} (Rupees ${words(n)} only)`;

// Salary structure from Atraski's earlier letters: Basic 50%, HRA 30%, Conveyance 10%, Other allowances the rest.
// A Basic/HRA the CEO set on the employee record wins.
export function split(gross: number, b?: { basic?: number; hra?: number }) {
  const g = Math.round(Number(gross) || 0), basic = Math.round(b && b.basic ? b.basic : g * 0.5), hra = Math.round(b && b.hra ? b.hra : g * 0.3);
  const conveyance = Math.min(Math.round(g * 0.1), Math.max(0, g - basic - hra));
  return { gross: g, basic, hra, conveyance, other: Math.max(0, g - basic - hra - conveyance) };
}
const salRows = (g: number, p: { basic?: number; hra?: number }): [string, string][] => {
  const s = split(g, p), r = (k: string, v: number): [string, string] => [k, `${inr(v)} a month  ·  ${inr(v * 12)} a year`];
  return [r("Basic", s.basic), r("HRA", s.hra), r("Conveyance", s.conveyance), r("Other allowances", s.other), r("Fixed gross salary", s.gross)];
};
const TAX = "All payments are subject to Income Tax (TDS) and the other deductions the law requires.";

// ---------- shared pieces ----------
const first = (p: Person) => p.name.split(" ")[0];
const co = (p: Person) => p.company || "Atraski India";
const where = (p: Person) => `${p.role}${p.dept ? " in " + p.dept : ""}`;
const head = (ref: string, date: string): Block => ({ t: "p", text: `Date: ${longDate(date)}\nRef No: ${ref}` });
const conf: Block = { t: "note", text: "PRIVATE & CONFIDENTIAL" };
const toEmp = (p: Person): Block => ({ t: "p", text: `To,\n${p.name}${p.code ? " (" + p.code + ")" : ""}\n${where(p)}` });
const signOff = (s: Signer): Block[] => [{ t: "p", text: "Yours sincerely," }, { t: "p", text: `${s.name}\n${s.title} | Atraski India` }];
const special = (f: F): Block[] => f.special && String(f.special).trim() ? [{ t: "h", text: "Specific terms" }, { t: "p", text: String(f.special).trim() }] : [];
// Unpaid internship: ticked on the Letter Desk form, or (for letters raised automatically, with no form) marked on the employee record.
const isUnpaid = (p: Person, f: F) => p.etype === "intern" && (f.unpaid === true || (f.unpaid === undefined && f.ctc === undefined && (!!p.unpaid || !p.ctc)));
const policies = "These terms are read with the Atraski People Policies (ATR-HR-01 to ATR-HR-12), available in Atraski People, as revised from time to time. If a policy and this letter differ, the term that is better for you applies, and the law always prevails.";

// The full terms for a probationer (APT) or an intern/trainee (INT/TRN). Numbered sections, as in Atraski's earlier agreements.
function engagement(k: "APT" | "INT" | "TRN", p: Person, f: F): Block[] {
  const emp = k === "APT", word = emp ? "employment" : k === "INT" ? "internship" : "traineeship";
  const ctc = Number(f.ctc ?? p.ctc) || 0, pm = Number(f.probMonths ?? p.probMonths ?? 6), ten = Number(f.tenure ?? p.tenure ?? (k === "TRN" ? 3 : 3));
  const unpaid = k === "INT" && isUnpaid(p, f);
  const join = f.join || p.join || "", end = !emp && join ? addDays(addMonths(join, ten), -1) : "";
  const S: Block[] = [];
  const sec = (n: number, h: string, ...ps: string[]) => { S.push({ t: "h", text: `${n}. ${h}` }); for (const x of ps) S.push({ t: "p", text: x }); };
  sec(1, "Commencement",
    `Your ${word} begins on ${longDate(join)}. It is subject to satisfactory background and reference checks (education, previous employment and address) and to your acceptance of this letter. If any information you have given us is found to be untrue, or a relevant fact was withheld, the Company may withdraw this letter or end the ${word}.`,
    ...(emp ? [] : [`The ${word} runs for ${ten} month${ten === 1 ? "" : "s"}${end ? `, until ${longDate(end)}` : ""}, and ends on that date without any further notice${k === "INT" ? ". It can be extended once, by mutual agreement, up to 6 months in all" : ""}. Any offer of a further role is at the Company's discretion after your end-of-term review; this letter does not promise one.`]));
  sec(2, "Place of work",
    `You will be based at ${f.location || p.location || "the office named above"}. You may be asked to travel, or to work from another Atraski office or a client site, after reasonable notice. Business travel follows ATR-HR-08.`);
  sec(3, "Role and responsibilities",
    f.duties && String(f.duties).trim() ? String(f.duties).trim() : `You will carry out the responsibilities of ${f.role || p.role} as briefed by your reporting manager, deliver assigned work on time and to the agreed quality, keep project trackers and records up to date, and follow all reasonable and lawful directions of the Company.`,
    "All client, vendor and creator communication is done only through Company email, phone numbers and accounts. Any page, group or database you create for Company work belongs to the Company, and admin access is shared with your reporting manager.");
  sec(4, emp ? "Compensation" : "Stipend",
    ...(unpaid ? ["This is an unpaid internship: no stipend, salary or other payment is made for it. Approved business travel for internship work is reimbursed under ATR-HR-08."] : emp ? [`Your fixed gross salary is ${rupees(ctc)} a month, which is ${rupees(ctc * 12)} a year. The break-up is below. ${TAX}`]
      : [`Your stipend is ${rupees(ctc)} a month, inclusive of all allowances${ten ? `, which is ${inr(ctc * ten)} for the ${ten}-month term` : ""}. ${TAX}`]));
  if (emp) S.push({ t: "kv", rows: salRows(ctc, p) });
  else if (!unpaid) S.push({ t: "kv", rows: [["Monthly stipend", inr(ctc)], ...(ten ? [[`For the ${ten}-month term`, inr(ctc * ten)] as [string, string]] : [])] });
  S.push({ t: "p", text: emp
    ? "Performance is reviewed on the Atraski 70:30 model (70% project success, 30% contribution to the team) at months 4, 8 and 12, leading to one annual appraisal from confirmation (ATR-HR-05). A review does not guarantee an increase, and there is no salary review once notice has been given by either side. Payslips are available in Atraski People on request."
    : `Your work is reviewed on the Atraski 70:30 model (70% deadline adherence and delivery, 30% quality and contribution) at the end of the term.${unpaid ? "" : " The stipend is fixed for the term."}` });
  sec(5, emp ? "Training phase and probation" : "Training phase",
    `The first 14 days are a mandatory, in-person Training & Assessment Phase (ATR-HR-01). No leave of any kind, short leave or work from home is available in these 14 days.${unpaid ? "" : " Every day attended is paid."} Unapproved absence, or an unsatisfactory assessment, may end the engagement with 1 day's notice from either side.`,
    ...(emp ? [pm > 0
      ? `You will then continue on probation for ${pm} month${pm === 1 ? "" : "s"} from your date of joining. Confirmation is not automatic: your reporting manager reviews your work before the end date, and you will receive a confirmation, extension or separation letter on or before it. Probation can be extended once, by up to 3 months, with written reasons and goals.`
      : "You are not on probation: you are confirmed from your date of joining."] : []));
  sec(6, "Working days and hours",
    "Your working days are Monday to Saturday, with alternate Saturdays off and Sunday as the weekly off, as per the Company calendar. Punch in on Atraski People between 9:30 AM and 11:00 AM and complete 8 hours of work; your earliest punch-out is your punch-in time plus 8 hours. A punch-in after 11:00 AM is a late mark, and 3 late marks in a month earn a written reminder (ATR-HR-02).",
    "Send your reporting manager an end-of-day (EOD) update before you log out. Extended hours for launches, shoots, events or pitches are planned and approved by your manager in advance.");
  sec(7, "Leave and work from home",
    emp ? "After the training phase: 1 casual/sick leave a month while on probation, and 12 a year once confirmed; 15 days of earned leave a year after 12 months of service; 3 days of bereavement leave; 2 short leaves of 1 hour a month; and 1 day of work from home a month. All leave and WFH are applied for and approved in Atraski People in advance (ATR-HR-03, ATR-HR-04)."
      : "After the training phase: 1 casual/sick leave a month (not taken in a row), 2 short leaves of 1 hour a month and 1 day of work from home a month, applied for and approved in Atraski People in advance (ATR-HR-03, ATR-HR-04). Leave without approval is unpaid.");
  sec(8, "Confidentiality, IP and social media",
    `Everything you create in the course of your work (strategies, decks, designs, edits, footage, code and frameworks) belongs to the Company from the moment it is made, and you assign all rights in it to the Company${unpaid ? ", with no payment due for this" : "; your salary or stipend is full payment for this"}. Client and Company information is confidential during and after your engagement. Work is shown publicly only after it is live, tagged 'Created at Atraski', and never with client metrics or budgets (ATR-HR-06).`,
    "Working files are kept on the Atraski Google Drive, not on personal drives. You will not accept any payment, commission, gift or side arrangement from a client, creator or vendor, and will declare any conflict of interest to your reporting manager.");
  sec(9, "Exclusive engagement and non-solicitation",
    `During your ${word} you will not take up any other employment, freelance or consulting work, especially for clients or in services that compete with the Company, without the CEO's written approval. For 12 months after your last working day you will not solicit the Company's clients or employees that you worked with, or use the Company's confidential information to draw away its clients, creators or vendors. This does not stop you from taking up a new job.`);
  sec(10, "Company assets and recoveries",
    "Company equipment is issued against a signed asset record, used only for Company work and returned in working condition (ATR-HR-07). Only deductions the law allows are made from pay. A recovery for loss or damage is made only after you are told in writing and given a fair chance to respond (ATR-HR-09).");
  sec(11, "Notice and separation",
    emp ? "Notice, from either side and given in writing by email: 1 day during the training phase, 15 days during probation, and 30 days once confirmed. Only the CEO can shorten or waive notice, in writing. Paid leave is not taken during notice. The Company may pay salary in lieu of notice."
      : `Either side may end the ${word} early with 15 days' written notice by email (1 day during the training phase). Only the CEO can shorten or waive notice, in writing.${unpaid ? "" : " The Company may pay the stipend in lieu of notice."}`,
    unpaid ? "Before your last working day you submit a complete handover, return all Company assets and move all files to the Atraski Drive; this is signed off in Atraski People. Your internship completion certificate is issued once the handover is signed off (ATR-HR-10)." : `Before your last working day you submit a complete handover, return all Company assets and move all files to the Atraski Drive; this is signed off in Atraski People. Unserved notice is recovered at (monthly gross ÷ 30) for each day. Your full-and-final settlement is paid within 45–60 days of your last working day, after the No Dues Certificate. Your relieving letter${emp ? " and experience certificate are" : " and completion certificate are"} issued with it (ATR-HR-10).`,
    `The Company may end the ${word} without notice for serious misconduct (such as fraud, harassment, leaking confidential information, or 3 working days of absence without contact), established through the process in ATR-HR-11.`);
  sec(12, "Conduct",
    "You will follow the Code of Conduct (ATR-HR-11) and the Prevention of Sexual Harassment policy (ATR-HR-12). Atraski is an equal opportunity organisation and does not discriminate on the basis of gender, caste, religion, age, disability, sexual orientation or background.");
  sec(13, "General",
    `${policies} By accepting this letter you agree that the Company may hold and process your personal data for managing your ${word} and meeting legal requirements. This letter is governed by the laws of India, and the courts of Delhi have jurisdiction.`);
  return S;
}

export function build(kind: string, p: Person, s: Signer, f: F, ref: string, date: string): Letter {
  const L = (k: string, blocks: Block[]): Letter => ({ kind: k, title: TITLE[k], blocks });
  switch (kind) {
    case "APT": case "INT": case "TRN": {
      const k = p.etype === "intern" ? "INT" : p.etype === "trainee" ? "TRN" : "APT";
      const role = f.role || p.role, word = k === "APT" ? "Appointment" : k === "INT" ? "Internship" : "Traineeship";
      return L(k, [conf, head(ref, date), { t: "p", text: `To,\n${p.name}${p.address ? "\n" + p.address : ""}` }, { t: "title", text: TITLE[k].toUpperCase() },
        { t: "p", text: `Subject: ${word} | ${role} | ${co(p)}` },
        { t: "p", text: `Dear ${first(p)},` },
        { t: "p", text: `Congratulations! We are thrilled to welcome you to the Atraski team. Following your interviews and the Letter of Intent you accepted, we are pleased to ${k === "APT" ? "appoint you" : "engage you"} as ${role} on the terms below.` },
        { t: "kv", rows: [["Name", p.name], ["Employee code", p.code || "—"], ["Designation", role], ["Department", f.dept || p.dept || "—"], ["Company", co(p)],
          ["Date of joining", longDate(f.join || p.join || "")], ["Place of posting", f.location || p.location || "—"], ["Category", k === "INT" && isUnpaid(p, f) ? "Intern (unpaid)" : ETYPE[p.etype || "employee"]]] },
        ...engagement(k, p, f), ...special(f),
        { t: "p", text: `Please read this letter carefully and accept it in Atraski People to confirm the terms. We look forward to building, creating and scaling meaningful work together.` },
        ...signOff(s)]);
    }
    case "CNF": return L("CNF", [conf, head(ref, date), toEmp(p), { t: "title", text: "CONFIRMATION OF EMPLOYMENT" }, { t: "p", text: `Dear ${first(p)},` },
      { t: "p", text: `Congratulations! Following the review of your performance during probation, we are pleased to confirm your employment as ${where(p)} with effect from ${longDate(f.effective || date)}.` },
      { t: "h", text: "What changes on confirmation" },
      { t: "kv", rows: [["Notice period", "30 days, from either side, in writing"], ["Casual / sick leave", "12 days a year (ATR-HR-03)"], ["Earned leave", "15 days a year once you complete 12 months of service"],
        ["Work from home", "1 day a month; can be combined quarterly or half-yearly (ATR-HR-04)"], ["Appraisal", "Once a year, on the 70:30 model, from your confirmation date (ATR-HR-05)"]] },
      { t: "p", text: "All other terms of your appointment letter remain unchanged." },
      ...special(f), { t: "p", text: "Thank you for your contribution so far. We look forward to your continued growth with Atraski." }, ...signOff(s)]);
    case "EXT": return L("EXT", [conf, head(ref, date), toEmp(p), { t: "title", text: "EXTENSION OF PROBATION" }, { t: "p", text: `Dear ${first(p)},` },
      { t: "p", text: `Following your probation review, your probation as ${p.role} is extended until ${longDate(f.until)}. Under ATR-HR-01, probation can be extended only once, by up to 3 months.` },
      { t: "h", text: "Reasons and goals for the extended period" }, { t: "p", text: f.reason || "—" }, ...special(f),
      { t: "p", text: `Your reporting manager will review your progress against these goals before ${longDate(f.until)}, and you will receive a confirmation or separation letter on or before that date. Your notice period stays at 15 days until you are confirmed. All other terms of your appointment letter remain unchanged.` },
      ...signOff(s)]);
    case "INC": return L("INC", [conf, head(ref, date), toEmp(p), { t: "title", text: "SALARY REVISION LETTER" }, { t: "p", text: `Dear ${first(p)},` },
      { t: "p", text: `In recognition of your performance and contribution, we are pleased to revise your fixed gross salary to ${rupees(Number(f.newCtc) || 0)} a month with effect from ${longDate(f.effective)}.` },
      { t: "kv", rows: [["Previous gross (monthly)", inr(Number(f.oldCtc) || p.ctc || 0)], ["Revised gross (monthly)", inr(f.newCtc)], ["Revised gross (yearly)", inr((Number(f.newCtc) || 0) * 12)]] },
      { t: "h", text: "Revised break-up" }, { t: "kv", rows: salRows(Number(f.newCtc) || 0, {}) },
      { t: "p", text: TAX },
      ...special(f), { t: "p", text: "All other terms of your employment remain unchanged. This letter is confidential; please do not discuss your compensation with colleagues (ATR-HR-06)." }, ...signOff(s)]);
    case "PRO": return L("PRO", [conf, head(ref, date), toEmp(p), { t: "title", text: f.promotion === false ? "ROLE CHANGE LETTER" : "PROMOTION LETTER" }, { t: "p", text: `Dear ${first(p)},` },
      { t: "p", text: f.promotion === false ? `We are writing to confirm a change in your role with effect from ${longDate(f.effective)}.` : `Congratulations! We are pleased to promote you with effect from ${longDate(f.effective)}, in recognition of your performance and the responsibility you have shown.` },
      { t: "kv", rows: [["Previous designation", p.role], ["New designation", f.newRole || "—"], ["Department", f.newDept || p.dept || "—"], ["Reporting manager", f.newManager || p.manager || "—"],
        ...(f.newCtc ? [["Revised gross (monthly)", inr(f.newCtc)] as [string, string]] : [])] },
      ...special(f), { t: "p", text: "All other terms of your employment remain unchanged. We wish you continued success in your new role." }, ...signOff(s)]);
    case "SAL": case "EMP": {
      const k = f.showSalary ? "SAL" : "EMP";
      return L(k, [head(ref, date), { t: "p", text: f.addressedTo ? `To,\n${f.addressedTo}` : "To Whom It May Concern," }, { t: "title", text: TITLE[k].toUpperCase() },
        { t: "p", text: `This is to certify that ${p.name} (Employee Code: ${p.code || "—"}) has been working with ${co(p)} since ${longDate(p.join || "")} and is presently employed as ${where(p)}${p.location ? ", " + p.location : ""}.` },
        ...(f.showSalary ? [{ t: "h", text: "Current salary" } as Block, { t: "kv", rows: salRows(p.ctc || 0, p) } as Block] : []), ...special(f),
        { t: "p", text: `This certificate is issued at the employee's request${f.purpose ? " for " + f.purpose : ""}, and carries no liability on the part of the company.` }, ...signOff(s)]);
    }
    case "ADR": return L("ADR", [head(ref, date), { t: "p", text: f.addressedTo ? `To,\n${f.addressedTo}` : "To Whom It May Concern," }, { t: "title", text: "ADDRESS PROOF LETTER" },
      { t: "p", text: `This is to certify that ${p.name} (Employee Code: ${p.code || "—"}) is employed with ${co(p)} as ${where(p)} since ${longDate(p.join || "")}.` },
      { t: "p", text: `As per our records, ${first(p)}'s current residential address is:\n${f.address || p.address || "—"}` }, ...special(f),
      { t: "p", text: `This letter is issued at the employee's request${f.purpose ? " for " + f.purpose : ""}, and carries no liability on the part of the company.` }, ...signOff(s)]);
    case "NOC": return L("NOC", [head(ref, date), { t: "p", text: f.addressedTo ? `To,\n${f.addressedTo}` : "To Whom It May Concern," }, { t: "title", text: "NO OBJECTION CERTIFICATE" },
      { t: "p", text: `This is to certify that ${p.name} (Employee Code: ${p.code || "—"}) is employed with ${co(p)} as ${where(p)} since ${longDate(p.join || "")}.` },
      { t: "p", text: `The company has no objection to ${first(p)} ${f.purpose || "—"}.` }, ...special(f),
      { t: "p", text: "This certificate does not change any term of their employment, including the confidentiality and exclusive-engagement terms, and is issued at their request." }, ...signOff(s)]);
    case "WRN": return L("WRN", [conf, head(ref, date), toEmp(p), { t: "title", text: f.final ? "FINAL WRITTEN WARNING" : "WRITTEN WARNING" }, { t: "p", text: `Subject: ${f.subject || "—"}` }, { t: "p", text: `Dear ${first(p)},` },
      { t: "p", text: "This letter is a formal written warning under the Code of Conduct (ATR-HR-11) about the matter below, which is not in line with the standards expected of you under your appointment letter and the Company's policies." },
      { t: "h", text: "What happened" }, { t: "p", text: f.details || "—" }, { t: "h", text: "What we expect from now on" }, { t: "p", text: f.expect || "—" }, ...special(f),
      { t: "p", text: `If you wish to explain your side, please reply in writing by ${longDate(f.respondBy || addWorkDays(date, 3))}. This warning stays on your record for 12 months. A repeat may lead to further action under ATR-HR-11, up to and including termination. You may appeal this decision once, in writing to the CEO, within 7 days.` },
      ...signOff(s)]);
    case "SCN": return L("SCN", [conf, head(ref, date), toEmp(p), { t: "title", text: "SHOW CAUSE NOTICE" }, { t: "p", text: `Subject: ${f.subject || "—"}` }, { t: "p", text: `Dear ${first(p)},` },
      { t: "p", text: "It has been reported to the management that:" }, { t: "p", text: f.details || "—" },
      { t: "p", text: "If established, this would be a breach of your terms of employment and the Code of Conduct (ATR-HR-11)." }, ...special(f),
      { t: "p", text: `You are asked to explain in writing, by ${longDate(f.respondBy || addWorkDays(date, 3))} (3 working days), why disciplinary action should not be taken. For a serious matter, a person not involved will hold a short inquiry where you can present your side. If no reply is received by that date, the management will decide on the facts available.` },
      ...signOff(s)]);
    case "TRM": return L("TRM", [conf, head(ref, date), toEmp(p), { t: "title", text: "TERMINATION OF EMPLOYMENT" }, { t: "p", text: `Dear ${first(p)},` },
      { t: "p", text: `This is to inform you that your employment with ${co(p)} as ${p.role} ends with effect from ${longDate(f.lastDay)}.` },
      { t: "h", text: "Reason" }, { t: "p", text: f.reason || "—" }, { t: "h", text: "Notice" }, { t: "p", text: f.noticeTerms || "—" }, ...special(f),
      { t: "p", text: "Please complete your handover, return all Company assets and move all files to the Atraski Drive before your last day. Your full-and-final settlement, including salary for the days worked and any pay in lieu of notice, is paid within 45–60 days of your last day, after the No Dues Certificate (ATR-HR-10). Your confidentiality obligations and the 12-month non-solicitation continue after employment." },
      { t: "p", text: "You may appeal this decision once, in writing to the CEO, within 7 days." },
      ...signOff(s)]);
    case "RSA": return L("RSA", [conf, head(ref, date), toEmp(p), { t: "title", text: "ACCEPTANCE OF RESIGNATION" }, { t: "p", text: `Dear ${first(p)},` },
      { t: "p", text: `We acknowledge and accept your resignation dated ${longDate(f.resignedOn)}. Your last working day with ${co(p)} will be ${longDate(f.lwd)}.` }, ...special(f),
      { t: "h", text: "During your notice period" },
      { t: "p", text: "Please serve your notice working normally and on site as usual; paid leave is not taken during notice. Submit your handover in Atraski People at least 5 working days before your last working day: every task with its status, client contacts and logins, all files moved to the Atraski Drive, and all Company assets returned. Your last working day moves if the handover is incomplete (ATR-HR-10)." },
      { t: "p", text: "Your full-and-final settlement is paid within 45–60 days of your last working day, after the No Dues Certificate. Your relieving letter and experience certificate are issued with it." },
      { t: "p", text: "Thank you for your contribution to Atraski. We wish you the very best." }, ...signOff(s)]);
    case "NDC": return L("NDC", [head(ref, date), { t: "title", text: "NO DUES CERTIFICATE" },
      { t: "kv", rows: [["Employee", `${p.name} (${p.code || "—"})`], ["Designation", p.role], ["Department", p.dept || "—"], ["Last working day", longDate(f.lwd)]] },
      ...(Array.isArray(f.signoffs) && f.signoffs.length ? [{ t: "h", text: "Handover sign-offs" } as Block, { t: "kv", rows: f.signoffs } as Block] : []), ...special(f),
      { t: "p", text: "All handover items under ATR-HR-10 (handover note, account walkthroughs, files moved to the Atraski Drive, Company assets, and advances and claims) have been signed off. The employee has no outstanding dues other than those listed in the full-and-final settlement statement." }, ...signOff(s)]);
    case "RL": return L("RL", [head(ref, date), { t: "p", text: "To Whom It May Concern," }, { t: "title", text: "RELIEVING LETTER" }, { t: "p", text: `Subject: Relieving Letter | ${p.name} | ${p.role}` },
      { t: "p", text: `This is to certify that ${p.name} (Employee Code: ${p.code || "—"}) was employed with ${co(p)} as ${where(p)} from ${longDate(p.join || "")} to ${longDate(f.lwd)}.` },
      { t: "p", text: `${first(p)} has been relieved of their duties with effect from ${longDate(f.lwd)}, after completing the handover and the full-and-final settlement, and has no dues pending with the company.` }, ...special(f),
      { t: "p", text: "We thank them for their contribution and wish them the very best in all future endeavours." }, { t: "note", text: "Confidentiality obligations and the 12-month non-solicitation under the appointment letter continue after employment." }, ...signOff(s)]);
    case "EXP": return L("EXP", [head(ref, date), { t: "title", text: "EXPERIENCE CERTIFICATE" }, { t: "p", text: "To Whom It May Concern," },
      { t: "p", text: `This is to certify that ${p.name} (Employee Code: ${p.code || "—"}) worked with ${co(p)} as ${where(p)} from ${longDate(p.join || "")} to ${longDate(f.lwd)}.` },
      { t: "p", text: f.conduct || `During their tenure, ${first(p)} was a committed member of the team, and we appreciate their contribution to Atraski.` }, ...special(f),
      { t: "p", text: "This certificate is issued on request for employment verification." }, ...signOff(s)]);
    case "ICC": return L("ICC", [head(ref, date), { t: "title", text: "INTERNSHIP COMPLETION CERTIFICATE" }, { t: "p", text: "To Whom It May Concern," },
      { t: "p", text: `This is to certify that ${p.name} completed an internship with ${co(p)} as ${where(p)} from ${longDate(f.from || p.join || "")} to ${longDate(f.to || date)}.` },
      { t: "p", text: f.note || `During the internship, ${first(p)} worked on live projects with our team and showed sincerity and a willingness to learn.` }, ...special(f),
      { t: "p", text: "We wish them every success in their future endeavours." }, ...signOff(s)]);
  }
  throw new Error("Unknown letter type.");
}
