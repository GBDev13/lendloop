#!/usr/bin/env bash
# Exports the three workflows from the running n8n container into n8n/workflows/.
# Run it after changing a workflow in the n8n editor.
#
# The raw export carries data about the instance it came from (project and
# user ids, version ids, timestamps). That is stripped so the files import
# cleanly anywhere and only change when the workflow itself changes.
set -euo pipefail
cd "$(dirname "$0")/.."

CONTAINER=lendloop-n8n

export_one() {
  local id=$1 file=$2
  docker exec -u node "$CONTAINER" n8n export:workflow --id="$id" --output=/tmp/export.json > /dev/null
  docker exec -u node "$CONTAINER" cat /tmp/export.json | node -e '
    const [workflow] = JSON.parse(require("fs").readFileSync(0, "utf8"));
    const { id, name, nodes, connections, settings } = workflow;
    process.stdout.write(JSON.stringify({ id, name, nodes, connections, settings, active: false }, null, 2) + "\n");
  ' > "n8n/workflows/$file"
  echo "exported n8n/workflows/$file"
}

export_one lendloopNotify0001 request-notifications.json
export_one lendloopOverdue001 overdue-reminders.json
export_one lendloopErrors0001 error-handler.json
