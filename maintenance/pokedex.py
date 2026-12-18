"""
The source data for the stdpokesim catalog: the 1025 species of the nine
generations.

Everything in the catalog is derived from the tables in this file, and from
``pokedex.tsv`` next to it, by ``python -m maintenance``. The catalog is
fictional: it uses the names of the species, the types they had when they
were introduced, their evolutionary lines and whether they have separate
sexes, and nothing else. All of the population-genetic parameters are
invented, although we try to keep them within the range of what is
biologically plausible so that the models are useful for teaching, testing
and benchmarking.

The first generation is written out by hand below. The later generations
are in ``pokedex.tsv``, which is made by ``build_pokedex.py``.
"""

import csv
import dataclasses
import pathlib

# (dex number, name, specific epithet, primary type, secondary type)
# The species ID is the first three letters of the name followed by the
# first three letters of the epithet, e.g. Pikachu voltaicus -> PikVol.
# Types are those of the first generation (so there is no Steel, Dark or
# Fairy type among these species).
_POKEDEX = [
    (1, "Bulbasaur", "seminifer", "Grass", "Poison"),
    (2, "Ivysaur", "hederaceus", "Grass", "Poison"),
    (3, "Venusaur", "floridus", "Grass", "Poison"),
    (4, "Charmander", "caudaflamma", "Fire", None),
    (5, "Charmeleon", "ferox", "Fire", None),
    (6, "Charizard", "pyropterus", "Fire", "Flying"),
    (7, "Squirtle", "testudineus", "Water", None),
    (8, "Wartortle", "auritus", "Water", None),
    (9, "Blastoise", "bombardus", "Water", None),
    (10, "Caterpie", "viridis", "Bug", None),
    (11, "Metapod", "induratus", "Bug", None),
    (12, "Butterfree", "papilio", "Bug", "Flying"),
    (13, "Weedle", "aculeatus", "Bug", "Poison"),
    (14, "Kakuna", "immobilis", "Bug", "Poison"),
    (15, "Beedrill", "apiformis", "Bug", "Poison"),
    (16, "Pidgey", "columbinus", "Normal", "Flying"),
    (17, "Pidgeotto", "cristatus", "Normal", "Flying"),
    (18, "Pidgeot", "velox", "Normal", "Flying"),
    (19, "Rattata", "rodens", "Normal", None),
    (20, "Raticate", "incisivus", "Normal", None),
    (21, "Spearow", "iracundus", "Normal", "Flying"),
    (22, "Fearow", "longirostris", "Normal", "Flying"),
    (23, "Ekans", "serpens", "Poison", None),
    (24, "Arbok", "cucullatus", "Poison", None),
    (25, "Pikachu", "voltaicus", "Electric", None),
    (26, "Raichu", "fulminans", "Electric", None),
    (27, "Sandshrew", "arenarius", "Ground", None),
    (28, "Sandslash", "spinosus", "Ground", None),
    (29, "Nidoran (female)", "femina", "Poison", None),
    (30, "Nidorina", "mitis", "Poison", None),
    (31, "Nidoqueen", "regina", "Poison", "Ground"),
    (32, "Nidoran (male)", "masculus", "Poison", None),
    (33, "Nidorino", "cornutus", "Poison", None),
    (34, "Nidoking", "rex", "Poison", "Ground"),
    (35, "Clefairy", "lunaris", "Normal", None),
    (36, "Clefable", "saltans", "Normal", None),
    (37, "Vulpix", "sexcaudatus", "Fire", None),
    (38, "Ninetales", "novemcaudatus", "Fire", None),
    (39, "Jigglypuff", "cantans", "Normal", None),
    (40, "Wigglytuff", "inflatus", "Normal", None),
    (41, "Zubat", "cavernicola", "Poison", "Flying"),
    (42, "Golbat", "sanguisugus", "Poison", "Flying"),
    (43, "Oddish", "nocturnus", "Grass", "Poison"),
    (44, "Gloom", "foetidus", "Grass", "Poison"),
    (45, "Vileplume", "rafflesiae", "Grass", "Poison"),
    (46, "Paras", "fungifer", "Bug", "Grass"),
    (47, "Parasect", "parasiticus", "Bug", "Grass"),
    (48, "Venonat", "oculatus", "Bug", "Poison"),
    (49, "Venomoth", "pulverulentus", "Bug", "Poison"),
    (50, "Diglett", "fossor", "Ground", None),
    (51, "Dugtrio", "triceps", "Ground", None),
    (52, "Meowth", "nummularius", "Normal", None),
    (53, "Persian", "elegans", "Normal", None),
    (54, "Psyduck", "cephalalgicus", "Water", None),
    (55, "Golduck", "natans", "Water", None),
    (56, "Mankey", "irascibilis", "Fighting", None),
    (57, "Primeape", "furiosus", "Fighting", None),
    (58, "Growlithe", "fidelis", "Fire", None),
    (59, "Arcanine", "legendarius", "Fire", None),
    (60, "Poliwag", "spiralis", "Water", None),
    (61, "Poliwhirl", "gyrans", "Water", None),
    (62, "Poliwrath", "pugnax", "Water", "Fighting"),
    (63, "Abra", "teleportans", "Psychic", None),
    (64, "Kadabra", "cochlearis", "Psychic", None),
    (65, "Alakazam", "sapiens", "Psychic", None),
    (66, "Machop", "musculosus", "Fighting", None),
    (67, "Machoke", "cingulatus", "Fighting", None),
    (68, "Machamp", "quadribrachius", "Fighting", None),
    (69, "Bellsprout", "campanulatus", "Grass", "Poison"),
    (70, "Weepinbell", "pendulus", "Grass", "Poison"),
    (71, "Victreebel", "carnivorus", "Grass", "Poison"),
    (72, "Tentacool", "pelagicus", "Water", "Poison"),
    (73, "Tentacruel", "octoginta", "Water", "Poison"),
    (74, "Geodude", "lapideus", "Rock", "Ground"),
    (75, "Graveler", "volvens", "Rock", "Ground"),
    (76, "Golem", "megalithicus", "Rock", "Ground"),
    (77, "Ponyta", "flammipes", "Fire", None),
    (78, "Rapidash", "celer", "Fire", None),
    (79, "Slowpoke", "lentus", "Water", "Psychic"),
    (80, "Slowbro", "symbioticus", "Water", "Psychic"),
    (81, "Magnemite", "magneticus", "Electric", None),
    (82, "Magneton", "triplex", "Electric", None),
    (83, "Farfetch'd", "porrifer", "Normal", "Flying"),
    (84, "Doduo", "biceps", "Normal", "Flying"),
    (85, "Dodrio", "triceps", "Normal", "Flying"),
    (86, "Seel", "glacialis", "Water", None),
    (87, "Dewgong", "borealis", "Water", "Ice"),
    (88, "Grimer", "limosus", "Poison", None),
    (89, "Muk", "putridus", "Poison", None),
    (90, "Shellder", "bivalvis", "Water", None),
    (91, "Cloyster", "spinosus", "Water", "Ice"),
    (92, "Gastly", "gaseosus", "Ghost", "Poison"),
    (93, "Haunter", "umbraticus", "Ghost", "Poison"),
    (94, "Gengar", "tenebrosus", "Ghost", "Poison"),
    (95, "Onix", "petrosus", "Rock", "Ground"),
    (96, "Drowzee", "somnivorus", "Psychic", None),
    (97, "Hypno", "pendulifer", "Psychic", None),
    (98, "Krabby", "forcipatus", "Water", None),
    (99, "Kingler", "malleatus", "Water", None),
    (100, "Voltorb", "sphaericus", "Electric", None),
    (101, "Electrode", "explodens", "Electric", None),
    (102, "Exeggcute", "sextuplex", "Grass", "Psychic"),
    (103, "Exeggutor", "tropicalis", "Grass", "Psychic"),
    (104, "Cubone", "solitarius", "Ground", None),
    (105, "Marowak", "ossifer", "Ground", None),
    (106, "Hitmonlee", "calcitrans", "Fighting", None),
    (107, "Hitmonchan", "pugilator", "Fighting", None),
    (108, "Lickitung", "linguatus", "Normal", None),
    (109, "Koffing", "fumosus", "Poison", None),
    (110, "Weezing", "geminus", "Poison", None),
    (111, "Rhyhorn", "impetuosus", "Ground", "Rock"),
    (112, "Rhydon", "terebrans", "Ground", "Rock"),
    (113, "Chansey", "ovifer", "Normal", None),
    (114, "Tangela", "vitiformis", "Grass", None),
    (115, "Kangaskhan", "marsupialis", "Normal", None),
    (116, "Horsea", "atramentarius", "Water", None),
    (117, "Seadra", "venenosus", "Water", None),
    (118, "Goldeen", "cornutus", "Water", None),
    (119, "Seaking", "fluviatilis", "Water", None),
    (120, "Staryu", "stellatus", "Water", None),
    (121, "Starmie", "gemmatus", "Water", "Psychic"),
    (122, "Mr. Mime", "mimeticus", "Psychic", None),
    (123, "Scyther", "falcatus", "Bug", "Flying"),
    (124, "Jynx", "glacialis", "Ice", "Psychic"),
    (125, "Electabuzz", "fulgurans", "Electric", None),
    (126, "Magmar", "vulcanius", "Fire", None),
    (127, "Pinsir", "forcipatus", "Bug", None),
    (128, "Tauros", "gregarius", "Normal", None),
    (129, "Magikarp", "saliens", "Water", None),
    (130, "Gyarados", "atrox", "Water", "Flying"),
    (131, "Lapras", "vectorius", "Water", "Ice"),
    (132, "Ditto", "mutabilis", "Normal", None),
    (133, "Eevee", "instabilis", "Normal", None),
    (134, "Vaporeon", "aquaticus", "Water", None),
    (135, "Jolteon", "electricus", "Electric", None),
    (136, "Flareon", "igneus", "Fire", None),
    (137, "Porygon", "digitalis", "Normal", None),
    (138, "Omanyte", "helicoidalis", "Rock", "Water"),
    (139, "Omastar", "tentaculatus", "Rock", "Water"),
    (140, "Kabuto", "domatus", "Rock", "Water"),
    (141, "Kabutops", "falcifer", "Rock", "Water"),
    (142, "Aerodactyl", "succineus", "Rock", "Flying"),
    (143, "Snorlax", "dormiens", "Normal", None),
    (144, "Articuno", "glacialis", "Ice", "Flying"),
    (145, "Zapdos", "fulmineus", "Electric", "Flying"),
    (146, "Moltres", "flammeus", "Fire", "Flying"),
    (147, "Dratini", "mirabilis", "Dragon", None),
    (148, "Dragonair", "serpentinus", "Dragon", None),
    (149, "Dragonite", "benevolens", "Dragon", "Flying"),
    (150, "Mewtwo", "artificialis", "Psychic", None),
    (151, "Mew", "primigenius", "Psychic", None),
]

