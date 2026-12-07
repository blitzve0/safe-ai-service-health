export function isDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

export function prepareUsage(raw) {
  const seen = new Set();
  const rows = [];
  let duplicates = 0;

  for (const row of raw) {
    const { date, service, region, requests, errors, p95_ms, cost_usd } = row;
    const key = JSON.stringify([date, service, region, requests, errors, p95_ms, cost_usd]);
    if (seen.has(key)) {
      duplicates++;
      continue;
    }
    seen.add(key);
    rows.push({ date, service: service.trim().toLowerCase(), region, requests, errors, p95_ms });
  }

  rows.sort((a, b) => b.date.localeCompare(a.date) || a.service.localeCompare(b.service) || a.region.localeCompare(b.region));
  return {
    rows,
    duplicates,
    days: [...new Set(rows.map(row => row.date))].reverse(),
    services: [...new Set(rows.map(row => row.service))].sort(),
    first: rows.at(-1).date,
    last: rows[0].date,
  };
}

function totals(rows) {
  const { requests, errors } = rows.reduce((total, row) => ({
    requests: total.requests + row.requests,
    errors: total.errors + row.errors,
  }), { requests: 0, errors: 0 });
  return { requests, errors, errorRate: requests ? errors / requests : null };
}

export function usageReport(data, { service = '', from = data.last, to = from } = {}) {
  const history = service ? data.rows.filter(row => row.service === service) : data.rows;
  const rows = history.filter(row => row.date >= from && row.date <= to);
  const byDay = Map.groupBy(history, row => row.date);
  const daily = data.days.map(date => ({ date, ...totals(byDay.get(date) ?? []) }));
  const summary = totals(rows);
  let slowest = null;
  for (const row of rows) {
    if (row.p95_ms !== null && (slowest === null || row.p95_ms > slowest.p95_ms)) slowest = row;
  }
  const byService = Map.groupBy(rows, row => row.service);
  const rates = [...byService].map(([name, observations]) => ({ service: name, ...totals(observations) }));
  const highestErrorRate = rates.filter(item => item.errorRate > 0).sort((a, b) => b.errorRate - a.errorRate)[0] ?? null;

  return {
    bounds: { first: data.first, last: data.last },
    services: data.services,
    filters: { service, from, to },
    summary: { ...summary, slowest, highestErrorRate },
    daily,
    rows,
  };
}
