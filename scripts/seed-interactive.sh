#!/bin/zsh
# Asks for the Atlassian API token without echoing it, then runs the demo seed.
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd "$(dirname "$0")/.."
read "JIRA_SITE?Jira site (e.g. yoursite.atlassian.net): "
read "JIRA_EMAIL?Atlassian email: "
read -s "JIRA_API_TOKEN?API token (hidden): "; echo
JIRA_SITE=$JIRA_SITE JIRA_EMAIL=$JIRA_EMAIL JIRA_API_TOKEN=$JIRA_API_TOKEN PROJECT_KEY=${PROJECT_KEY:-APP} node scripts/seed-demo.mjs
unset JIRA_API_TOKEN