# Evolutionary lines, as lists of dex numbers in order of evolution. Branching
# lines (Eevee) are listed as a base form followed by its alternatives; the
# stage of each member is given explicitly where it is not its list position.
_LINES = [
    [1, 2, 3],
    [4, 5, 6],
    [7, 8, 9],
    [10, 11, 12],
    [13, 14, 15],
    [16, 17, 18],
    [19, 20],
    [21, 22],
    [23, 24],
    [25, 26],
    [27, 28],
    [29, 30, 31],
    [32, 33, 34],
    [35, 36],
    [37, 38],
    [39, 40],
    [41, 42],
    [43, 44, 45],
    [46, 47],
    [48, 49],
    [50, 51],
    [52, 53],
    [54, 55],
    [56, 57],
    [58, 59],
    [60, 61, 62],
    [63, 64, 65],
    [66, 67, 68],
    [69, 70, 71],
    [72, 73],
    [74, 75, 76],
    [77, 78],
    [79, 80],
    [81, 82],
    [84, 85],
    [86, 87],
    [88, 89],
    [90, 91],
    [92, 93, 94],
    [96, 97],
    [98, 99],
    [100, 101],
    [102, 103],
    [104, 105],
    [109, 110],
    [111, 112],
    [116, 117],
    [118, 119],
    [120, 121],
    [129, 130],
    [138, 139],
    [140, 141],
    [147, 148, 149],
]
_EEVEELUTIONS = [134, 135, 136]

