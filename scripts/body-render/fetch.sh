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
# Narządy: BodyParts3D (© DBCLS, CC BY-SA 2.1 JP — podpis w appce pod widokiem „Narządy”), 143 MB, wolny serwer;
# bp3d-prep.py wybiera z archiwum potrzebne części i składa bp3d/organs.bin (scipy + scikit-image do obrysu płuc)
P=https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST
mkdir -p bp3d && curl -sfC - -o bp3d/bp3d.zip $P/isa_BP3D_4.0_obj_99.zip &&
curl -sfo bp3d/partof_element_parts.txt $P/partof_element_parts.txt && curl -sfo bp3d/isa_element_parts.txt $P/isa_element_parts.txt &&
python3 bp3d-prep.py && echo ok
