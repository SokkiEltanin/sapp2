#!/bin/sh
# Manekin (Mixamo, z przykładów three.js) — nie trzymamy go w repo, appka ma tylko wyrenderowane klatki.
cd "$(dirname "$0")" && curl -sfo model.glb https://raw.githubusercontent.com/mrdoob/three.js/r170/examples/models/gltf/Xbot.glb && echo ok