# The generations. Each one has a region, and a professor whose initial and
# year of publication end the IDs of its demographic models and DFEs, in the
# way that the initial of the first author and the year of the paper do in
# stdpopsim. The sprites are the name of the set of pictures on Pokemon
# Database that the documentation points to; no pictures are stored here.
_WIKI = "https://en.wikipedia.org/wiki/"
_GENERATIONS = [
    # number, numeral, region, professor, year, list of species, games, sprites
    (1, "I", "Kanto", "Oak", 1996, "Red,_Blue,_and_Yellow", "red-blue"),
    (2, "II", "Johto", "Elm", 1999, "Gold_and_Silver", "silver"),
    (3, "III", "Hoenn", "Birch", 2002, "Ruby_and_Sapphire", "ruby-sapphire"),
    (4, "IV", "Sinnoh", "Rowan", 2006, "Diamond_and_Pearl", "diamond-pearl"),
    (5, "V", "Unova", "Juniper", 2010, "Black_and_White", "black-white"),
    (6, "VI", "Kalos", "Sycamore", 2013, "X_and_Y", "x-y"),
    (7, "VII", "Alola", "Kukui", 2016, "Sun_and_Moon", "sun-moon"),
    (8, "VIII", "Galar", "Magnolia", 2019, "Sword_and_Shield", "sword-shield"),
    (9, "IX", "Paldea", "Sada", 2022, "Scarlet_and_Violet", "scarlet-violet"),
]


