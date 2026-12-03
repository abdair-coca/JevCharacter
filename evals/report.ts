import { verdict, type Metric } from "./score.ts";

const format = (metric: Metric, value: number | null) =>
  value === null ? "—" : metric.unit === "%" ? `${value} %` : metric.unit === "ms" ? `${Math.round(value)} ms` : String(value);

const targetText = (metric: Metric) =>
  metric.target ? `${{ ">=": "≥", "<=": "≤", "==": "=" }[metric.target.op]} ${format(metric, metric.target.value)}` : "—";

function difference(metric: Metric, previous: Metric | undefined) {
  if (metric.value === null || previous?.value === null || previous?.value === undefined) return "—";
  const delta = Math.round((metric.value - previous.value) * 10) / 10;
  if (delta === 0) return "=";
  const unit = metric.unit === "%" ? " pp" : metric.unit === "ms" ? " ms" : "";
  return `${delta > 0 ? "+" : ""}${delta}${unit}`;
}

/** The console table: each metric with its value, target, PASS/FAIL and the change since the previous run. */
export function reportTable(metrics: readonly Metric[], previous: readonly Metric[] = []) {
  const rows = metrics.map(metric => [
    metric.label,
    format(metric, metric.value),
    targetText(metric),
    verdict(metric) ?? "—",
    difference(metric, previous.find(item => item.id === metric.id)),
    String(metric.cases),
  ]);
  const header = ["Métrica", "Valor", "Meta", "Estado", "Δ anterior", "Casos"];
  const widths = header.map((title, column) => Math.max(title.length, ...rows.map(row => row[column].length)));
  const line = (cells: string[]) => cells.map((cell, column) => cell.padEnd(widths[column])).join(" │ ");
  return [line(header), widths.map(width => "─".repeat(width)).join("─┼─"), ...rows.map(line)].join("\n");
}

/** The cases that failed each metric, so a FAIL can be read case by case. */
export function failures(metrics: readonly Metric[]) {
  return metrics.filter(metric => metric.failed.length > 0).map(metric => `${metric.label}: ${metric.failed.join(", ")}`).join("\n");
}
