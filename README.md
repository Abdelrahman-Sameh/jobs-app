# Jobs

A small private job tracker that runs in the browser on a computer or phone. This repository holds only the app's code. The jobs and statuses live in a separate **private** repository that you connect with your own GitHub key. A passcode locks the key and the copies kept on each device, and a setup code connects a second device with the same key.

No dependencies and no build step. Test: `node tests/app.test.mjs path/to/job-tracker [screenshot folder]`.