@dataclasses.dataclass(frozen=True)
class Generation:
    number: int
    numeral: str
    region: str
    professor: str
    year: int
    games: str
    sprites: str

    @property
    def suffix(self):
        """The end of the IDs of this generation: Oak, 1996 gives O96."""
        return f"{self.professor[0]}{self.year % 100:02d}"

    @property
    def title(self):
        return f"Generation {self.numeral}: {self.region}"

    @property
    def species_url(self):
        return f"{_WIKI}List_of_generation_{self.numeral}_Pok%C3%A9mon"

    @property
    def games_url(self):
        return f"{_WIKI}Pok%C3%A9mon_{self.games}"

    @property
    def species(self):
        return [p for p in POKEMON if p.generation == self.number]


GENERATIONS = {row[0]: Generation(*row) for row in _GENERATIONS}

# Species that reproduce without separate sexes (or do not reproduce at all,
# as far as anyone knows). These have no sex chromosomes.
SEXLESS = {81, 82, 100, 101, 120, 121, 132, 137, 144, 145, 146, 150, 151}
# Species in which only females are known. These have an X but no Y.
FEMALE_ONLY = {29, 30, 31, 113, 115, 124}

LEGENDARY = {144, 145, 146, 150, 151}
FOSSIL = {138, 139, 140, 141, 142}
# The three species that new trainers choose between, in each generation.
STARTER = {1, 4, 7, 152, 155, 158, 252, 255, 258, 387, 390, 393, 495, 498, 501}
STARTER |= {650, 653, 656, 722, 725, 728, 810, 813, 816, 906, 909, 912}
# Base forms that seem to be in every patch of grass, cave or pond.
ABUNDANT = {10, 13, 16, 19, 21, 41, 72, 74, 129}
ABUNDANT |= {161, 163, 165, 167, 187, 194}
ABUNDANT |= {261, 263, 265, 276, 278}
ABUNDANT |= {396, 399, 401}
ABUNDANT |= {504, 506, 519, 527}
ABUNDANT |= {659, 661, 664}
ABUNDANT |= {731, 734, 736}
ABUNDANT |= {819, 821, 824, 831}
ABUNDANT |= {915, 917, 919, 921}
# Rare, non-evolving or hard-to-find species. Later on, the species of the
# later generations that are not related to any other species are added.
RARE = {25, 83, 106, 107, 108, 113, 115, 122, 123, 124, 127, 128, 131, 133, 137}
RARE |= {143, 147}

