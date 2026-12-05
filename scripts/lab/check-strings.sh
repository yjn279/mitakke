#!/bin/sh
# Checks an `expo export --platform ios` output for the internal (lab) build's strings.
# Usage: scripts/lab/check-strings.sh <export dir> store|lab
#   store: none of the strings may be in the bundle (exit 1 otherwise).
#   lab:   the panel's marker strings must be in the bundle.
set -u
dir=$1
mode=$2
lab_only='Showing TEST
Back to real data
graph-lab
mitakke-lab
Tagging diag
no card tagged yet this session
not read yet
(no title)
" is not on the list
tag_failures = 0 WHERE tag_status IN'
status=0
bundles=$(find "$dir" -type f \( -name '*.hbc' -o -name '*.js' \))
[ -n "$bundles" ] || { echo "no bundle in $dir"; exit 1; }
echo "$lab_only" | while IFS= read -r s; do
  n=$(echo "$bundles" | xargs grep -a -c -F -- "$s" | awk -F: '{t+=$NF} END {print t+0}')
  echo "$mode: \"$s\" in $n bundle line(s)"
done
echo "$lab_only" | while IFS= read -r s; do
  n=$(echo "$bundles" | xargs grep -a -c -F -- "$s" | awk -F: '{t+=$NF} END {print t+0}')
  if [ "$mode" = store ] && [ "$n" -ne 0 ]; then exit 1; fi
  if [ "$mode" = lab ] && [ "$s" = 'Tagging diag' ] && [ "$n" -eq 0 ]; then exit 1; fi
done
