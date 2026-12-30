"""Cache unmodified S19 portraits and augment icons referenced by the local snapshot."""
import hashlib
import re
import sqlite3
import subprocess
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
from struct import unpack

CACHE = Path(__file__).resolve().parent / "data/raw/icons"
BASE = "https://raw.communitydragon.org/latest/game/"


def sources(db):
    for table, field in (("champions", "tileIcon"), ("augments", "icon")):
        for uid, path in db.execute(f"SELECT id,json_extract(raw,'$.{field}') FROM {table}"):
            if not re.fullmatch(r"tft/plugins/[a-zA-Z0-9_+./-]+\.png", path) or ".." in path:
                raise ValueError(path)
            yield uid, path


def local(path):
    return CACHE / (hashlib.sha256(path.encode()).hexdigest()[:24] + ".png")


def valid(data):
    return (data.startswith(b"\x89PNG\r\n\x1a\n") and len(data)>32
            and min(unpack(">II",data[16:24]))>=32 and data[-8:-4]==b"IEND")


def download(path):
    dest = local(path)
    if dest.exists() and valid(dest.read_bytes()):
        return
    result = subprocess.run(["curl","-fsS","--max-time","18","--retry","2",BASE+path],
                            capture_output=True)
    if result.returncode or not valid(result.stdout):
        return path
    dest.write_bytes(result.stdout)


if __name__ == "__main__":
    CACHE.mkdir(parents=True,exist_ok=True)
    with closing(sqlite3.connect("file:data/S19/tft.sqlite?mode=ro",uri=True)) as db:
        paths = sorted(set(dict(sources(db)).values()))
    with ThreadPoolExecutor(7) as pool:
        failed = [x for x in pool.map(download,paths) if x]
    print("PNG",len(paths)-len(failed),"/",len(paths))
    if failed:
        print(*failed,sep="\n")
        raise SystemExit(1)
