"""A page for every entity: /equations/pythagorean-theorem, /people/rudolf-diesel,
/cosmos/obs-mauna-kea-observatory, /elements/fe — one static file each, in both languages.

Until 2026-09-06 these URLs were answered by server.js rewriting the section page's head;
a crawler saw twenty shelves with fourteen hundred names. Now each entity is its own page:
every property of its Notion row (long text as prose, lists as chips, relations resolved
to links to the other entities' pages), a "referenced by" section computed from every
other table's relations, the link to its card on the shelf where the interactive context
lives, and its provenance. Nothing here is written by hand; the row is the page.

Generated into public/entities/ — gitignored, rebuilt on every deploy, served by server.js
from disk at boot — because 2,800 files that change whenever a sentence in Notion does have
no business in the repository. They share one stylesheet and one script from /assets/
rather than inlining the chrome the way the twenty shelves do: at this count, inlining
would be sixty megabytes.
"""
import html as H
import re
from collections import defaultdict
from pathlib import Path

import chrome

# table key -> route, title field, kind (as the search index names it), anchor prefix, the shelf's built file
KINDS = [
    ("equations", "/equations", "Name", "equation", "", "equations.html"),
    ("theories", "/theories", "Name", "theory", "", "theories.html"),
    ("researchers", "/people", "Name", "researcher", "", "people.html"),
    ("cosmicTimeline", "/timeline", "Event", "event", "", "timeline.html"),
    ("mines", "/mines", "Name", "mine", "", "mines.html"),
    ("machines", "/machines", "Name", "machine", "", "machines.html"),
    ("skills", "/skills", "Name", "skill", "", "skills.html"),
    ("glossary", "/glossary", "Term", "term", "", "glossary.html"),
    ("explainers", "/explainers", "Name", "explainer", "", "explainers.html"),
    ("life", "/life", "Name", "life", "", "life.html"),
    ("impacts", "/impacts", "Name", "impact", "", "impacts.html"),
    ("cosmicStructures", "/scales", "Name", "structure", "", "scales.html"),
    ("observatories", "/cosmos", "Name", "observatory", "obs-", "cosmos.html"),
    ("discoveries", "/cosmos", "Name", "discovery", "disc-", "cosmos.html"),
    ("missions", "/cosmos", "Name", "mission", "mission-", "cosmos.html"),
    ("instruments", "/cosmos", "Name", "instrument", "instr-", "cosmos.html"),
    ("constants", "/constants", "Name", "constant", "", "constants.html"),
    ("forces", "/forces", "Force Name", "force", "", "forces.html"),
]
SKIP_FIELDS = {"id", "url", "lastEdited", "pageId", "pageUrl"}

# A property name is a label only if a reader can read it. These are the ones that cannot
# be: Notion's "[DB]" suffixes, snake_case left over from a template, the camelCase keys
# fetch_elements.py normalises to, and Standish's one-letter orbital elements (au and
# degrees at J2000, rates per Julian century — the units seed_solar.py stores them in).
FIELD_LABELS = {
    "Theories [DB]": "Theories", "Discoveries [DB]": "Discoveries", "Cosmology Events [DB]": "Cosmology events",
    "Types of Celestial Objects [DB]": "Object class", "Celestial_Objects [DB]": "Objects",
    "Primary_Instruments [DB]": "Instruments", "Observatory_ID": "Observatory",
    "Celestial_Object": "Object", "Wavelength_Range": "Wavelength range",
    "Mission_ID": "Mission ID", "Force_ID": "Force ID", "Chemical Properties": "Elements",
    "atomicNumber": "Atomic number", "atomicMass": "Atomic mass", "notation": "Symbol",
    "state0C": "State at 0 °C", "state20C": "State at 20 °C", "meltingPt": "Melting point",
    "boilingPt": "Boiling point", "abundance": "Crustal abundance (ppm)", "bioClass": "Biological class",
    "bioRole": "Biological role", "oreGrade": "Ore grade", "oreMinerals": "Ore minerals", "minedAs": "Mined as",
    "a": "Semi-major axis (au)", "e": "Eccentricity", "I": "Inclination (°)", "L": "Mean longitude (°)",
    "peri": "Longitude of perihelion (°)", "node": "Longitude of ascending node (°)",
    "da": "Semi-major axis rate (au / century)", "de": "Eccentricity rate (per century)",
    "dI": "Inclination rate (° / century)", "dL": "Mean longitude rate (° / century)",
    "dperi": "Perihelion rate (° / century)", "dnode": "Node rate (° / century)",
}
# Mineral columns that are not shown as facts: the per-element mass % columns become the
# composition section, and these are import leftovers — integer codes with no key to what
# they encode, and ion-group columns whose unit the source never stated. A number the page
# cannot explain is not shown.
MINERAL_HIDDEN = {"count", "Index", "Optical", "Diaphaneity", "Crystal Structure", "Ammonium", "Cyanide",
                  "Carbonate", "Hydroxyl", "Acetate", "Phosphate", "Nitrate", "Sulphate", "Hydrated Water"}
