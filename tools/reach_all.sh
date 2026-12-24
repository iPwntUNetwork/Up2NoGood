#!/bin/bash
# every suburban station, 12 at a time: can you walk from the platform to a street?
cd "$(dirname "$0")/.."
for k in $(seq 0 18); do for try in 1 2; do r=$(timeout 200 node tools/probe.mjs "globalThis.STN=melbourne.metro.stations.filter(s=>!melbourne.metro.inCity(s[1],s[2])&&melbourne.metro.has(s[1],s[2])).map(s=>s[0]).slice($((k*12)),$((k*12+12)));$(cat tools/reach_metro.js)" 2>&1); bash tools/kc.sh; sleep 4; if echo "$r" | grep -q "reach street"; then break; fi; r="no result"; done; echo "$k: $(echo "$r" | cut -c1-260)"; done; echo ALLDONE