# Per-type baselines. Mutation rates are per base per generation, generation
# times are in years, and the DFE mean is the mean selection coefficient of
# a deleterious mutation.
#
# The rates are chosen so that the numbers hang together in the way they do
# in real organisms. The mutation rate per generation goes up with the
# generation time (more cell divisions between one generation and the
# next), from 3e-9 for Bug types, which breed twice a year, to 2.4e-8 for
# Ghost types, which take a century; so the rate per year goes down, as it
# does from flies to mice to whales. Three types are more mutable than
# their generation time would suggest: Electric (high voltage), Poison
# (mutagens) and Fire (heat).
TYPES = {
    #            mutation   generation  DFE
    #            rate       time        mean s
    "Normal": (1.2e-8, 2.0, 0.010),
    "Fire": (1.6e-8, 4.0, 0.015),
    "Water": (9.0e-9, 3.0, 0.008),
    "Electric": (2.5e-8, 3.0, 0.020),
    "Grass": (7.0e-9, 1.0, 0.006),
    "Ice": (1.0e-8, 10.0, 0.012),
    "Fighting": (1.1e-8, 8.0, 0.025),
    "Poison": (2.0e-8, 2.0, 0.005),
    "Ground": (8.0e-9, 4.0, 0.010),
    "Flying": (1.0e-8, 2.0, 0.010),
    "Psychic": (1.3e-8, 15.0, 0.030),
    "Bug": (3.0e-9, 0.5, 0.004),
    "Rock": (2.0e-8, 50.0, 0.002),
    "Ghost": (2.4e-8, 100.0, 0.001),
    "Dragon": (2.2e-8, 60.0, 0.040),
    # The types that were added after the first generation.
    "Dark": (1.4e-8, 3.0, 0.012),
    "Steel": (1.5e-8, 80.0, 0.003),
    "Fairy": (9.0e-9, 6.0, 0.018),
}
FIRST_GENERATION_TYPES = list(TYPES)[:15]


def genus_of(slug):
    """
    The genus of a species is its name without spaces or punctuation. The
    two Nidoran are one genus, and so are Porygon and Porygon2.
    """
    if slug.startswith("nidoran-"):
        return "Nidoran"
    return "".join(c for c in slug if c.isalpha()).capitalize()


def slug_of(name):
    """
    The name of a first-generation species as it is written in URLs.
    """
    if name.startswith("Nidoran"):
        return "nidoran-f" if "female" in name else "nidoran-m"
    return name.lower().replace("'", "").replace(".", "").replace(" ", "-")


# A few species were not in the games of their generation, and their
# pictures are in a later set.
_SPRITE_SETS = {
    "scarlet-violet": [741, 774, 899, 900, 901, 902, 903, 904, 905],
    "sword-shield": [745, 746, 807, 808, 809],
    "home": [803, 804, 805, 806],
}
_SPRITE_SET = {dex: name for name, group in _SPRITE_SETS.items() for dex in group}
_SPRITES = "https://img.pokemondb.net/sprites"
# The last generation with animated two-dimensional sprites.
LAST_ANIMATED_GENERATION = 5


@dataclasses.dataclass(frozen=True)
class Pokemon:
    dex: int
    name: str
    epithet: str
    type1: str
    type2: str
    stage: int  # 1 = base form, 2 = first evolution, 3 = second evolution
    line: tuple  # dex numbers of the evolutionary line, base form first
    generation: int = 1
    slug: str = None  # the name as it is written in URLs
    status: str = ""  # legendary, mythical, fossil, baby or nothing

    @property
    def genus(self):
        return genus_of(self.slug)

    @property
    def binomial(self):
        return f"{self.genus} {self.epithet}"

    @property
    def id(self):
        return self.genus[:3].capitalize() + self.epithet[:3].capitalize()

    @property
    def types(self):
        if self.type2 is None:
            return self.type1
        return f"{self.type1}/{self.type2}"

    @property
    def gen(self):
        return GENERATIONS[self.generation]

    @property
    def page_url(self):
        """The page for this species on Pokemon Database."""
        return f"https://pokemondb.net/pokedex/{self.slug}"

    @property
    def sprite_url(self):
        """
        Where the documentation loads the picture of this species from.
        The pictures are not part of stdpokesim.
        """
        sprites = _SPRITE_SET.get(self.dex, self.gen.sprites)
        return f"{_SPRITES}/{sprites}/normal/{self.slug}.png"

    @property
    def animated_sprite_url(self):
        """The animated picture, for the generations that have one."""
        if self.generation > LAST_ANIMATED_GENERATION:
            return None
        return f"{_SPRITES}/black-white/anim/normal/{self.slug}.gif"

    @property
    def category(self):
        if self.dex in LEGENDARY:
            return "legendary"
        if self.dex in FOSSIL:
            return "fossil"
        if self.dex in ABUNDANT:
            return "abundant"
        if self.dex in RARE or self.dex in STARTER:
            return "rare"
        return ("common", "uncommon", "scarce")[self.stage - 1]


