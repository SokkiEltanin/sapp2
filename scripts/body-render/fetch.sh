#!/bin/sh
# Manekin (Mixamo, z przykładów three.js) — nie trzymamy go w repo, appka ma tylko wyrenderowane klatki.
cd "$(dirname "$0")" && curl -sfo model.glb https://raw.githubusercontent.com/mrdoob/three.js/r170/examples/models/gltf/Xbot.glb && echo ok
# Głowa: skan Lee Perry-Smith (Infinite Realities, CC BY 3.0 — podpis w appce pod widokiem głowy) + mapa normalnych
B=https://raw.githubusercontent.com/mrdoob/three.js/r170/examples/models/gltf/LeePerrySmith
curl -sfo head.glb $B/LeePerrySmith.glb && curl -sfo head-normal.jpg $B/Infinite-Level_02_Tangent_SmoothUV.jpg && echo ok
