"""Assemble world.html from head.html + baked.js + js/*.js.  Run: python3 build.py"""
import glob, os
here = os.path.dirname(os.path.abspath(__file__))
rd = lambda p: open(os.path.join(here, p), encoding="utf-8").read()
js = "\n".join(rd(p) for p in sorted(glob.glob(os.path.join(here, "js", "*.js"))) if True) if False else "\n".join(open(p, encoding="utf-8").read() for p in sorted(glob.glob(os.path.join(here, "js", "*.js"))))
out = rd("head.html") + '\n<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>\n<script>\n' + rd("baked.js") + rd("model_game.js") + rd("pool_game.js") + (rd("us_buildings.js") if os.path.exists(os.path.join(here, "us_buildings.js")) else "") + (rd("audio_game.js") if os.path.exists(os.path.join(here, "audio_game.js")) else "") + '</script>\n<script>\n(() => {\n' + js + '\n})();\n</script>\n'
# optional end-page artwork: put end_win.(jpg|png|webp) and end_lose.(jpg|png|webp) in world_src/art/ and they are embedded as END_ART (the end page uses them as its background; without them it draws the 3D astronaut and ship)
import base64, mimetypes
art = {}
for k in ("win", "lose"):
    for ext in ("jpg", "jpeg", "png", "webp"):
        f = os.path.join(here, "art", "end_" + k + "." + ext)
        if os.path.exists(f):
            art[k] = "data:" + (mimetypes.guess_type(f)[0] or "image/png") + ";base64," + base64.b64encode(open(f, "rb").read()).decode()
            break
import json
out = out.replace("</script>\n<script>\n(() => {\n", "const END_ART = " + json.dumps(art) + ";\n</script>\n<script>\n(() => {\n", 1)
open(os.path.join(here, "..", "world.html"), "w", encoding="utf-8").write(out)
print("world.html", len(out) // 1024, "KB")
