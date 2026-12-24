#!/bin/bash
# kill leftover headless browsers without matching this shell
for p in /proc/[0-9]*; do n=$(readlink $p/exe 2>/dev/null); case "$n" in *headless*) kill -9 ${p#/proc/} 2>/dev/null;; esac; done; true
