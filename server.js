import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { isDate, prepareUsage, usageReport } from './usage.js';

const data = prepareUsage(JSON.parse(readFileSync(new URL('./data/service-usage.json', import.meta.url), 'utf8')));
const staticFiles = new Map(Object.entries({
  '/': ['index.html', 'text/html'],
  '/styles.css': ['styles.css', 'text/css'],
  '/dashboard.js': ['dashboard.js', 'text/javascript'],
}).map(([route, [file, type]]) => [
  route,
  { body: readFileSync(new URL(`./public/${file}`, import.meta.url)), type },
]));

function json(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

createServer((request, response) => {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    return json(response, 405, { error: 'Use GET for this resource.' });
  }

  const { pathname, searchParams } = new URL(request.url, 'http://localhost');
  if (pathname === '/api/usage') {
    const service = searchParams.get('service') ?? '';
    const from = searchParams.get('from') ?? data.last;
    const to = searchParams.get('to') ?? from;

    if (service && !data.services.includes(service)) {
      return json(response, 400, { error: 'Choose a service from the dashboard list.' });
    }
    if (!isDate(from) || !isDate(to) || from > to || from < data.first || to > data.last) {
      return json(response, 400, { error: `Choose a valid date range between ${data.first} and ${data.last}.` });
    }
    return json(response, 200, usageReport(data, { service, from, to }));
  }

  const file = staticFiles.get(pathname);
  if (!file) return json(response, 404, { error: 'Page not found.' });
  response.writeHead(200, { 'Content-Type': `${file.type}; charset=utf-8` });
  response.end(file.body);
}).listen(Number(process.env.PORT ?? 3000), process.env.HOST ?? '127.0.0.1', function () {
  const { address, port } = this.address();
  console.log(`Service health is running at http://${address}:${port}`);
});
