"""Join the tables that linked to nothing.

An audit on 2026-12-07 found a third of the databases were islands: Space Missions
named their destination in prose ("Mars", "Jupiter") while Solar System [DB] held
those very bodies; every Discovery had an empty Celestial_Object relation; the
Gemstones shelf did not know that an amethyst is quartz. Nothing was wrong with any
row — the rows simply did not know about each other, so no page could walk from one
to the next.

Six relations, all curated here by name:

  Space Missions.Bodies         → Solar System [DB]   (mirrored as "Missions")
  Space Missions.Observatory    → Observatories       (mirrored as "Missions")
  Discoveries.Celestial_Object  → Celestial_Objects   (existed, empty on every row)
  Discoveries.Solar System      → Solar System [DB]   (mirrored as "Discoveries")
  Gemstones.Mineral             → Minerals            (mirrored as "Gemstones")
  Life.Researchers              → Researchers         (mirrored as "Life")

What a link means, and what was left out on purpose:

- Bodies is a body the spacecraft went to study, by flyby, orbit or landing. A lunar
  mission is not linked to Earth, and nothing in low Earth orbit is linked at all: the
  Moon has no row, and Hubble is not a mission *to* Earth. Gravity-assist flybys are
  out (Cassini passed Venus and Jupiter on the way). The Voyagers and Pioneer 11 carry
  every planet they actually encountered, though their Destination reads otherwise.
- Gemstones link to the mineral *species* the gem is a variety of. Garnet, tourmaline
  and apatite are groups of species, opal has no row in Minerals, and amber is not a
  mineral — those five stay unlinked rather than point at one member of a family.
  Peridot is gem forsterite; pearl is aragonite laid down as nacre; musgravite is the
  trade name of magnesiotaaffeite-6N'3S.
- Discoveries link only where the object is the subject and has a row: Leavitt's
  Cepheids were in the Small Magellanic Cloud, the 1919 starlight was bent by the Sun.
  M87, Coma and 51 Pegasi have no row here and are not approximated by a neighbour.
- Life.Researchers is two links, because only two people on file did work that is
  about one of the sixteen machines. The rest need people the Researchers DB does not
  hold yet (Boyer and Walker for ATP synthase, Skou for the pump, Perutz for
  haemoglobin) — a seed of its own, with dates checked rather than recalled.

    python3 scripts/link_islands.py --check                # offline, against data/notion-all.json
    python3 scripts/link_islands.py --simulate out.json    # the snapshot with the links applied
    ./deploy.sh link_islands                               # on the VPS: writes to Notion

Idempotent: unions with whatever is set, never removes a link. An unresolved name is
an error, not a skipped chip — --check exits 1 and the Notion run stops before writing.
"""
import json
import sys
import urllib.error
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from notion import API, call, find_ds, query_all  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent

MISSION_BODIES = {
    "Europa Clipper": ["Jupiter"],
    "Parker Solar Probe": ["Sun"],
    "Perseverance and Ingenuity": ["Mars"],
    "Curiosity": ["Mars"],
    "Spirit and Opportunity": ["Mars"],
    "Mars Climate Orbiter": ["Mars"],
    "Mars Pathfinder": ["Mars"],
    "Viking 1": ["Mars"],
    "Mariner 4": ["Mars"],
    "Juno": ["Jupiter"],
    "Galileo": ["Jupiter"],
    "Pioneer 10": ["Jupiter"],
    "Pioneer 11": ["Jupiter", "Saturn"],
    "Cassini–Huygens": ["Saturn"],
    "Voyager 1": ["Jupiter", "Saturn"],
    "Voyager 2": ["Jupiter", "Saturn", "Uranus", "Neptune"],
    "New Horizons": ["Pluto"],
    "Venera 13": ["Venus"],
    "Mariner 2": ["Venus"],
    "Mariner 10": ["Venus", "Mercury"],
}

# the four rows that are a mission and an observatory at once
MISSION_OBSERVATORY = {
    "James Webb Space Telescope": ["James Webb Space Telescope"],
    "Hubble Space Telescope": ["Hubble Space Telescope"],
    "Gaia": ["Gaia"],
    "Kepler": ["Kepler"],
}

