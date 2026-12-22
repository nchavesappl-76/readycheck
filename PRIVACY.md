# ReadyCheck privacy policy

Last updated: 22 December 2026

ReadyCheck is a Forge app for Jira Cloud built by Nicolas Chaves (independent developer, Bogotá, Colombia).

## What data the app handles
- ReadyCheck reads Jira issues (summary, description, estimate, assignee, parent, labels and issue links) through the Jira REST API, as the signed-in user, only to compute a readiness score. Issue links are read to find unfinished issues that block this one.
- If a Jira admin adds the "ReadyCheck: only ready work can start" workflow validator, Jira asks ReadyCheck to check an issue during a transition. That check reads the issue as the app (Jira gives validators no user session) and never changes anything.
- When a user asks it to, it writes a comment or adds acceptance criteria to an issue. Write actions only happen after the user approves them.
- It stores per-project settings (which checks are on, minimum description length, skipped issue types) in Forge storage on Atlassian's platform.

## What it does not do
- It does not store personal data. It does not copy issue contents, account IDs or other user data outside Atlassian.
- It makes no calls to external services and uses no third-party analytics, trackers or AI models. All processing runs on Atlassian Forge.
- It does not sell or share any data.

## Data retention and deletion
Project settings stay in Forge storage until the app is uninstalled, when Atlassian removes the app's storage.

## Contact
Questions or requests: nchaves.appl@gmail.com