# The order "previous / next" walks a shelf in, where the rows have a natural one;
# every other shelf is walked by name.
SHELF_ORDER = {
    "elements": lambda r: r.get("atomicNumber") or 0,
    "cosmicTimeline": lambda r: r.get("Seconds After Big Bang") or 0,
    "discoveries": lambda r: r.get("Year") or 0,
    "theories": lambda r: r.get("Year") or 0,
    "missions": lambda r: r.get("Launch Date") or "",
    "solar": lambda r: r.get("a") or 0,
}
UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")

# the pages' CSS beyond shared.css and the chrome: small on purpose
CSS = """
  .ent { max-width: 860px; }
  .ent .kcrumb { font: 10.5px ui-monospace, "SF Mono", "Cascadia Code", Consolas, Menlo, monospace; letter-spacing: 0.1em; text-transform: uppercase; color: var(--muted); margin: 0 0 8px; }
  .ent .kcrumb a { color: var(--ink-2); text-decoration: none; }
  .ent .facts { display: grid; grid-template-columns: max-content 1fr; gap: 6px 18px; margin: 0 0 22px; font-size: 13px; }
  .ent .facts dt { color: var(--muted); font: 10.5px ui-monospace, "SF Mono", "Cascadia Code", Consolas, Menlo, monospace; letter-spacing: 0.08em; text-transform: uppercase; padding-top: 2px; }
  .ent .facts dd { margin: 0; color: var(--ink); font-variant-numeric: tabular-nums; }
  .ent .prose p { font-size: 14px; line-height: 1.6; color: var(--ink-2); max-width: 66ch; margin: 0 0 10px; }
  .ent .chips { display: flex; flex-wrap: wrap; gap: 5px; margin: 0 0 6px; }
  .ent .chips a.kchip { text-decoration: none; }
  .ent .chips a.kchip:hover { color: var(--ink); border-color: var(--ink-2); }
  .ent .refs .lbl { font: 10px ui-monospace, "SF Mono", "Cascadia Code", Consolas, Menlo, monospace; letter-spacing: 0.1em; text-transform: uppercase; color: var(--muted); margin: 8px 0 4px; }
  .ent .kback { margin: 26px 0 0; font-size: 13px; }
  .ent .kback a { color: var(--ink); }
  .ent .kpn { display: flex; justify-content: space-between; gap: 16px; margin: 30px 0 0; padding-top: 14px; border-top: 1px solid var(--hairline); font-size: 13px; }
  .ent .kpn a { color: var(--ink); text-decoration: none; display: flex; flex-direction: column; gap: 2px; max-width: 48%; }
  .ent .kpn a:hover .n { text-decoration: underline; }
  .ent .kpn a.nx { text-align: right; margin-left: auto; }
  .ent .kpn .d { font: 10px ui-monospace, "SF Mono", "Cascadia Code", Consolas, Menlo, monospace; letter-spacing: 0.1em; text-transform: uppercase; color: var(--muted); }
  @media (max-width: 560px) { .ent .facts { grid-template-columns: 1fr; gap: 2px 0; } .ent .facts dd { margin-bottom: 8px; } }
"""


