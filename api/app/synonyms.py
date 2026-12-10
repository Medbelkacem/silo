"""Search synonyms: French, Arabic and Latin-script darija for common stock items.
Each group is a set of equivalent terms; a query word found in a group expands to the whole group."""

import unicodedata

GROUPS: list[set[str]] = [
    {"huile", "زيت", "zit", "zitt"},
    {"sucre", "سكر", "sokkar", "sukar", "soukar"},
    {"semoule", "سميد", "smid", "smida", "سميدة"},
    {"farine", "فرينة", "دقيق", "frina", "faraina"},
    {"lait", "حليب", "hlib", "halib"},
    {"cafe", "قهوة", "kahwa", "qahwa", "gahwa"},
    {"the", "شاي", "atay", "tay"},
    {"riz", "أرز", "رز", "rouz"},
    {"pates", "عجائن", "maqarouna", "macaroni", "spaghetti"},
    {"tomate", "طماطم", "tomatich", "matecha"},
    {"savon", "صابون", "saboun"},
    {"lessive", "detergent", "صابون الغسيل", "omo", "tide"},
    {"couches", "حفاضات", "couche", "pampers"},
    {"carton", "كرتون", "kartoun", "boite"},
    {"ciment", "اسمنت", "سيمان", "siman"},
    {"ecouteurs", "سماعات", "kit", "airpods"},
    {"chargeur", "شاحن", "charjeur"},
    {"telephone", "هاتف", "portable", "tilifoun"},
    {"ventilateur", "مروحة", "marwaha", "ventilo"},
    {"climatiseur", "مكيف", "clim"},
    {"entrepot", "مستودع", "hangar", "depot", "magasin", "مخزن"},
    {"frigorifique", "froid", "frais", "مبرد", "chambre froide", "تبريد"},
    {"film", "film etirable", "بلاستيك"},
]


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s.lower())
    return "".join(c for c in s if not unicodedata.combining(c)).strip()


_INDEX: dict[str, set[str]] = {}
for g in GROUPS:
    ng = {_norm(x) for x in g}
    for x in ng:
        _INDEX[x] = ng


def expand(query: str) -> list[str]:
    """Return query variants: the query itself, then the query with each known word replaced by its synonyms."""
    q = _norm(query)
    if not q:
        return []
    variants = [q]
    words = q.split()
    for i, w in enumerate(words):
        for alt in sorted(_INDEX.get(w, set()) - {w}):
            variants.append(" ".join([*words[:i], alt, *words[i + 1 :]]))
    for phrase, group in _INDEX.items():  # multi-word synonyms ("chambre froide")
        if " " in phrase and phrase in q:
            variants += [q.replace(phrase, alt) for alt in group if alt != phrase]
    return list(dict.fromkeys(variants))[:12]
