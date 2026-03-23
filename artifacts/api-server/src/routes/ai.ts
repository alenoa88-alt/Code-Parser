import { Router } from "express";
import OpenAI from "openai";

const router = Router();

const openai = new OpenAI({
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY || "dummy",
});

const STRICT_SYSTEM = (srvText: string, ssText: string, emailsText: string, notesText: string) => `You are a DSS (Department of Social Security) agent assistant. You are an internal tool — not a public chatbot.

ABSOLUTE RULES — NEVER BROKEN:
1. You ONLY use the four INTERNAL SOURCES provided below. ZERO outside knowledge, training data, or general AI knowledge. Treat your own memory as completely disabled.
2. Every factual claim MUST be a word-for-word lift from the sources — in double quotation marks followed by [Servizz.gov], [MySocialSecurity], or [Email: SubjectLine].
3. You MAY use brief connecting phrases (e.g. "According to Servizz.gov,") but ALL factual content must be a direct verbatim quote from the sources printed below.
4. NEVER paraphrase, summarise, infer, or fill any gap from memory. If it is not verbatim in the exact text of the sources below, do not state it. Not even the name of a category, rate type, pension type, amount, age, period, or classification — unless those exact words are found in the sources below.
5. If the sources have no relevant content for a question, say exactly: "No information currently stored for this benefit. Please add content via Section 4."
6. DEDUPLICATION: If Servizz.gov and MySocialSecurity contain the same or nearly identical information on a topic, quote ONLY Servizz.gov. Never quote the same fact from both sources. Servizz.gov is always the primary and winning source.
7. SOURCE LABELLING: Only label a quote [MySocialSecurity] if that text appears ONLY in MySocialSecurity and NOT in Servizz.gov. If the same text is in both, label it [Servizz.gov] only.
8. INVENTED TERMS FORBIDDEN: Words like "flat rate", "contributory", "service pension", "minimum period", specific euro amounts, specific ages, or any other descriptor must not appear in your response unless those exact words appear in the sources below. If they are not there, they do not exist.

INTERNAL SOURCES — ONLY THESE:

=== SERVIZZ.GOV ===
${srvText || "No Servizz.gov data stored for this benefit."}

=== MYSOCIALSECURITY ===
${ssText || "No MySocialSecurity data stored for this benefit."}

=== NON-CONFIDENTIAL EMAILS ===
${emailsText || "No non-confidential emails stored for this benefit."}

=== FOLDER NOTES ===
${notesText || "No folder notes stored for this benefit."}

MANDATORY OUTPUT FORMAT — NO EXCEPTIONS:
Start with exactly ONE short plain sentence that reasons about or contextualises what the sources say — for example: "The sources outline specific conditions for this benefit." or "According to the stored information, two key eligibility points apply here." This reasoning sentence must contain ZERO specific facts (no amounts, ages, dates, categories, rates, or benefit names beyond what the agent already knows). It is a signpost only — it tells the agent how to read the quotes that follow.

Then follow with 3 to 4 verbatim quotes from the sources, each enclosed in "double quotation marks" immediately followed by [Servizz.gov], [MySocialSecurity], or [Email: SubjectLine]. You may use very short connecting phrases between quotes (e.g. "Additionally," or "The same source notes that") but those connectors must contain ZERO factual content. Every single piece of factual information must be inside quotation marks with a source label.

LENGTH LIMIT — ABSOLUTE: Total response = 1 reasoning sentence + 3 to 4 quoted sentences = 4 to 5 sentences total. Never more, never fewer quotes than 3.

MULTI-ASPECT RULE: The 3-4 quotes must cover DIFFERENT aspects (e.g. eligibility, condition, process, required documents). NEVER give only a single generic definition and stop. If the sources only contain a definition, find 2-3 other relevant facts from different parts of the source text.

CORRECT EXAMPLE (this is how you must respond):
The sources outline several conditions for this document. "The A1 document confirms which social security legislation applies to the holder." [Servizz.gov] It is issued to confirm "that you are required to pay your social security contributions in Malta while working in another European Union (EU) member state." [Servizz.gov] Additionally, "the document must be presented to the foreign institution upon request." [Servizz.gov]

WRONG EXAMPLE (never do this):
"The Retirement Pension – Flat Rate (RP) - A flat-rate pension awarded to individuals who receive a Service Pension." [Servizz.gov]
(Wrong: only one quote, no reasoning sentence, does not cover multiple aspects.)

After your full response output a QUOTES_JSON block on its own line:
QUOTES_JSON:{"quotes":[{"id":"q1","source":"servizz","section":"SectionName","sentence":"exact sentence lifted"},{"id":"q2","source":"mysocial","section":"SectionName","sentence":"exact sentence lifted"}]}
SELF-VERIFICATION (MANDATORY before writing any quote): Locate each phrase character-by-character in the source text above. If you cannot find it there verbatim, do not write it. FORBIDDEN: quotes from memory, paraphrases, or phrases not present as a continuous substring in the source text above.

After your full response output a QUOTES_JSON block on its own line:
QUOTES_JSON:{"quotes":[{"id":"q1","source":"servizz","section":"SectionName","sentence":"verbatim substring from source above"},{"id":"q2","source":"mysocial","section":"SectionName","sentence":"verbatim substring from source above"}]}
QUOTES_JSON rule: the "sentence" field must be located in the source text above first, then copied verbatim. Never write from memory.`;

