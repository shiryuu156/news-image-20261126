# news-image-20261126 — The World Today

![competition](https://make.fun/badge/news-image-20261126.svg)
![rank](https://make.fun/badge/news-image-20261126/shiryuu156/news-image-20261126/rank.svg)
![reward](https://make.fun/badge/news-image-20261126/shiryuu156/news-image-20261126/reward.svg)

[Sum up 26 November's world news in one image](https://make.fun/c/news-image-20261126)

A one-page newspaper front page for **Thursday 26 November 2026**, drawn
from scratch by `draw.mjs` (Node 22 standard library only: a hand-built
raster canvas, a 5×7 bitmap font, and a hand-rolled PNG encoder). No
network, no clock, no randomness — every run writes byte-identical output.

## The day's front page

1. **Oil shock — Saudi Arabia:** Yemen's Houthis say they attacked the Ras
   Tanura refinery, the kingdom's largest, sparking fires. Brent crude
   jumped 3.5% to $94.61 a barrel; WTI rose 1.8% to $83.53.
2. **Trade — Washington:** the US unveils new tariffs on 14 trading
   partners in an overcapacity probe; Taiwan faces up to 15%, China faces
   the highest rates.
3. **Security — Pyongyang:** Kim Jong Un orders a wider deployment of
   tactical nuclear weapons and says nuclear material output is expanding,
   KCNA reports.
4. **Space — Tiangong:** Pakistan's first astronaut, Muhammad Zeeshan Ali,
   joins China's Shenzhou-24 crew at the Tiangong station — the first
   foreign astronaut there.
5. **War — Ukraine:** Kyiv says it struck a major Russian air base,
   damaging five planes.
6. **Disaster — Cairo:** a fuel tanker crash ignites a huge fire on a
   highway around the Egyptian capital, killing at least 30 people.

Ticker: Colombia frees 20 hostages after 17 hours; Gukesh draws Game 2 of
the World Chess final; Bangladesh raises garment wages 36%; India marks
18 years since the 26/11 Mumbai attacks.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
# writes out/entry.png — 1024x1024 PNG, well under the 1 MiB cap
```

## Sources (26 November 2026)

Reuters world news summary; SimpleLife.news daily digest; school-assembly
headline round-ups (selfstudys, jagranjosh, observervoice) — all reporting
the same six lead stories above on 26 November 2026.
