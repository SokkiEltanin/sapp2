#!/bin/sh
# Manekin (Mixamo, z przykładów three.js) — nie trzymamy go w repo, appka ma tylko wyrenderowane klatki.
cd "$(dirname "$0")" && curl -sfo model.glb https://raw.githubusercontent.com/mrdoob/three.js/r170/examples/models/gltf/Xbot.glb && echo ok
# Głowa: skan Lee Perry-Smith (Infinite Realities, CC BY 3.0 — podpis w appce pod widokiem głowy) + mapa normalnych
B=https://raw.githubusercontent.com/mrdoob/three.js/r170/examples/models/gltf/LeePerrySmith
curl -sfo head.glb $B/LeePerrySmith.glb && curl -sfo head-normal.jpg $B/Infinite-Level_02_Tangent_SmoothUV.jpg && echo ok
# Ciało: MakeHuman (CC0) — siatka bazowa hm08, kształty kobieta/mężczyzna, spłaszczenie brodawek, wagi szkieletu
M=https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data
T=https://raw.githubusercontent.com/makehumancommunity/mpfb2/master/src/mpfb/data/targets
mkdir -p mh && curl -sfo mh/base.obj $M/3dobjs/base.obj && curl -sfo mh/default_weights.mhw $M/rigs/default_weights.mhw &&
for t in macrodetails/caucasian-female-young macrodetails/caucasian-male-young breast/nipple-size-decr breast/nipple-point-decr breast/female-young-averagemuscle-averageweight-maxcup-averagefirmness; do
  curl -sf $T/$t.target.gz | gunzip > mh/$(basename $t).target || exit 1
done && echo ok
