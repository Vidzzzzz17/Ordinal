"""Verify the actual public Ordinal preview artifact, then stage it for native smoke."""
import hashlib
import json
import os
import re
import sys
from pathlib import Path
from urllib.request import urlopen

origin = "https://loom-browser.vercel.app"
manifest = json.loads(Path("loom-landing/release-manifest.json").read_text(encoding="utf-8"))
platform = sys.argv[1]
assert platform in {"windows", "android"}
release = manifest[platform]
assert re.fullmatch(r"Ordinal-(Windows|Android)-\d+\.\d+\.\d+\.(exe|apk)", release["name"])
folder = Path(os.environ["RUNNER_TEMP"]) / "ordinal-release-check"
folder.mkdir(exist_ok=True)
target = folder / release["name"]
total = 0
digest = hashlib.sha256()

def read_public(path, limit):
    with urlopen(origin + path, timeout=60) as response:
        assert response.geturl() == origin + path and response.status == 200
        value = response.read(limit + 1)
        assert 0 < len(value) <= limit, path
        return value

assert json.loads(read_public("/downloads/manifest.json", 16384)) == manifest
with target.open("xb") as file:
    for part in release["parts"]:
        assert re.fullmatch(platform + r"-\d{2}\.bin", part), part
        chunk = read_public("/downloads/" + part, 8 * 1024 * 1024)
        digest.update(chunk)
        total += len(chunk)
        file.write(chunk)
assert total == release["size"] and digest.hexdigest() == release["sha256"], "Public file failed integrity check"
with open(os.environ["GITHUB_ENV"], "a", encoding="utf-8") as file:
    file.write(f"ORDINAL_VERIFIED_PACKAGE={target}\n")
print(f"{platform}: {release['name']} verified, {total} bytes, SHA-256 {digest.hexdigest()}")
