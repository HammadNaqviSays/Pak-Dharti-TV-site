"""One-off clean-up: people that were added only because a name appeared in the news, but who are not politicians, judges, soldiers or police
(for example an old historical "Syed Ali" matched to an ordinary name in a blast story). They are removed from the library."""
import os, sys
import requests
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build

SITE, TOKEN = build.SITE, build.TOKEN
H = {"x-cron-token": TOKEN}
j = requests.get(f"{SITE}/api/cron/people?op=news-people", headers=H, timeout=60).json()
ppl = j.get("people", [])
print(f"news-only people in the library: {len(ppl)}")
ents = build.entities([p["qid"] for p in ppl])
bad = [p for p in ppl if not (ents.get(p["qid"], {}).get("occ", set()) & build.NEWS_OK)]
for p in bad: print("  not notable enough:", p["name"], "|", p["description"][:80])
if bad:
    r = requests.post(f"{SITE}/api/cron/people?op=drop", json={"qids": [p["qid"] for p in bad]}, headers=H, timeout=60).json()
    print("removed:", r.get("removed"))
else:
    print("nothing to remove")
