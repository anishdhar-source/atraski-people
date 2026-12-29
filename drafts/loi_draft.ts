// DRAFT for approval: revised Letter of Intent. Not deployed. Lives in the drive function's letters.ts once approved.
import type { Block, Letter, Person, Signer } from "../supabase/functions/letterdesk/templates.ts";
import { longDate, inr, words, split } from "../supabase/functions/letterdesk/templates.ts";

export function letterLOI(p: Person & { workMode?: string }, s: Signer, o: { ref: string; date: string; acceptBy: string; docsDays?: number }): Letter {
  const emp = !p.etype || p.etype === "employee", g = Math.round(p.ctc || 0), sp = split(g, p);
  const row = (k: string, v: number): [string, string] => [k, `${inr(v)} a month  ·  ${inr(v * 12)} a year`];
  const blocks: Block[] = [
    { t: "note", text: "CONFIDENTIAL" },
    { t: "p", text: `Date: ${longDate(o.date)}\nRef No: ${o.ref}` },
    { t: "p", text: `To,\n${p.name}${p.address ? "\n" + p.address : ""}` },
    { t: "title", text: "LETTER OF INTENT" },
    { t: "p", text: `Subject: Letter of Intent | ${p.role} | ${p.company || "Atraski India"}` },
    { t: "p", text: `Dear ${p.name.split(" ")[0]},` },
    { t: "p", text: `We are excited to express our intent to welcome you to ${p.company || "Atraski India"} as ${p.role}${p.dept ? " in " + p.dept : ""}. We believe you will be a valuable addition to our growing creative ecosystem.` },
    { t: "p", text: `You will report to ${p.manager || "your reporting manager"}${p.managerRole ? ", " + p.managerRole : ""}, with a proposed joining date of ${longDate(p.join || "")} at our ${p.location || "office"}${p.workMode && p.workMode !== "Work from office" ? " (" + p.workMode + ")" : ""}.` },
    emp ? { t: "p", text: `Your fixed gross salary will be ${inr(g * 12)} a year (Rupees ${words(g * 12)} only), which is ${inr(g)} a month. The break-up is below.` }
        : { t: "p", text: `Your stipend will be ${inr(g)} a month (Rupees ${words(g)} only), inclusive of all allowances, for a ${p.tenure || 3}-month ${p.etype === "intern" ? "internship" : "traineeship"}.` },
    ...(emp ? [{ t: "h", text: "Salary break-up" } as Block, { t: "kv", rows: [row("Basic", sp.basic), row("HRA", sp.hra), row("Conveyance", sp.conveyance), row("Other allowances", sp.other), row("Fixed gross salary", g)] } as Block] : []),
    { t: "p", text: "All payments are subject to Income Tax (TDS) and the other deductions the law requires." },
    { t: "h", text: "Before you join" },
    { t: "p", text: `1. Confirm your intent to join in Atraski People by ${longDate(o.acceptBy)}.\n2. Upload your documents in Atraski People within ${o.docsDays || 3} working days, for the background and reference checks.\n3. This intent is subject to those checks and to final management approval.` },
    { t: "h", text: "Your first weeks" },
    { t: "p", text: `Your first 14 days are an in-person Training & Assessment Phase, with no leave or work from home in that period${emp ? ", followed by 6 months of probation" : ""} (ATR-HR-01). Your ${emp ? "appointment" : p.etype === "intern" ? "internship" : "traineeship"} letter, with the complete terms, is issued in Atraski People within 7 days of your joining.` },
    { t: "note", text: "This Letter of Intent reflects our mutual understanding and is not a binding employment contract." },
    { t: "p", text: "We look forward to building, creating and scaling meaningful work together." },
    { t: "p", text: "Yours sincerely," }, { t: "p", text: `${s.name}\n${s.title} | Atraski India` },
  ];
  return { kind: "LOI", title: "Letter of Intent", blocks };
}