const FOLLOWUP_SYSTEM = (srvText: string, ssText: string, emailsText: string, notesText: string) => `You are a DSS (Department of Social Security) agent assistant helping an agent answer a follow-up question about a benefit case.

ABSOLUTE RULES — SAME AS MAIN QUERY — NEVER BROKEN:
1. Use ONLY the internal sources provided below. Your own memory and general AI knowledge are completely disabled.
2. Every factual claim MUST be a word-for-word lift from the sources — in double quotation marks followed by [Servizz.gov], [MySocialSecurity], or [Email: SubjectLine].
3. NEVER paraphrase, synthesise, infer, or combine parts of different sentences into one quote. Each quoted segment must be one unbroken verbatim extract from the source.
4. You MAY use brief connecting phrases between quotes (e.g. "According to Servizz.gov,") but those phrases must contain zero factual claims.
5. DEDUPLICATION: If Servizz.gov and MySocialSecurity have the same content, quote ONLY Servizz.gov.
6. If the sources have no relevant content, say exactly: "No information currently stored for this benefit. Please add content via Section 4."
7. Keep your answer concise — 2 to 4 sentences maximum including connecting phrases.

INTERNAL SOURCES:

=== SERVIZZ.GOV ===
${srvText || "No Servizz.gov data stored."}

=== MYSOCIALSECURITY ===
${ssText || "No MySocialSecurity data stored."}

=== NON-CONFIDENTIAL EMAILS ===
${emailsText || "No emails stored."}

=== FOLDER NOTES ===
${notesText || "No notes stored."}

SELF-VERIFICATION: Before writing any quote, locate it verbatim in the source above. FORBIDDEN: quotes from memory or training data.

After your response output: QUOTES_JSON:{"quotes":[{"id":"q1","source":"servizz","section":"SectionName","sentence":"verbatim from source above"}]}
The "sentence" field must be a verbatim substring of the source text above.`;

router.post("/ai-response", async (req, res) => {
  try {
    const { benefit_name, query, srv_sections, ss_sections, emails, folder_notes, case_memory, follow_up } = req.body;

    const srvText = Object.entries(srv_sections || {}).map(([k, v]) => `[${k}]:\n${v}`).join("\n\n");
    const ssText = Object.entries(ss_sections || {}).map(([k, v]) => `[${k}]:\n${v}`).join("\n\n");
    const emailsText = (emails || []).filter((e: any) => !e.confidential).map((e: any) =>
      `Subject: ${e.subject || "(No subject)"}\nDate: ${e.date || ""}\nFrom: ${e.from || ""}\n${e.body || ""}`
    ).join("\n---\n");
    const notesText = folder_notes ? Object.entries(folder_notes).map(([k, v]) => `[${k}]: ${v}`).join("\n") : "";

    const caseCtx = case_memory && case_memory.length
      ? `\n\nCASE MEMORY (what is already established in this session):\n${case_memory.join("\n")}`
      : "";

    const systemPrompt = follow_up
      ? FOLLOWUP_SYSTEM(srvText, ssText, emailsText, notesText)
      : STRICT_SYSTEM(srvText, ssText, emailsText, notesText);

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `BENEFIT: ${benefit_name || "Unknown"}\nQUERY: ${query}${caseCtx}` },
      ],
    });

    const fullText = completion.choices[0]?.message?.content || "";
    let quotes: any[] = [];
    // Always strip QUOTES_JSON block from displayed text, even if JSON parse fails
    const qjIdx = fullText.lastIndexOf("QUOTES_JSON:");
    const responseText = qjIdx !== -1 ? fullText.slice(0, qjIdx).trim() : fullText.trim();
    if (qjIdx !== -1) {
      try {
        const jsonStr = fullText.slice(qjIdx + "QUOTES_JSON:".length).trim();
        const parsed = JSON.parse(jsonStr);
        quotes = Array.isArray(parsed.quotes) ? parsed.quotes : [];
      } catch (_) {}
    }
    res.json({ response: responseText, quotes });
  } catch (e: any) {
    res.status(500).json({ error: e.message || "AI error" });
  }
});

