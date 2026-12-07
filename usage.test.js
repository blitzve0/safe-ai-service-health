import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { isDate, prepareUsage, usageReport } from './usage.js';

const raw = JSON.parse(readFileSync(new URL('./data/service-usage.json', import.meta.url), 'utf8'));
const data = prepareUsage(raw);

test('deduplicates exact observations and preserves traffic with missing latency', () => {
  assert.equal(data.duplicates, 1);
  assert.equal(data.rows.length, 240);
  assert.equal(data.services.length, 8);
  const paymentRows = usageReport(data, { service: 'payments-api', from: '2026-10-19' }).rows;
  assert.equal(paymentRows.length, 2);
  assert.ok(paymentRows.every(row => row.service === 'payments-api'));

  const gateway = usageReport(data, { service: 'web-gateway', from: '2026-10-19' });
  assert.equal(gateway.rows.length, 0);
  assert.equal(gateway.daily.length, 30);
  assert.equal(gateway.daily.find(point => point.date === '2026-10-19').errorRate, null);

  const missingLatency = usageReport(data, { service: 'auth-api', from: '2026-10-15' });
  assert.equal(missingLatency.rows.length, 1);
  assert.equal(missingLatency.summary.requests, 179434);
  assert.equal(missingLatency.summary.errors, 425);
  assert.equal(missingLatency.summary.slowest, null);
});

test('computes totals using summed requests and errors and filters inclusively', () => {
  const latest = usageReport(data);
  assert.equal(latest.rows.length, 8);
  assert.equal(latest.summary.requests, 1693167);
  assert.equal(latest.summary.errorRate, 12884 / 1693167);
  assert.equal(latest.summary.slowest.p95_ms, 1389);
  assert.equal(latest.summary.highestErrorRate.service, 'search');

  const search = usageReport(data, { service: 'search', from: '2026-10-29', to: '2026-10-30' });
  assert.deepEqual(search.rows.map(row => [row.service, row.date]), [
    ['search', '2026-10-30'],
    ['search', '2026-10-29'],
  ]);
  assert.equal(search.daily.length, 30);
  assert.equal(search.daily.at(-1).errorRate, 9911 / 276439);
  assert.equal(isDate('2026-10-32'), false);
});
