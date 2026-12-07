const byId = id => document.getElementById(id);
const form = byId('filters');
const { service, from, to } = form.elements;
const report = byId('report');
const status = byId('status');
const retry = byId('retry');
const integer = new Intl.NumberFormat('en-US');
const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 2, minimumFractionDigits: 2 });
const tick = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 });
const shortDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

const number = value => integer.format(value);
const rate = value => value === null ? '—' : percent.format(value);
const day = value => shortDate.format(new Date(value));
const dateRange = (start, end) => start === end ? fullDate.format(new Date(start)) :
  `${day(start)} – ${fullDate.format(new Date(end))}`;

let bounds;
let activeRequest;
let lastQuery = new URLSearchParams();

function fill(id, value) {
  byId(id).textContent = value;
}

function renderTrend(data) {
  const { daily, filters, bounds: coverage } = data;
  let peak = null;
  for (const point of daily) {
    if (point.errorRate !== null && (peak === null || point.errorRate > peak.errorRate)) peak = point;
  }
  const ceiling = Math.max(.01, Math.ceil((peak?.errorRate ?? 0) * 100) / 100);
  const bars = byId('chart-bars');
  bars.style.setProperty('--days', daily.length);
  bars.replaceChildren(...daily.map(point => {
    const bar = document.createElement('span');
    bar.className = 'bar';
    bar.classList.toggle('selected', point.date >= filters.from && point.date <= filters.to);
    bar.classList.toggle('missing', point.errorRate === null);
    bar.style.setProperty('--height', `${(point.errorRate ?? 0) / ceiling * 100}%`);
    bar.title = `${day(point.date)} · ${point.errorRate === null ? 'Rate unavailable' : rate(point.errorRate)}`;
    return bar;
  }));
  byId('chart-axis').replaceChildren(...[ceiling, ceiling / 2, 0].map(value => {
    const label = document.createElement('span');
    label.textContent = tick.format(value);
    return label;
  }));
  byId('chart-dates').replaceChildren(...[daily[0], daily[Math.floor(daily.length / 2)], daily.at(-1)].map(point => {
    const label = document.createElement('span');
    label.textContent = day(point.date);
    return label;
  }));
  fill('trend-scope', `${filters.service || 'All services'} · ${dateRange(coverage.first, coverage.last)}`);
  fill('trend-summary', daily.map(point => `${day(point.date)}, ${point.errorRate === null ? 'rate unavailable' : rate(point.errorRate)}`).join('. '));
  return peak;
}

function render(data) {
  if (!bounds) {
    bounds = data.bounds;
    fill('coverage', dateRange(bounds.first, bounds.last));
    service.append(...data.services.map(name => new Option(name, name)));
    for (const input of [from, to]) {
      input.min = bounds.first;
      input.max = bounds.last;
      input.value = bounds.last;
    }
    for (const control of form.elements) control.disabled = false;
  }

  const { filters, rows, summary } = data;
  const peak = renderTrend(data);
  const outlier = filters.service ? peak : summary.highestErrorRate;
  fill('attention-heading', filters.service ? 'Peak daily error rate in dataset' : 'Highest service error rate in report');
  fill('attention-rate', outlier ? rate(outlier.errorRate) : '—');
  fill('attention-service', outlier ? (filters.service ? day(outlier.date) : outlier.service) : 'No errors reported');
  fill('attention-detail', outlier ? `${number(outlier.errors)} errors in ${number(outlier.requests)} requests` : '');

  fill('requests', number(summary.requests));
  fill('requests-note', `${number(rows.length)} observation${rows.length === 1 ? '' : 's'}`);
  fill('errors', rate(summary.errorRate));
  fill('errors-note', `${number(summary.errors)} errors across those requests`);
  fill('latency', summary.slowest ? `${number(summary.slowest.p95_ms)} ms` : '—');
  fill('latency-note', summary.slowest ? `${summary.slowest.service} · ${day(summary.slowest.date)}` : 'No latency reported');

  const fragment = document.createDocumentFragment();
  for (const row of rows) {
    const tr = document.createElement('tr');
    const values = [
      day(row.date), row.service, row.region, number(row.requests), number(row.errors),
      rate(row.requests ? row.errors / row.requests : null),
      row.p95_ms === null ? 'Unavailable' : `${number(row.p95_ms)} ms`,
    ];
    for (const [index, value] of values.entries()) {
      const cell = document.createElement(index === 1 ? 'th' : 'td');
      if (index === 1) cell.scope = 'row';
      cell.textContent = value;
      tr.append(cell);
    }
    fragment.append(tr);
  }
  byId('rows').replaceChildren(fragment);
  byId('empty').hidden = rows.length > 0;
  byId('table-scroll').hidden = rows.length === 0;
  fill('breakdown-scope', `${dateRange(filters.from, filters.to)} · ${filters.service || 'All services'}`);
  report.hidden = false;
}

async function load(query = new URLSearchParams()) {
  activeRequest?.abort();
  const controller = new AbortController();
  activeRequest = controller;
  lastQuery = query;
  status.textContent = 'Loading service data…';
  status.classList.remove('sr-only');
  retry.hidden = true;
  try {
    const response = await fetch(`/api/usage?${query}`, { signal: controller.signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? 'Could not load the report.');
    if (controller.signal.aborted) return;
    render(data);
    status.classList.add('sr-only');
    status.textContent = `Showing ${data.rows.length} observations for ${data.filters.service || 'all services'}, ${dateRange(data.filters.from, data.filters.to)}.`;
  } catch (error) {
    if (controller.signal.aborted) return;
    status.textContent = error instanceof TypeError ? 'Could not reach the server.' : error.message;
    retry.hidden = false;
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  if (from.value > to.value) {
    to.setCustomValidity('Choose an end date on or after the start date.');
    to.reportValidity();
    return;
  }
  load(new URLSearchParams(new FormData(form)));
});

for (const input of [from, to]) input.addEventListener('input', () => to.setCustomValidity(''));

byId('reset').addEventListener('click', () => {
  service.value = '';
  from.value = bounds.last;
  to.value = bounds.last;
  to.setCustomValidity('');
  load();
});

retry.addEventListener('click', () => load(lastQuery));
load();
