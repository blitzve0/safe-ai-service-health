# Service health

A daily briefing for an operations lead using SAFE AI’s October service-usage dataset. It opens on the latest day in the file. Filter by service and date range to see total requests, the share of requests that failed, the highest reported p95, and the observations behind those numbers. The trend shows the entire dataset for the selected service so that the report has historical context.

## Run locally

With Node.js 22 or newer, run `npm start` from this folder and open [localhost:3000](http://127.0.0.1:3000). The app has no dependencies to install. Set `PORT` to use another port, or set `HOST=0.0.0.0` for a hosting service that requires a publicly bound interface. Run `npm test` to check the data handling.

## API and data

`GET /api/usage` serves the latest day. Pass a service and an inclusive date range with `?service=search&from=2026-10-23&to=2026-10-30`. The response contains the observations and metrics for that report, the available filters, and daily error rates for the full dataset under the same service filter.

- One exact duplicate is removed. The mixed-case `Payments-API` label is grouped with `payments-api`. On October 19, the report keeps both distinct payments observations and marks the missing gateway observation in the chart.
- Both observations with missing p95 keep their request and error counts. Their latency appears as unavailable in the table.
- The error rate is total errors divided by total requests. The p95 headline is the highest reported observation. A combined p95 would require underlying latency samples or histograms.
- The report does not use cost. The source contains a negative cost value with no context to determine whether it is a credit or a data error.

The original input is included in [the data directory](./data/service-usage.json). [SAFE AI dataset](https://hiring.safeai.global/datasets/service-usage.json)

## Codex use

OpenAI Codex helped scope the dashboard, wrote the implementation and tests, and checked the report against the supplied data.

## With more time

Compare each service with its own recent baseline and require a minimum request volume before flagging a spike. This would help the lead distinguish a new regression from a service with a persistently higher error rate.
