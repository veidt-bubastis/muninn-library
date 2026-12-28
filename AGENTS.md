# Agents on muninn

Read [`README.md`](README.md) first. Python standard library only, no build step.

Test: `python3 -m unittest test_muninn`

This repo is public. Never put server addresses, hostnames, personal links, tokens or private notes in code, issues or pull requests.

## Deploy

Merging to `main` does not deploy anyone's copy. Each person runs their own, and [`deploy/README.md`](deploy/README.md) covers every setup, including "Updating".

- Deploy only when the owner of that server says yes in the current conversation, and only commits on `main`.
- Back up first: `python3 server.py backup <file>`, plus a copy of the current program folder to go back to.
- Then check that the app's address answers 200 and the service is running.
- The browser extension is installed separately. A server deploy does not update it.
