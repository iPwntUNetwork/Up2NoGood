#!/bin/bash
# every step from the saved sources to index.html, in order
set -e; cd "$(dirname "$0")/.."
for s in city_bank.py "city_rail.py area" build_city.py city_ground.py city_net.py city_extra.py city_cross.py city_under.py city_rail.py city_rides.py pack_city.py; do
  echo "== $s"; timeout 600 python3 -W ignore tools/$s > /tmp/step.txt 2>&1 || { tail -6 /tmp/step.txt; exit 1; }; tail -${1:-1} /tmp/step.txt | cut -c1-200
done
node tools/build.mjs | tail -1
