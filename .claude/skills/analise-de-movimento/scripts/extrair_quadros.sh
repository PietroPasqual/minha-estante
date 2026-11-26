#!/usr/bin/env bash
# Uso: extrair_quadros.sh VIDEO PASTA_SAIDA [LARGURA]
# Extrai TODOS os quadros (um por 1/fps). Com LARGURA, redimensiona (útil para folhas de contato).
set -euo pipefail
v="$1"; out="$2"; w="${3:-}"
mkdir -p "$out"
ffprobe -v error -select_streams v:0 -show_entries stream=codec_name,width,height,r_frame_rate,nb_frames,duration -of default=nw=1 "$v"
if [ -n "$w" ]; then ffmpeg -v error -i "$v" -vf "scale=${w}:-1" "$out/f%03d.png"; else ffmpeg -v error -i "$v" "$out/n%03d.png"; fi
echo "quadros: $(ls "$out" | wc -l)"
