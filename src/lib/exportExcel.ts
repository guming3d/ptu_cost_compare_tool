import {
  getUiText,
  localizeCommitment,
  localizeDeployment,
  localizeExplanationText,
} from "../i18n";
import type { Language } from "../i18n";
import type { ComparisonResult } from "../types";

function escapeHtml(value: string | number): string {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function exportResultsToExcel(
  results: ComparisonResult[],
  language: Language,
): void {
  const text = getUiText(language).export;
  const hasContextInputs = results.some((result) => result.contextMode !== undefined);
  const headers = [
    text.modelName,
    text.provider,
    text.inputTokens,
    text.imageTokens,
    text.cacheHitRate,
    text.outputTokens,
    text.rpm,
    text.commitment,
    text.deployment,
    text.requiredPtus,
    text.deployedPtus,
    text.utilization,
    text.paygoCost,
    text.paygoScope,
    text.ptuCost,
    text.efficiency,
    text.savings,
    ...(hasContextInputs ? [text.contextMode, text.cacheWriteTokens, text.cacheWrite12hTokens] : []),
  ];

  const rows = results.map((result) => [
    result.modelName,
    result.provider,
    result.inputTextTokens,
    result.inputImageTokens,
    result.cacheHitRate,
    result.outputTokens,
    result.rpm,
    localizeCommitment(result.commitmentType, language),
    localizeDeployment(result.deploymentType, language),
    result.requiredPtus,
    result.deployedPtus,
    result.ptuUtilization,
    result.paygoCost ?? "N/A",
    result.paygoPricingScope ?? "",
    result.ptuCost,
    result.tpmPerDollar,
    result.costSavingPercentage ?? "N/A",
    ...(hasContextInputs ? [
      result.contextMode ? localizeExplanationText(result.contextMode, language) : "",
      result.cacheWriteTokens ?? "",
      result.cacheWrite12hTokens ?? "",
    ] : []),
  ]);

  const table = `
    <table>
      <thead><tr>${headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}</tr></thead>
      <tbody>
        ${rows
          .map(
            (row) =>
              `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`,
          )
          .join("")}
      </tbody>
    </table>
  `;
  const workbook = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:x="urn:schemas-microsoft-com:office:excel">
      <head><meta charset="UTF-8"></head>
      <body>${table}</body>
    </html>
  `;
  const blob = new Blob([workbook], {
    type: "application/vnd.ms-excel;charset=utf-8",
  });
  const link = document.createElement("a");
  const timestamp = new Date().toISOString().slice(0, 16).replaceAll(":", "-");

  link.href = URL.createObjectURL(blob);
  link.download = `ptu-cost-compare-${timestamp}.xls`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}