DISCOVERY_OBJECTS = {
    "Andromeda Is a Galaxy": ["Andromeda (M31)"],
    "Radio Waves from the Milky Way": ["Milky Way"],
    "The Cepheid Period–Luminosity Law": ["Small Magellanic Cloud"],
    "Helium": ["Sun"],
    "The Bending of Starlight": ["Sun"],
}

DISCOVERY_BODIES = {
    "The Galilean Moons": ["Jupiter"],
    "The Rings of Saturn": ["Saturn"],
    "The Cassini Division": ["Saturn"],
    "Uranus": ["Uranus"],
    "Neptune": ["Neptune"],
    "Pluto": ["Pluto"],
    "Helium": ["Sun"],
    "The Bending of Starlight": ["Sun"],
}

GEM_MINERAL = {
    "Quartz": ["Quartz"],
    "Amethyst": ["Quartz"],
    "Citrine": ["Quartz"],
    "Agate": ["Quartz"],
    "Emerald": ["Beryl"],
    "Aquamarine": ["Beryl"],
    "Red Beryl": ["Beryl"],
    "Ruby": ["Corundum"],
    "Sapphire": ["Corundum"],
    "Alexandrite": ["Chrysoberyl"],
    "Alexandrite or Chrysoberyl": ["Chrysoberyl"],
    "Peridot": ["Forsterite"],
    "Tanzanite": ["Zoisite"],
    "Pearl": ["Aragonite"],
    "Musgravite": ["Magnesiotaaffeite-6N3S"],
    "Diamond": ["Diamond"],
    "Topaz": ["Topaz"],
    "Turquoise": ["Turquoise"],
    "Spinel": ["Spinel"],
    "Zircon": ["Zircon"],
    "Jadeite": ["Jadeite"],
    "Actinolite": ["Actinolite"],
}

LIFE_RESEARCHERS = {
    "Myosin": ["Andrew Huxley"],      # the sliding-filament theory
    "Ribosome": ["Carl Woese"],       # ribosomal RNA read as a clock, and the archaea it revealed
}

# snapshot key and Notion data source (an id, or {"title": ...} for the ones a seed created)
TABLES = {
    "missions": "6c10e82f-8044-43f2-b936-58bf54d4873b",
    "discoveries": "01fd23ec-32da-466d-89cc-5095269805b7",
    "observatories": "e4113ed3-07af-4167-8145-183389eb39e1",
    "celestialObjects": "f279dffc-9049-468d-8a5a-dbcdcf36f940",
    "gemstones": "e4fe83d2-0365-4dc6-935e-e5b6ce967778",
    "minerals": "a2db78db-efb7-4952-b8bc-e4ab98d42264",
    "researchers": "4cc8d7c4-9008-4017-a09b-7087720aebd3",
    "solar": {"title": "Solar System [DB]"},
    "life": {"title": "Life [DB]"},
}

# source table, relation property, target table, the mirrored property's name, the map
LINKS = [
    ("missions", "Bodies", "solar", "Missions", MISSION_BODIES),
    ("missions", "Observatory", "observatories", "Missions", MISSION_OBSERVATORY),
    ("discoveries", "Celestial_Object", "celestialObjects", "Discoveries [DB]", DISCOVERY_OBJECTS),
    ("discoveries", "Solar System", "solar", "Discoveries", DISCOVERY_BODIES),
    ("gemstones", "Mineral", "minerals", "Gemstones", GEM_MINERAL),
    ("life", "Researchers", "researchers", "Life", LIFE_RESEARCHERS),
]


# ---------------------------------------------------------------- offline
def load_snapshot() -> dict:
    return json.load(open(ROOT / "data" / "notion-all.json"))


def unresolved(names_by_table: dict) -> list:
    """Every name in a map that is not a row title: (relation, side, name)."""
    bad = []
    for src, prop, tgt, _, wanted in LINKS:
        for name, targets in wanted.items():
            if name not in names_by_table[src]:
                bad.append((f"{src}.{prop}", "source", name))
            for t in targets:
                if t not in names_by_table[tgt]:
                    bad.append((f"{src}.{prop}", "target", t))
    return bad


