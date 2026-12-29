#!/bin/bash
# iPhone वाला रूप docs/ में बनाता है (GitHub Pages सीधे इसी फ़ोल्डर से चल सकता है)
set -euo pipefail
cd "$(dirname "$0")"
[ -n "${CLOUD_READY:-}" ] || bash cloud/build.sh
rm -rf docs; mkdir docs
cp -r app/assets/{app.js,cloud.js,style.css,fonts} docs/; cp ios/* docs/; touch docs/.nojekyll
python3 - <<'P'
import hashlib, json, pathlib
d = pathlib.Path('docs')
fs = sorted(p for p in d.rglob('*') if p.is_file() and p.name not in ('sw.js', '.nojekyll', 'LICENSE.txt'))
h = hashlib.sha256(b''.join(p.read_bytes() for p in fs)).hexdigest()[:12]
s = d / 'sw.js'
s.write_text(s.read_text().replace('__HASH__', h).replace('__FILES__', json.dumps(['./'] + [str(p.relative_to(d)) for p in fs])))
P
