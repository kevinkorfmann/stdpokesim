"""
Builds ``maintenance/pokedex.tsv``, the table of the species of generations
II to IX, from the CSV files of the PokeAPI project
(https://github.com/PokeAPI/pokeapi, ``data/v2/csv``).

    python -m maintenance.build_pokedex /path/to/pokeapi/data/v2/csv

This only needs to be run when a new generation comes out. The first
generation is not in the table: it is written out by hand in ``pokedex.py``.
The table records the name of each species, the types it had when it was
introduced, what it evolves from, and whether it has separate sexes, and
nothing else. The specific epithets are made up here, from the types.
"""

import csv
import pathlib
import random
import sys

from . import pokedex

TABLE = pathlib.Path(__file__).parent / "pokedex.tsv"
COLUMNS = ["dex", "slug", "name", "epithet", "generation", "type1", "type2"]
COLUMNS += ["evolves_from", "sexes", "status"]

# Faux-Latin epithets for each type. The species ID is made from the first
# three letters of the name and of the epithet, so the more distinct
# beginnings there are here, the easier it is to keep the IDs unique.
EPITHETS = {
    "Normal": "vulgaris communis domesticus simplex campestris placidus "
    "modestus familiaris agrestis ordinarius mansuetus quietus",
    "Fire": "igneus ardens flammeus pyrrhus fervidus candens ustus "
    "incendiarius torridus calidus rutilans vulcanius",
    "Water": "aquaticus fluvialis marinus undulatus pelagicus lacustris "
    "riparius natans humidus oceanicus thalassinus rivularis",
    "Electric": "electricus fulgurans voltaicus scintillans fulmineus "
    "ionicus micans coruscus tonitrualis galvanicus",
    "Grass": "herbaceus foliatus viridis silvestris pratensis frondosus "
    "botanicus germinans florifer radicatus hortensis",
    "Ice": "glacialis nivalis gelidus algidus pruinosus hiemalis "
    "borealis crystallinus frigidus niveus",
    "Fighting": "pugnax bellator robustus militaris validus athleticus "
    "certator luctator strenuus fortis",
    "Poison": "venenatus toxicus virulentus noxius pestifer acerbus "
    "tabidus mephiticus letalis corrosivus",
    "Ground": "terrestris fossor subterraneus arenarius limosus humilis "
    "sabulosus cavator telluricus lutosus",
    "Flying": "volans alatus aerius pennatus ventosus caelestis "
    "plumatus migrator sublimis zephyrus",
    "Psychic": "mentalis sapiens arcanus mysticus hypnoticus divinans "
    "telepathicus oraculus cogitans somnians",
    "Bug": "insectus larvatus chitinosus minutus formicarius stridulans "
    "bombycinus scarabaeus entomus papilio",
    "Rock": "saxatilis lapideus petrosus rupestris durus montanus "
    "calcareus scopulosus graniticus silicius",
    "Ghost": "spectralis umbratilis phantasticus lemuralis nocturnus "
    "evanescens funereus larvalis exsanguis inferus",
    "Dragon": "draconis imperialis vetustus regalis antiquus magnificus "
    "squamatus serpentinus augustus tyrannus",
    "Dark": "tenebrosus obscurus furtivus malignus niger subdolus "
    "caliginosus insidiosus ater latebrosus",
    "Steel": "ferreus metallicus chalybeus loricatus aeneus adamantinus "
    "cataphractus argenteus rigidus mechanicus",
    "Fairy": "lepidus amabilis venustus dulcis roseus blandus "
    "gratiosus pulchellus nymphalis iucundus",
}
EPITHETS = {key: value.split() for key, value in EPITHETS.items()}
SPECIAL_EPITHETS = {
    "legendary": "legendarius sacer aeternus primordialis numinosus",
    "mythical": "fabulosus mirabilis occultus rarissimus prodigiosus",
    "baby": "infans pusillus tener parvulus neonatus",
    "fossil": "fossilis redivivus priscus",
}
SPECIAL_EPITHETS = {key: value.split() for key, value in SPECIAL_EPITHETS.items()}