def namesakes(notion) -> tuple:
    """Equations ↔ the researchers they are named after, read from the Named After text.

    Derived at build time, never stored as a relation: the text is the source, and a link
    computed from it cannot drift from it. A credit is split on " · " and " and ", a
    parenthesis is dropped, and what is left must be a researcher's name exactly — so
    "Leonor Michaelis · Maud Menten" finds both, and "David Goldman" does not find
    "David E. Goldman" until one of the two rows is made to agree with the other.
    Returns ({researcher id: [equation rows]}, {equation id: [researcher ids]})."""
    who = {r["Name"]: r["id"] for r in notion.get("researchers", []) if r.get("Name")}
    by_person, by_equation = defaultdict(list), defaultdict(list)
    for eq in notion.get("equations", []):
        credit = re.sub(r"\([^)]*\)", "", eq.get("Named After") or "")
        for part in re.split(r"\s+·\s+|\s+and\s+", credit):
            rid = who.get(part.strip())
            if rid and eq.get("Name") and rid not in by_equation[eq["id"]]:
                by_person[rid].append(eq)
                by_equation[eq["id"]].append(rid)
    return by_person, by_equation


def esc(s) -> str:
    return H.escape(str(s), quote=True)


def humanize(key: str) -> str:
    """camelCase and snake keys as labels; Notion property names are labels already."""
    if key in FIELD_LABELS:
        return FIELD_LABELS[key]
    if " " in key or key[:1].isupper():
        return key.replace(" [DB]", "").replace("[DB] ", "").replace("_", " ")
    return re.sub(r"(?<=[a-z])(?=[A-Z])", " ", key).replace("_", " ").lower().capitalize()


