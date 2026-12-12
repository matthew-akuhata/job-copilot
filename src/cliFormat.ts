import type { Application, FitReport } from "./schemas.js";

/** One thread per company and role, e.g. "acme-pty-ltd--senior-backend-engineer". */
export function threadIdFor(company: string, role: string): string {
  const slug = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  const id = `${slug(company)}--${slug(role)}`;
  if (id === "--") throw new Error("Company and role can't both be empty.");
  return id;
}

export function formatProposal(app: Partial<Application>): string {
  const lines = [
    `  company:   ${app.company ?? "?"}`,
    `  role:      ${app.role ?? "?"}`,
    `  status:    ${app.status ?? "drafted"}`,
    `  fit score: ${app.fitScore ?? "-"}`,
  ];
  if (app.url) lines.push(`  url:       ${app.url}`);
  if (app.notes) lines.push(`  notes:     ${app.notes}`);
  return lines.join("\n");
}

export function formatReport(report: FitReport, citationIssues: string[] = []): string {
  const out: string[] = [];
  out.push(`\n${report.role} at ${report.company}: fit ${report.fitScore}/5`);
  out.push(report.summary);
  if (report.matched.length) {
    out.push("\nMatched:");
    for (const m of report.matched) out.push(`  - ${m.requirement} [${m.experienceIds.join(", ")}]`);
  }
  if (report.gaps.length) {
    out.push("\nGaps:");
    for (const g of report.gaps) out.push(`  - ${g}`);
  }
  report.answers.forEach((a, i) => {
    out.push(`\nQ${i + 1}. ${a.question}`);
    out.push(a.answer);
    out.push(`   cites: ${a.citedIds.join(", ") || "(none)"} · ${a.answer.split(/\s+/).filter(Boolean).length} words`);
  });
  if (report.coverLetter) {
    const letter = report.coverLetter.paragraphs;
    const n = letter.map((p) => p.text).join(" ").split(/\s+/).filter(Boolean).length;
    out.push(`\nCover letter (${n} words):\n`);
    for (const p of letter) {
      out.push(p.text);
      if (p.citedIds.length) out.push(`   cites: ${p.citedIds.join(", ")}`);
      out.push("");
    }
  }
  if (citationIssues.length) {
    out.push("\nUNVERIFIED: the citation check failed after a retry. Check these before using the answers:");
    for (const issue of citationIssues) out.push(`  - ${issue}`);
  }
  return out.join("\n");
}
