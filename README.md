# Jobs

A small private job tracker that runs in the browser on a computer or phone. This repository holds only the app's code. The jobs, statuses and settings live in a separate **private** repository that you connect with your own GitHub key. A passcode locks the key and the copies kept on each device, and a setup code connects a second device with the same key.

No dependencies and no build step.

| File | What it does |
|---|---|
| `app.js` | Screens and buttons |
| `data.js` | Signs, sorting, filters, places, dates, the board and progress |
| `texts.js` | Explanations, messages and interview questions |
| `store.js` | Passcode, setup code, reading, saving and syncing |
| `sw.js` | Opening offline, and alerts |

Tests (all but the first drive Microsoft Edge on Windows, with a pretend GitHub):

    node tests/data.test.mjs
    node tests/app.test.mjs path/to/job-tracker [screenshot folder]
    node tests/screens.test.mjs path/to/job-tracker [screenshot folder]
    node tests/look.test.mjs path/to/job-tracker [screenshot folder]
    node tests/board.test.mjs path/to/job-tracker [screenshot folder]
    node tests/search.test.mjs path/to/job-tracker [screenshot folder]
    node tests/every.test.mjs path/to/job-tracker
    node tests/random.test.mjs path/to/job-tracker [seed] [steps]
