#!/bin/sh
# Convert the original offline Cycles render into compressed Worker asset.
# Blender build lacks OIDN; NLMeans removes residual physical render sampling grain.
set -eu
[ "$#" -eq 3 ] || { echo 'usage: prepare-sanctuary.sh raw.png denoised.png output.mjs' >&2; exit 2; }
ffmpeg -hide_banner -loglevel error -y -i "$1" -vf 'nlmeans=s=8:p=7:r=15' -frames:v 1 "$2"
python3 - "$2" "$3" <<'PY'
from PIL import Image
import base64, hashlib, io, pathlib, sys
with Image.open(sys.argv[1]) as im:
    buffer=io.BytesIO()
    im.convert('RGB').save(buffer,format='WEBP',quality=86,method=6)
raw=buffer.getvalue()
pathlib.Path(sys.argv[2]).write_text('// Original Blender Cycles Greek sanctuary render, 1280x720; NLMeans postprocess. Reproduce via web/art/render-sanctuary.py and prepare-sanctuary.sh.\nexport const greekSanctuary = "'+base64.b64encode(raw).decode()+'";\n')
print(hashlib.sha256(raw).hexdigest(),len(raw))
PY
