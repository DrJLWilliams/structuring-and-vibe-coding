#!/usr/bin/env bash
docker rm -f "ica-pg-$1" >/dev/null 2>&1; echo stopped