# Species that are revived from fossils.
FOSSILS = set(range(345, 349)) | set(range(408, 412)) | set(range(564, 568))
FOSSILS |= set(range(696, 700)) | set(range(880, 884))


def read(directory, name):
    with open(directory / f"{name}.csv", newline="", encoding="utf8") as f:
        return list(csv.DictReader(f))


def main(directory):
    directory = pathlib.Path(directory)
    type_name = {
        row["id"]: row["identifier"].capitalize() for row in read(directory, "types")
    }
    names = {
        int(row["pokemon_species_id"]): row["name"]
        for row in read(directory, "pokemon_species_names")
        if row["local_language_id"] == "9"
    }
    # The default form of a species has the same number as the species.
    types = {}
    for row in read(directory, "pokemon_types"):
        types.setdefault(int(row["pokemon_id"]), {})[row["slot"]] = row["type_id"]
    # Types that a species used to have, up to and including a generation.
    past = {}
    for row in read(directory, "pokemon_types_past"):
        key = int(row["pokemon_id"]), int(row["generation_id"])
        past.setdefault(key, {})[row["slot"]] = row["type_id"]

    used = {p.id for p in pokedex.GENERATION_ONE}
    rows = []
    for row in read(directory, "pokemon_species"):
        dex = int(row["id"])
        generation = int(row["generation_id"])
        if generation == 1:
            continue
        # The types that the species had when it was introduced.
        slots = types[dex]
        changes = [g for (d, g) in past if d == dex and g >= generation]
        if len(changes) > 0:
            slots = past[dex, min(changes)]
        type1 = type_name[slots["1"]]
        type2 = type_name[slots["2"]] if "2" in slots else ""
        if row["is_mythical"] == "1":
            status = "mythical"
        elif row["is_legendary"] == "1":
            status = "legendary"
        elif dex in FOSSILS:
            status = "fossil"
        elif row["is_baby"] == "1":
            status = "baby"
        else:
            status = ""
        sexes = {"-1": "none", "8": "female", "0": "male"}.get(
            row["gender_rate"], "both"
        )
        slug = row["identifier"]
        name = names[dex].replace("\u2019", "'")
        genus = pokedex.genus_of(slug)
        rng = random.Random(f"stdpokesim:epithet:{dex}")
        candidates = list(EPITHETS[type1])
        rng.shuffle(candidates)
        if status in SPECIAL_EPITHETS and rng.random() < 0.5:
            candidates = SPECIAL_EPITHETS[status] + candidates
        if type2 != "":
            second = list(EPITHETS[type2])
            rng.shuffle(second)
            # Now and then a species is named for its second type.
            if rng.random() < 0.3:
                candidates = second + candidates
            else:
                candidates += second
        fallback = sorted(set(sum(EPITHETS.values(), [])))
        rng.shuffle(fallback)
        for epithet in candidates + fallback:
            species_id = genus[:3].capitalize() + epithet[:3].capitalize()
            if species_id not in used:
                break
        else:
            raise ValueError(f"No epithet gives {name} a unique ID")
        used.add(species_id)
        rows.append(
            {
                "dex": dex,
                "slug": slug,
                "name": name,
                "epithet": epithet,
                "generation": generation,
                "type1": type1,
                "type2": type2,
                "evolves_from": row["evolves_from_species_id"],
                "sexes": sexes,
                "status": status,
            }
        )
    rows.sort(key=lambda row: row["dex"])
    with open(TABLE, "w", newline="", encoding="utf8") as f:
        writer = csv.DictWriter(f, COLUMNS, delimiter="\t", lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    print(f"Wrote {len(rows)} species to {TABLE}")


if __name__ == "__main__":
    main(sys.argv[1])