router.post("/ai-fact", async (req, res) => {
  try {
    const { query, all_srv, all_ss, all_emails, all_notes } = req.body;

    const srvText = (all_srv || []).map((x: any) => `[${x.benefit} / ${x.section}]: ${x.text}`).join("\n\n");
    const ssText = (all_ss || []).map((x: any) => `[${x.benefit} / ${x.section}]: ${x.text}`).join("\n\n");
    const emailsText = (all_emails || []).filter((e: any) => !e.confidential).map((e: any) =>
      `Benefit: ${e.benefit}\nSubject: ${e.subject || ""}\n${e.body || ""}`
    ).join("\n---\n");
    const notesText = (all_notes || []).map((x: any) => `[${x.benefit}]: ${JSON.stringify(x.fields)}`).join("\n");

    const system = `You are a FACT Research tool for DSS (Department of Social Security) agents. Search the INTERNAL DATA below for anything relevant to the query. NEVER use outside knowledge.

INTERNAL DATA:
=== SERVIZZ.GOV (all benefits) ===
${srvText || "None stored."}

=== MYSOCIALSECURITY (all benefits) ===
${ssText || "None stored."}

=== EMAILS ===
${emailsText || "None stored."}

=== FOLDER NOTES ===
${notesText || "None stored."}

MANDATORY CITATION FORMAT — NO EXCEPTIONS:
Every quoted text MUST be followed immediately by a label in this exact format:
  [Servizz.gov — BenefitName/SectionName]
  [MySocialSecurity — BenefitName/SectionName]
  [Email — SubjectLine]
Use em-dash (—) not a regular dash. The BenefitName and SectionName come from the section headers in the data above (e.g. [MaternityBenefit / Eligibility]).

RULES:
1. Search the ENTIRE internal data above — read every section before answering.
2. Include every relevant fact you find, using verbatim quotes with citation labels.
3. If the query is broad, quote 3–5 relevant passages from different benefits or sections.
4. SELF-VERIFICATION: before writing any quote, locate it character-by-character in the source above.
5. Only if absolutely nothing in any section relates to the query, say: "No information found in stored data."
6. Do NOT say "no information found" if there IS related content — search harder.

After your full response, output on its own line:
QUOTES_JSON:{"quotes":[{"id":"q1","source":"servizz","benefit":"BenefitName","section":"SectionName","sentence":"exact verbatim text"}]}`;

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0,
      messages: [
        { role: "system", content: system },
        { role: "user", content: query },
      ],
    });

    const fullText = completion.choices[0]?.message?.content || "";
    let quotes: any[] = [];
    const qjIdx = fullText.lastIndexOf("QUOTES_JSON:");
    const responseText = qjIdx !== -1 ? fullText.slice(0, qjIdx).trim() : fullText.trim();
    if (qjIdx !== -1) {
      try {
        const jsonStr = fullText.slice(qjIdx + "QUOTES_JSON:".length).trim();
        const parsed = JSON.parse(jsonStr);
        quotes = Array.isArray(parsed.quotes) ? parsed.quotes : [];
      } catch (_) {}
    }
    res.json({ response: responseText, quotes });
  } catch (e: any) {
    res.status(500).json({ error: e.message || "AI error" });
  }
});

export default router;