class Catalogue:
    """Every entity the site gives a page, and the id -> link map that resolves relations."""

    def __init__(self, notion, elements, slugify, obj_name, search_rows, name_to_sym=None):
        self.slugify = slugify
        self.name_to_sym = name_to_sym or {}     # mineral column -> element symbol
        self.el_by_sym = {e["notation"]: e for e in elements}
        self.entities = []          # dicts: table, kind, route, page_file, name, anchor, path, row
        self.by_id = {}             # notion page id -> {name, href, kind}
        self.reverse = defaultdict(list)   # id -> [(kind, field, name, href)]
        lead = {href: (sub, text) for _, _, sub, text, href in search_rows}
        for table, route, title, kind, prefix, page_file in KINDS:
            for r in notion.get(table, []):
                name = r.get(title)
                if not name:
                    continue
                if table == "constants":
                    sym = r.get("Symbol") or ""
                    anchor = slugify(f"{sym}-{name}" if sym and sym != "—" else name)
                else:
                    anchor = prefix + slugify(name)
                self._add(table, kind, route, page_file, name, anchor, anchor, r, title, lead.get(f"{route}#{anchor}"))
        for o in notion.get("celestialObjects", []):
            nm = obj_name(o)
            if nm and o.get("Type") != "Star" and o.get("Distance from Earth") is not None:
                a = "lg-" + slugify(nm)
                self._add("celestialObjects", "galaxy", "/cosmos", "cosmos.html", nm, a, a, o, "Name", lead.get(f"/cosmos#{a}"))
        for e in elements:
            row = {k: v for k, v in e.items()}
            row["id"] = e["pageId"]
            self._add("elements", "element", "/elements", "index.html", e["name"], e["notation"], e["notation"].lower(), row, "name",
                      lead.get(f"/elements#{e['notation']}"))
        # every mineral: 3,100 rows that were the only table a reader could not land on. The
        # anchor is the one /minerals opens (the lower-cased name); where two names fold to
        # one slug (Hübnerite, Hubnerite) the plain-ASCII one keeps it and the other gets -2.
        # (a gemstone of the same name shares the anchor, so the lead is looked up by kind)
        mineral_lead = {href: (sub, text) for kind, _, sub, text, href in search_rows if kind == "mineral"}
        taken = set()
        minerals = [m for m in notion.get("minerals", []) if m.get("Name")]
        for m in sorted(minerals, key=lambda m: m["Name"].lower() != slugify(m["Name"])):
            slug = base = slugify(m["Name"])
            n = 2
            while slug in taken:
                slug = f"{base}-{n}"; n += 1
            taken.add(slug)
            a = m["Name"].lower()
            self._add("minerals", "mineral", "/minerals", "minerals.html", m["Name"], a, slug, m, "Name", mineral_lead.get(f"/minerals#{a}"))
        for b in notion.get("solar", []):
            if b.get("Name"):
                a = slugify(b["Name"])
                self._add("solar", "body", "/solar", "solar.html", b["Name"], a, a, b, "Name", None)
        # previous / next along each shelf
        shelves = defaultdict(list)
        for e in self.entities:
            shelves[e["table"]].append(e)
        for table, es in shelves.items():
            key = SHELF_ORDER.get(table)
            es.sort(key=(lambda e: (key(e["row"]), e["name"].lower())) if key else (lambda e: e["name"].lower()))
            for i, e in enumerate(es):
                e["prev"] = es[i - 1] if i else None
                e["next"] = es[i + 1] if i + 1 < len(es) else None
        # names for the tables that stay on their shelves, so a relation to a gemstone is still a name
        for table, rows in notion.items():
            for r in rows:
                if r.get("id") in self.by_id:
                    continue
                name = r.get("Name") or r.get("Term") or r.get("Event") or r.get("Force Name") or r.get("Object ID")
                if not name:
                    continue
                href = f"/minerals#{name.lower()}" if table == "gemstones" else None
                self.by_id[r["id"]] = {"name": name, "href": href, "kind": table}
        # what points at what
        for e in self.entities:
            for field, val in e["row"].items():
                if field in SKIP_FIELDS or not isinstance(val, list):
                    continue
                for v in val:
                    if isinstance(v, str) and v in self.by_id and v != e["row"].get("id"):
                        self.reverse[v].append((e["kind"], field, e["name"], e["path"]))

        # an equation's namesakes: a link both ways, computed from the Named After text
        self.named = namesakes(notion)[1]
        for e in self.entities:
            for rid in self.named.get(e["row"].get("id"), []) if e["table"] == "equations" else []:
                self.reverse[rid].append((e["kind"], "Named After", e["name"], e["path"]))

    def _add(self, table, kind, route, page_file, name, anchor, slug, row, title_field, lead):
        path = f"{route}/{slug}"
        e = {"table": table, "kind": kind, "route": route, "page_file": page_file, "name": name, "anchor": anchor,
             "path": path, "row": row, "title_field": title_field, "lead": lead}
        self.entities.append(e)
        self.by_id[row["id"]] = {"name": name, "href": path, "kind": kind}

    # ---------------------------------------------------------------- one page
    def render(self, e) -> str:
        row, name = e["row"], e["name"]
        sub, text = e["lead"] or ("", "")
        section = chrome.LABELS.get(e["route"], e["route"].strip("/").title())
        short, prose, rels, lists = [], [], [], []
        comp = []        # a mineral's makeup: (mass %, symbol), from its per-element columns
        for field, val in row.items():
            if field in SKIP_FIELDS or field == e["title_field"] or val in (None, "", []):
                continue
            if e["table"] == "minerals":
                if field in self.name_to_sym:
                    if isinstance(val, (int, float)) and val > 0:
                        comp.append((val, self.name_to_sym[field]))
                    continue
                # the import wrote 0 where the source had no measurement (quartz is not
                # Mohs 0); the shelf already reads a zero as blank, and so does this page
                if field in MINERAL_HIDDEN or val == 0:
                    continue
            label = humanize(field)
            if isinstance(val, list):
                ids = [v for v in val if isinstance(v, str) and UUID.match(v)]
                if ids and len(ids) == len(val):
                    items = [self.by_id.get(i) for i in ids]
                    rels.append((label, [x for x in items if x]))
                else:
                    lists.append((label, [str(v) for v in val]))
            elif isinstance(val, str) and (len(val) > 140 or "\n" in val):
                prose.append((label, val))
            elif isinstance(val, bool):
                short.append((label, "yes" if val else "no"))
            else:
                short.append((label, val))

        if e["table"] == "equations" and self.named.get(row.get("id")):
            rels.append(("People", [self.by_id[i] for i in self.named[row["id"]] if i in self.by_id]))

        out = [f"<title>{esc(name)} · Kosmos</title>", "<style>", "</style>", '<article class="ent">',
               f'<p class="kcrumb"><a href="{e["route"]}#{esc(e["anchor"])}">{section}</a> · {esc(e["kind"])}</p>',
               f'<h1 class="ktitle">{esc(name)}</h1>']
        if sub:
            out.append(f'<p class="klede">{esc(sub)}</p>')
        if short:
            out.append('<dl class="facts">' + "".join(f"<dt>{esc(k)}</dt><dd>{esc(v)}</dd>" for k, v in short) + "</dl>")
        for label, val in prose:
            paras = "".join(f"<p>{esc(p.strip())}</p>" for p in val.split("\n") if p.strip())
            out.append(f'<section class="prose"><h2 class="ksec">{esc(label)}</h2>{paras}</section>')
        if comp:
            chips = []
            for pct, sym in sorted(comp, reverse=True):
                el = self.el_by_sym.get(sym)
                text = f"{sym} {pct:g} %"
                chips.append(f'<a class="kchip" href="/elements/{sym.lower()}" title="{esc(el["name"])}">{esc(text)}</a>' if el
                             else f'<span class="kchip">{esc(text)}</span>')
            out.append('<section><h2 class="ksec">Composition by mass</h2><div class="chips">' + "".join(chips) + "</div></section>")
        for label, vals in lists:
            out.append(f'<section><h2 class="ksec">{esc(label)}</h2><div class="chips">'
                       + "".join(f'<span class="kchip">{esc(v)}</span>' for v in vals) + "</div></section>")
        for label, items in rels:
            if not items:
                continue
            out.append(f'<section><h2 class="ksec">{esc(label)}</h2><div class="chips">'
                       + "".join(self._chip(x) for x in items) + "</div></section>")
        # a mirrored relation says the same thing from both ends: what the row already
        # links to above is not listed again as something that references it
        shown = {x.get("href") for _, items in rels for x in items}
        refs = [r for r in self.reverse.get(row.get("id"), []) if r[3] not in shown]
        if refs:
            by_kind = defaultdict(list)
            for kind, field, nm, href in refs:
                by_kind[kind].append((nm, href))
            out.append('<section class="refs"><h2 class="ksec">Referenced by</h2>')
            for kind in sorted(by_kind):
                seen, chips = set(), []
                for nm, href in sorted(by_kind[kind]):
                    if nm in seen:
                        continue
                    seen.add(nm); chips.append(self._chip({"name": nm, "href": href}))
                out.append(f'<div class="lbl">{esc(kind)}</div><div class="chips">{"".join(chips)}</div>')
            out.append("</section>")
        out.append(f'<p class="kback"><a href="{e["route"]}#{esc(e["anchor"])}">Open on the {section} shelf</a> — '
                   "the interactive card, the filters, and everything alongside it.</p>")
        if e.get("prev") or e.get("next"):
            nav = ['<nav class="kpn" aria-label="Along the shelf">']
            for cls, word, o in (("pv", "Previous", e.get("prev")), ("nx", "Next", e.get("next"))):
                if o:
                    # divs, not spans: the French extractor keeps inline markup in one run, so spans
                    # made each page's "Previous <name> Next <name>" a string of its own
                    nav.append(f'<a class="{cls}" href="{esc(o["path"])}"><div class="d">{word}</div><div class="n">{esc(o["name"])}</div></a>')
            out.append("".join(nav) + "</nav>")
        when = (row.get("lastEdited") or "")[:10]
        table = humanize(e["table"]).replace("cosmic timeline", "cosmic timeline").title() if e["table"] != "elements" else "All Periodical Elements"
        out.append(f'<p class="kfoot">From the {esc(table)} database in Notion'
                   + (f", last edited {when}" if when else "") + ". This page is the row, rendered by the build; nothing on it is written by hand.</p>")
        out.append("</article>")
        return "\n".join(out) + "\n"

    @staticmethod
    def _chip(x) -> str:
        if x.get("href"):
            return f'<a class="kchip" href="{esc(x["href"])}">{esc(x["name"])}</a>'
        return f'<span class="kchip">{esc(x["name"])}</span>'

    # ---------------------------------------------------------------- all pages
    def write_all(self, pub: Path, assets: dict, tr, apply_fr) -> list:
        """EN under public/entities/<route>/<slug>.html, FR under public/entities/fr/...
        Returns the entity paths, for the sitemap."""
        root = pub / "entities"
        for old in root.glob("**/*.html"):
            old.unlink()
        paths = []
        for e in self.entities:
            sub, text = e["lead"] or ("", "")
            desc = esc(text or sub) or None   # into a content="…" attribute
            en = chrome.inject(self.render(e), e["page_file"], external=assets, path=e["path"], description=desc)
            f = root / e["path"].lstrip("/")
            f = f.with_suffix(".html")
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_text(en)
            fr = root / "fr" / e["path"].lstrip("/")
            fr = fr.with_suffix(".html")
            fr.parent.mkdir(parents=True, exist_ok=True)
            fr.write_text(apply_fr(en, e["page_file"], tr))
            paths.append(e["path"])
        return paths