def _build_generation_one():
    stage = {}
    line_of = {}
    for line in _LINES:
        for j, dex in enumerate(line):
            stage[dex] = j + 1
            line_of[dex] = tuple(line)
    for dex in _EEVEELUTIONS:
        stage[dex] = 2
        line_of[dex] = (133, dex)
    line_of[133] = (133, *_EEVEELUTIONS)
    stage[133] = 1
    ret = []
    for dex, name, epithet, type1, type2 in _POKEDEX:
        for type_ in (type1, type2):
            assert type_ is None or type_ in FIRST_GENERATION_TYPES
        ret.append(
            Pokemon(
                dex=dex,
                name=name,
                epithet=epithet,
                type1=type1,
                type2=type2,
                stage=stage.get(dex, 1),
                line=line_of.get(dex, (dex,)),
                slug=slug_of(name),
            )
        )
    assert [p.dex for p in ret] == list(range(1, 152))
    return ret


def _build_later_generations(by_dex):
    """
    Reads the species of the later generations from ``pokedex.tsv``. The
    first generation is described as it was at the time, so a species that
    later turned out to evolve from a first-generation species joins the end
    of its line, and one that evolves into a first-generation species (a
    baby) starts a line of its own.
    """
    path = pathlib.Path(__file__).parent / "pokedex.tsv"
    if not path.exists():
        return []
    with open(path, newline="", encoding="utf8") as f:
        rows = list(csv.DictReader(f, delimiter="\t"))
    parent = {int(row["dex"]): int(row["evolves_from"] or 0) for row in rows}
    related = {dex for dex in parent.values() if dex > 0}
    related |= {dex for dex, other in parent.items() if other > 0}
    ret = []
    for row in rows:
        dex = int(row["dex"])
        by_dex[dex] = None
    for row in rows:
        dex = int(row["dex"])
        line = [dex]
        while parent.get(line[0], 0) > 0:
            ancestor = parent[line[0]]
            if ancestor <= 151:
                known = by_dex[ancestor].line
                line = list(known[: known.index(ancestor) + 1]) + line
                break
            line.insert(0, ancestor)
        if row["sexes"] == "none":
            SEXLESS.add(dex)
        elif row["sexes"] == "female":
            FEMALE_ONLY.add(dex)
        status = row["status"]
        if status in ("legendary", "mythical"):
            LEGENDARY.add(dex)
        elif status == "fossil":
            FOSSIL.add(dex)
        elif status == "baby" or dex not in related:
            RARE.add(dex)
        assert row["type1"] in TYPES and row["type2"] in TYPES or row["type2"] == ""
        ret.append(
            Pokemon(
                dex=dex,
                name=row["name"],
                epithet=row["epithet"],
                type1=row["type1"],
                type2=row["type2"] or None,
                stage=min(len(line), 3),
                line=tuple(line),
                generation=int(row["generation"]),
                slug=row["slug"],
                status=status,
            )
        )
    return ret


GENERATION_ONE = _build_generation_one()
POKEMON = GENERATION_ONE + _build_later_generations({p.dex: p for p in GENERATION_ONE})
BY_DEX = {p.dex: p for p in POKEMON}
BY_ID = {p.id: p for p in POKEMON}
assert [p.dex for p in POKEMON] == list(range(1, len(POKEMON) + 1))
assert len(BY_ID) == len(POKEMON), "species IDs must be unique"