def simulate(snapshot: dict) -> dict:
    """The snapshot as the next fetch would return it once the links are in Notion:
    each relation unioned onto its source rows and mirrored onto its targets."""
    by_name = {k: {r["Name"]: r for r in snapshot[k] if r.get("Name")} for k in TABLES}
    for src, prop, tgt, mirror, wanted in LINKS:
        for rows, col in ((snapshot[src], prop), (snapshot[tgt], mirror)):
            for r in rows:
                r.setdefault(col, [])
        for name, targets in wanted.items():
            s = by_name[src][name]
            for t in targets:
                row = by_name[tgt][t]
                if row["id"] not in s[prop]:
                    s[prop].append(row["id"])
                if s["id"] not in row[mirror]:
                    row[mirror].append(s["id"])
    return snapshot


def check() -> int:
    snap = load_snapshot()
    bad = unresolved({k: {r.get("Name") for r in snap[k]} for k in TABLES})
    for rel, side, name in bad:
        print(f"  UNRESOLVED {rel}: {side} {name!r}")
    for src, prop, tgt, _, wanted in LINKS:
        print(f"  {src}.{prop} → {tgt}: {len(wanted)} rows · {sum(len(v) for v in wanted.values())} links")
    print("FAILED" if bad else "ok — every name resolves against data/notion-all.json")
    return 1 if bad else 0


# ---------------------------------------------------------------- Notion
def title_key(ds: dict) -> str:
    """The title property's real name. Four of these databases once carried a junk
    title beside an empty text property called Name — never assume."""
    return next(k for k, v in ds["properties"].items() if v["type"] == "title")


def page_title(page, key) -> str:
    return "".join(x["plain_text"] for x in page["properties"][key]["title"]).strip()


def ensure_relation(ds_id, ds, prop, target_ds, mirror):
    if prop in ds["properties"]:
        if ds["properties"][prop]["type"] != "relation":
            sys.exit(f"{prop} exists on {ds_id} and is not a relation")
        return
    body = {"properties": {prop: {"relation": {"data_source_id": target_ds, "type": "dual_property",
                                               "dual_property": {"synced_property_name": mirror}}}}}
    try:
        call("PATCH", f"{API}/data_sources/{ds_id}", body)
    except urllib.error.HTTPError as e:
        sys.exit(f"could not create relation {prop}: {e.code} {e.read().decode()[:200]}")
    print(f"  created relation {prop} (mirrored as {mirror})")


def main():
    ids = {}
    for key, ref in TABLES.items():
        ids[key] = ref if isinstance(ref, str) else find_ds(ref["title"])
        if not ids[key]:
            sys.exit(f"no data source titled {ref['title']!r}")
    schema = {k: call("GET", f"{API}/data_sources/{i}") for k, i in ids.items()}
    pages = {k: query_all(i) for k, i in ids.items()}
    by_name = {k: {page_title(p, title_key(schema[k])): p for p in pages[k]} for k in TABLES}
    by_name = {k: {n: p for n, p in v.items() if n} for k, v in by_name.items()}

    # nothing is written until every name in every map resolves against live Notion
    bad = unresolved({k: set(v) for k, v in by_name.items()})
    if bad:
        for rel, side, name in bad:
            print(f"  UNRESOLVED {rel}: {side} {name!r}")
        sys.exit("stopped before writing: fix the map or the row title")

    for src, prop, tgt, mirror, wanted in LINKS:
        ensure_relation(ids[src], schema[src], prop, ids[tgt], mirror)
        changed = edges = 0
        for name, targets in wanted.items():
            page = by_name[src][name]
            cur = {x["id"] for x in (page["properties"].get(prop, {}).get("relation") or [])}
            new = cur | {by_name[tgt][t]["id"] for t in targets}
            edges += len(new)
            if new != cur:
                call("PATCH", f"{API}/pages/{page['id']}",
                     {"properties": {prop: {"relation": [{"id": x} for x in sorted(new)]}}})
                changed += 1
        print(f"{src}.{prop} → {tgt}: updated {changed} rows · {edges} links")


if __name__ == "__main__":
    if "--check" in sys.argv:
        sys.exit(check())
    if "--simulate" in sys.argv:
        out = sys.argv[sys.argv.index("--simulate") + 1]
        if check():
            sys.exit(1)
        json.dump(simulate(load_snapshot()), open(out, "w"), ensure_ascii=False)
        print(f"wrote {out}")
        sys.exit(0)
    main()
