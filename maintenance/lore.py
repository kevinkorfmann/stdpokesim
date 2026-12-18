"""
The invented natural history behind the stdpokesim catalog: demographic
models, genetic maps and notes for individual species.

Demographic models are described by plain dictionaries which
``maintenance/main.py`` turns into msprime code. Times are in generations
before the present, and population splits are written backwards in time as
a "merge" of the derived population into its parent. The available events
are::

    ("size", time, population, size[, growth_rate])
    ("merge", time, source, dest)
    ("pulse", time, source, dest, proportion)
    ("migration", time, population_a, population_b, rate)
"""

import math
import random

# Comments written at the top of the species definition.
SPECIES_NOTES = {
    "PikVol": (
        "Pikachu is the flagship species of the catalog and the only one with "
        "genetic maps and annotations. It has 25 autosomes, in honour of its "
        "number, and some gene conversion."
    ),
    "DitMut": (
        "Ditto reproduces by transformation, so it is modelled like a "
        "bacterium: haploid, with a single chromosome and recombination by "
        "gene conversion only."
    ),
    "PorDig": (
        "Porygon is made entirely of program code. It is haploid, its eight "
        "chromosomes have lengths that are powers of two, and (thanks to "
        "error-correcting codes) it hardly ever mutates."
    ),
    "MewPri": (
        "Mew is said to carry the genetic code of every other species, so it "
        "has 151 small chromosomes."
    ),
    "MewArt": (
        "Mewtwo was cloned from Mew, and very few individuals have ever " "existed."
    ),
}

# Genetic maps, for the flagship species only. The maps themselves are
# simulated by maintenance/main.py and bundled with the package.
_AUTOSOMES = [str(j) for j in range(1, 26)]
GENETIC_MAPS = {
    "PikVol": [
        {
            "id": "OakCrosses_PikVol1",
            "description": "Pedigree-based map from Professor Oak's laboratory crosses",
            "long_description": """
                A coarse, sex-averaged genetic map in windows of one megabase
                for the autosomes and the X chromosome, in the style of a map
                built from crossovers observed in laboratory pedigrees. The
                map is simulated: recombination rates follow a random walk
                along each chromosome, with suppressed recombination around
                the centromere, and are scaled so that the mean rate of each
                chromosome matches the species definition.
            """,
            "file_pattern": "OakCrosses_PikVol1_chr{id}.txt",
            "chromosomes": _AUTOSOMES + ["X"],
            "window": 1_000_000,
            "roughness": 0.25,
            "hotspots": 0,
        },
        {
            "id": "ViridianLD_PikVol1",
            "description": "LD-based map from wild Pikachu of Viridian Forest",
            "long_description": """
                A fine-scale genetic map of the autosomes in windows of 100
                kilobases, in the style of a map inferred from patterns of
                linkage disequilibrium in a wild sample. The map is
                simulated: recombination rates follow a random walk along
                each chromosome with occasional hotspots and suppressed
                recombination around the centromere, and are scaled so that
                the mean rate of each chromosome matches the species
                definition.
            """,
            "file_pattern": "ViridianLD_PikVol1_chr{id}.txt",
            "chromosomes": _AUTOSOMES,
            "window": 100_000,
            "roughness": 0.5,
            "hotspots": 0.03,
        },
    ],
}

# DFEs in addition to the Gamma_O96 DFE that every species has.
EXTRA_DFES = {
    "PikVol": [
        {
            "id": "LogNormal_O96",
            "description": "Deleterious log-normal DFE",
            "long_description": """
                A neutral class of mutations together with a class of
                partially recessive deleterious mutations whose selection
                coefficients are log-normally distributed.
            """,
            "dominance_coeff": 0.3,
            "distribution_type": "ln",
            "distribution_args": [-5.0, 2.0],
            "proportions": [0.25, 0.75],
        },
    ],
    "BulSem": [
        {
            "id": "GammaRecessive_O96",
            "description": "Recessive deleterious Gamma DFE",
            "long_description": """
                A neutral class of mutations together with a class of
                almost completely recessive deleterious mutations whose
                selection coefficients are Gamma distributed.
            """,
            "dominance_coeff": 0.05,
            "distribution_type": "g",
            "distribution_args": [-0.02, 0.25],
            "proportions": [0.4, 0.6],
        },
    ],
}

_FOSSILS = {
    138: ("HelixFossil", "a Helix Fossil"),
    139: ("HelixFossil", "a Helix Fossil"),
    140: ("DomeFossil", "a Dome Fossil"),
    141: ("DomeFossil", "a Dome Fossil"),
    142: ("OldAmber", "a piece of Old Amber"),
}
for _dex, _name, _fossil in [
    (345, "RootFossil", "a Root Fossil"),
    (347, "ClawFossil", "a Claw Fossil"),
    (408, "SkullFossil", "a Skull Fossil"),
    (410, "ArmorFossil", "an Armor Fossil"),
    (564, "CoverFossil", "a Cover Fossil"),
    (566, "PlumeFossil", "a Plume Fossil"),
    (696, "JawFossil", "a Jaw Fossil"),
    (698, "SailFossil", "a Sail Fossil"),
]:
    # The fossil is that of the base form, and its evolution shares it.
    _FOSSILS[_dex] = _FOSSILS[_dex + 1] = (_name, _fossil)
# The four fossil species of Galar are each put together from the halves of
# two different animals.
for _dex in range(880, 884):
    _FOSSILS[_dex] = ("FossilChimera", "two fossils that did not belong together")
# Where fossils are revived in each region: in full, and in short.
_LABORATORIES = {
    1: ("the Cinnabar Island laboratory", "the Cinnabar laboratory"),
    3: ("the Devon Corporation in Rustboro City", "the Devon Corporation"),
    4: ("the Oreburgh Mining Museum", "the Oreburgh Mining Museum"),
    5: ("the Nacrene Museum", "the Nacrene Museum"),
    6: ("the Ambrette Fossil Lab", "the Ambrette Fossil Lab"),
    8: ("a roadside tent on Route 6", "a tent on Route 6"),
}
_ROOSTS = {
    144: ("the Seafoam Islands", "SeafoamIslands"),
    145: ("the abandoned Power Plant", "PowerPlant"),
    146: ("Victory Road", "VictoryRoad"),
    150: ("Cerulean Cave", "CeruleanCave"),
    151: ("the jungle where it was first sighted", "Jungle"),
}


def _default_model(p, params):
    """
    The single-population model that every species has, chosen according to
    how common the species is.
    """
    rng = random.Random(f"stdpokesim:model:{p.dex}")
    N = params["population_size"]
    category = p.category
    region = p.gen.region
    suffix = p.gen.suffix
    kanto = {
        "name": region,
        "description": f"Wild {p.name} of the {region} region",
        "size": N,
    }
    if category in ("abundant", "common"):
        T = int(N * rng.uniform(0.01, 0.03))
        N_anc = int(N / rng.randint(5, 15))
        return {
            "id": f"{region}Expansion_1{suffix}",
            "description": f"Single population expansion across {region}",
            "long_description": f"""
                {p.name} is found almost everywhere in {region}. In this model
                a single population of {N} individuals expanded from an
                ancestral population of {N_anc} individuals {T} generations
                ago.
            """,
            "populations": [kanto],
            "events": [("size", T, region, N_anc)],
        }
    if category == "uncommon":
        T1 = int(N * rng.uniform(0.005, 0.015))
        T2 = T1 + int(N * rng.uniform(0.01, 0.03))
        N_bottle = int(N / rng.randint(15, 30))
        N_anc = int(N * rng.uniform(1.5, 3))
        return {
            "id": f"{region}Bottleneck_1{suffix}",
            "description": "Single population with an ancient bottleneck",
            "long_description": f"""
                A single population of {N} {p.name}, which recovered
                {T1} generations ago from a bottleneck of {N_bottle}
                individuals. The bottleneck began {T2} generations ago, in
                an ancestral population of {N_anc} individuals.
            """,
            "populations": [kanto],
            "events": [
                ("size", T1, region, N_bottle),
                ("size", T2, region, N_anc),
            ],
        }
    if category in ("scarce", "rare"):
        T = int(N * rng.uniform(0.02, 0.06))
        N_anc = int(N * rng.randint(3, 8))
        return {
            "id": f"{region}Decline_1{suffix}",
            "description": "Single population in decline",
            "long_description": f"""
                {p.name} is hard to find in the wild. In this model a single
                population of {N} individuals is what remains of an
                ancestral population of {N_anc} individuals, which
                declined {T} generations ago.
            """,
            "populations": [kanto],
            "events": [("size", T, region, N_anc)],
        }
    if category == "fossil":
        name, fossil = _FOSSILS[p.dex]
        laboratory, short_laboratory = _LABORATORIES[p.generation]
        N_anc = int(rng.uniform(50_000, 200_000))
        return {
            "id": f"{name}_2{suffix}",
            "description": "Revival from fossil DNA, with ancient samples",
            "long_description": f"""
                {p.name} was extinct until it was revived from
                {fossil} at {laboratory}. The Revived
                population of {N} individuals was founded 10 generations
                ago by 4 individuals, which were drawn from the Ancient
                population of {N_anc} individuals. Time is measured
                in generations along lineages, so the ages spent as a fossil
                do not count. Samples from the Ancient population are taken
                12 generations ago by default, which makes them ancient
                samples.
            """,
            "populations": [
                {
                    "name": "Revived",
                    "description": f"{p.name} revived at {short_laboratory}",
                    "size": N,
                },
                {
                    "name": "Ancient",
                    "description": f"{p.name} before its extinction",
                    "size": N_anc,
                    "sampling_time": 12,
                },
            ],
            "events": [
                ("size", 8, "Revived", 4),
                ("merge", 10, "Revived", "Ancient"),
            ],
        }
    assert category == "legendary"
    if p.dex in _ROOSTS:
        place, name = _ROOSTS[p.dex]
    else:
        place, name = f"the {region} region", region
    # The collapse is recent on the scale of the population that is left
    # (between a half and two times its size, in generations), so that much
    # of the diversity of the ancestral population is still there to be
    # sampled. A collapse long ago would leave nothing to look at.
    T = max(4, int(rng.uniform(500, 2000) / 1000 * N))
    N_anc = 4 * int(rng.uniform(1000, 5000))
    return {
        "id": f"{name}Relict_1{suffix}",
        "description": f"Relict population of a {p.status or 'legendary'} species",
        "long_description": f"""
            Hardly anyone has seen {p.name}. In this model the {N}
            individuals of {place} are the relict of a population of
            {N_anc} individuals, which collapsed {T} generations ago.
        """,
        "populations": [
            {
                "name": name,
                "description": f"{p.name} of {place}",
                "size": N,
            }
        ],
        "events": [("size", T, name, N_anc)],
    }


###########################################################################
#
# Pikachu. These models play the role that the human out-of-Africa models
# play in stdpopsim: multiple populations, growth, migration and admixture.
#
###########################################################################

_VIRIDIAN = {
    "name": "Viridian",
    "description": "Wild Pikachu of Viridian Forest",
}
_POWER_PLANT = {
    "name": "PowerPlant",
    "description": "Wild Pikachu of the abandoned Power Plant",
}
_PALLET = {
    "name": "Pallet",
    "description": "Pikachu bred at Professor Oak's laboratory in Pallet Town",
}
_VERMILION = {
    "name": "Vermilion",
    "description": "Admixed Pikachu released by trainers around Vermilion City",
}

# Ancestral, Viridian, colonist and founder sizes.
_N_A = 8000
_N_VIR = 14000
_N_B = 2500
_N_PP0 = 1200
_N_PAL0 = 600
# Growth rates of the two derived populations.
_R_PP = 0.003
_R_PAL = 0.004
# Times of the ancestral expansion, the colonisation and the split.
_T_A = 6000
_T_B = 3500
_T_SPLIT = 900
_M_VIR_B = 2e-4
_M_VIR_PP = 3e-5
_M_VIR_PAL = 2e-5
_M_PP_PAL = 1e-4


def _grow(size, rate, time):
    return int(round(size * math.exp(rate * time)))


def _out_of_viridian_3():
    return {
        "id": "OutOfViridian_3O96",
        "description": "Three population out-of-Viridian",
        "long_description": f"""
            Pikachu spread out of Viridian Forest. The ancestral population
            of {_N_A} individuals expanded to {_N_VIR} individuals
            {_T_A} generations ago. {_T_B} generations ago {_N_B}
            colonists left the forest, and {_T_SPLIT} generations ago they
            split into the Power Plant population and the population that
            is now bred in Pallet Town, both of which have grown
            exponentially since. There is symmetric migration between all
            populations throughout.
        """,
        "populations": [
            {**_VIRIDIAN, "size": _N_VIR},
            {
                **_POWER_PLANT,
                "size": _grow(_N_PP0, _R_PP, _T_SPLIT),
                "growth_rate": _R_PP,
            },
            {
                **_PALLET,
                "size": _grow(_N_PAL0, _R_PAL, _T_SPLIT),
                "growth_rate": _R_PAL,
            },
        ],
        "migration": [
            ("Viridian", "PowerPlant", _M_VIR_PP),
            ("Viridian", "Pallet", _M_VIR_PAL),
            ("PowerPlant", "Pallet", _M_PP_PAL),
        ],
        "events": [
            ("merge", _T_SPLIT, "Pallet", "PowerPlant"),
            ("migration", _T_SPLIT, "Viridian", "Pallet", 0),
            ("migration", _T_SPLIT, "PowerPlant", "Pallet", 0),
            ("migration", _T_SPLIT, "Viridian", "PowerPlant", _M_VIR_B),
            ("size", _T_SPLIT, "PowerPlant", _N_B),
            ("merge", _T_B, "PowerPlant", "Viridian"),
            ("migration", _T_B, "Viridian", "PowerPlant", 0),
            ("size", _T_A, "Viridian", _N_A),
        ],
        # The rate assumed when the model was fitted, which is a little
        # lower than the current estimate for the species.
        "mutation_rate": 2.5e-8,
    }


def _out_of_viridian_2():
    T = 1200
    N0 = 1000
    r = 0.0025
    m = 5e-5
    return {
        "id": "OutOfViridian_2O96",
        "description": "Two population out-of-Viridian",
        "long_description": f"""
            A simpler history of how Pikachu spread out of Viridian Forest.
            The ancestral population of {_N_A} individuals expanded to
            {_N_VIR} individuals {_T_A} generations ago. {T} generations
            ago {N0} individuals founded the Power Plant population, which
            has grown exponentially since. There is symmetric migration
            between the two populations.
        """,
        "populations": [
            {**_VIRIDIAN, "size": _N_VIR},
            {**_POWER_PLANT, "size": _grow(N0, r, T), "growth_rate": r},
        ],
        "migration": [("Viridian", "PowerPlant", m)],
        "events": [
            ("merge", T, "PowerPlant", "Viridian"),
            ("migration", T, "Viridian", "PowerPlant", 0),
            ("size", _T_A, "Viridian", _N_A),
        ],
    }


def _vermilion_admixture_4():
    spec = _out_of_viridian_3()
    T = 12
    N0 = 3000
    r = 0.05
    spec.update(
        {
            "id": "VermilionAdmixture_4O96",
            "description": "Vermilion admixture",
            "long_description": f"""
                The three population out-of-Viridian model, with an admixed
                population around Vermilion City that was founded {T}
                generations ago by {N0} Pikachu released by trainers:
                one sixth from Viridian Forest, one third from the Power
                Plant and one half from Pallet Town. The admixed population
                has grown exponentially since.
            """,
        }
    )
    spec["populations"] = spec["populations"] + [
        {**_VERMILION, "size": _grow(N0, r, T), "growth_rate": r}
    ]
    spec["events"] = [
        ("pulse", T, "Vermilion", "Viridian", 1 / 6),
        ("pulse", T, "Vermilion", "PowerPlant", 2 / 5),
        ("pulse", T, "Vermilion", "Pallet", 1.0),
    ] + spec["events"]
    return spec


def _zigzag_1():
    # The size zigzags between these two values, changing exponentially
    # over epochs that get four times longer each time.
    high, low = 15000, 1500
    times = [30 * 4**j for j in range(7)]
    events = []
    for j in range(6):
        start, end = (high, low) if j % 2 == 0 else (low, high)
        rate = math.log(start / end) / (times[j + 1] - times[j])
        events.append(("size", times[j], "Viridian", start, rate))
    events.append(("size", times[-1], "Viridian", high))
    return {
        "id": "Zigzag_1O96",
        "description": "Periodic growth and decline",
        "long_description": f"""
            A single population whose size zigzags between {high} and {low}
            individuals: Pikachu numbers are said to boom and crash with the
            thunderstorms over Viridian Forest. The size changes
            exponentially over six epochs, each four times as long as the
            one after it, starting {times[-1]} generations ago and ending
            {times[0]} generations ago. A model for testing methods that
            infer population size history.
        """,
        "populations": [{**_VIRIDIAN, "size": high}],
        "events": events,
    }


###########################################################################
#
# Other species with a story.
#
###########################################################################


def _cave_network(p, params, caves):
    N = params["population_size"]
    names = {
        "MtMoon": "Mt. Moon",
        "RockTunnel": "Rock Tunnel",
        "SeafoamIslands": "the Seafoam Islands",
        "VictoryRoad": "Victory Road",
    }
    sizes = [int(N * f) for f in (0.4, 0.25, 0.15, 0.2)]
    m = 1e-5
    T1 = int(N * 0.02)
    T2 = int(N * 0.06)
    T3 = int(N * 0.15)
    populations = [
        {"name": cave, "description": f"{p.name} of {names[cave]}", "size": size}
        for cave, size in zip(caves, sizes)
    ]
    migration = []
    events = []
    for j, a in enumerate(caves):
        for b in caves[j + 1 :]:
            migration.append((a, b, m))
    # All but the first two caves were colonised from the second cave, which
    # was itself colonised from the first.
    for cave in caves[2:]:
        events.append(("merge", T1, cave, caves[1]))
        for other in caves:
            if other != cave:
                events.append(("migration", T1, other, cave, 0))
    events.append(("merge", T2, caves[1], caves[0]))
    events.append(("migration", T2, caves[0], caves[1], 0))
    events.append(("size", T3, caves[0], int(N * 0.2)))
    others = " and ".join(names[c] for c in caves[2:])
    return {
        "id": f"CaveNetwork_{len(caves)}O96",
        "description": "Cave populations connected by migration",
        "long_description": f"""
            {p.name} lives in the caves of Kanto. The ancestral population
            of {names[caves[0]]} expanded {T3} generations ago and colonised
            {names[caves[1]]} {T2} generations ago, from where {others}
            {"were" if len(caves) > 3 else "was"} colonised {T1}
            generations ago. All of the caves exchange migrants at a rate
            of {m} per generation.
        """,
        "populations": populations,
        "migration": migration,
        "events": events,
    }


def _eeveelution(p, params):
    N = params["population_size"]
    T = 500
    founders = 200
    N_derived = int(N / 3)
    forms = [
        ("Vaporeon", "a Water Stone"),
        ("Jolteon", "a Thunder Stone"),
        ("Flareon", "a Fire Stone"),
    ]
    populations = [
        {"name": "Eevee", "description": "Eevee that have not evolved", "size": N}
    ]
    events = []
    for name, stone in forms:
        populations.append(
            {
                "name": name,
                "description": f"Lineage that evolved into {name} with {stone}",
                "size": N_derived,
            }
        )
        events.append(("size", T - 50, name, founders))
    for name, _ in forms:
        events.append(("merge", T, name, "Eevee"))
    events.append(("size", 10 * T, "Eevee", 3 * N))
    return {
        "id": "Eeveelution_4O96",
        "description": "Radiation into three evolved forms",
        "long_description": f"""
            Eevee has an unstable genetic code and evolves into different
            forms when exposed to different stones. In this model three
            lineages of {founders} founders each split from the Eevee
            population of {N} individuals {T} generations ago, and
            each grew to {N_derived} individuals 50 generations later.
            There is no migration after the split. The Eevee population
            itself declined from {3 * N} individuals {10 * T}
            generations ago.
        """,
        "populations": populations,
        "events": events,
    }


def _cinnabar_cloning(p, params):
    N = params["population_size"]
    return {
        "id": "CinnabarCloning_2O96",
        "description": "Cloning of Mewtwo from Mew",
        "long_description": f"""
            Mewtwo was cloned from Mew by the scientists of Cinnabar Island.
            The Mewtwo population of {N} individuals was founded 3
            generations ago by a single individual from the Mew population
            of 100 individuals, which is itself the relict of a population
            of 3000 individuals that collapsed 1500 generations ago.
        """,
        "populations": [
            {
                "name": "Mewtwo",
                "description": "Mewtwo of Cerulean Cave",
                "size": N,
            },
            {
                "name": "Mew",
                "description": "Mew, from which Mewtwo was cloned",
                "size": 100,
            },
        ],
        "events": [
            ("size", 2, "Mewtwo", 1),
            ("merge", 3, "Mewtwo", "Mew"),
            ("size", 1500, "Mew", 3000),
        ],
    }


def _safari_zone(p, params):
    N = params["population_size"]
    events = []
    sizes = [(5, 0.3), (20, 0.6), (80, 1.5), (300, 4), (1200, 9), (5000, 6)]
    for time, factor in sizes:
        events.append(("size", time, "SafariZone", int(N * factor)))
    return {
        "id": "SafariZone_1O96",
        "description": "Piecewise constant decline in the Safari Zone",
        "long_description": f"""
            Tauros roams the Safari Zone in herds, and has been declining
            ever since the Safari Game opened. The population has a
            piecewise constant size over seven epochs, from {int(N * 6)}
            individuals more than 5000 generations ago to
            {N} individuals now. This model was inferred under its own
            mutation and recombination rates, which differ from those of
            the species.
        """,
        "populations": [
            {
                "name": "SafariZone",
                "description": "Tauros herds of the Safari Zone",
                "size": N,
            }
        ],
        "events": events,
        "mutation_rate": 1.1e-8,
        "recombination_rate": 9e-9,
    }


def _route_blockade(p, params):
    N = params["population_size"]
    return {
        "id": "RouteBlockade_2O96",
        "description": "Two isolated sleeping populations",
        "long_description": f"""
            Snorlax is mostly seen asleep in the middle of the road. The
            populations blocking Route 12 and Route 16 each have
            {int(N / 2)} individuals and have not exchanged migrants since
            they split from an ancestral population of {3 * N} individuals
            400 generations ago.
        """,
        "populations": [
            {
                "name": "Route12",
                "description": "Snorlax of Route 12",
                "size": int(N / 2),
            },
            {
                "name": "Route16",
                "description": "Snorlax of Route 16",
                "size": int(N / 2),
            },
        ],
        "events": [
            ("merge", 400, "Route16", "Route12"),
            ("size", 400, "Route12", 3 * N),
        ],
    }


def _single(p, params, id, description, long_description, name, pop, events):
    return {
        "id": id,
        "description": description,
        "long_description": long_description,
        "populations": [
            {"name": name, "description": pop, "size": params["population_size"]}
        ],
        "events": [(kind, time, name, size) for kind, time, size in events],
    }


def _moon_stone(p, params):
    N = params["population_size"]
    return _single(
        p,
        params,
        "MoonStone_1O96",
        "Founder event at Mt. Moon",
        f"""
        Clefairy is said to have arrived at Mt. Moon on a meteorite. The
        population of {N} individuals descends from 20 founders, which
        arrived 3000 generations ago from an ancestral population of
        {5 * N} individuals and only began to grow 50 generations later.
        """,
        "MtMoon",
        "Clefairy of Mt. Moon",
        [("size", 2950, 20), ("size", 3000, 5 * N)],
    )


def _lavender_orphans(p, params):
    N = params["population_size"]
    return _single(
        p,
        params,
        "LavenderOrphans_1O96",
        "Recent population crash",
        f"""
        Cubone numbers crashed when poachers came to Lavender Town. The
        population of {N} individuals was ten times as large until 10
        generations ago.
        """,
        "Lavender",
        "Cubone of the Pokemon Tower in Lavender Town",
        [("size", 10, 10 * N)],
    )


def _pokemon_tower(p, params):
    N = params["population_size"]
    return _single(
        p,
        params,
        "PokemonTower_1O96",
        "Expansion in the Pokemon Tower",
        f"""
        Gastly haunts the Pokemon Tower of Lavender Town. The population of
        {N} individuals was founded 700 generations ago, when the tower was
        built, by 100 individuals from an ancestral population of
        {int(N / 4)} individuals.
        """,
        "PokemonTower",
        "Gastly of the Pokemon Tower in Lavender Town",
        [("size", 650, 100), ("size", 700, int(N / 4))],
    )


def _game_corner(p, params):
    N = params["population_size"]
    return _single(
        p,
        params,
        "GameCorner_1O96",
        "Recent origin from a single prototype",
        f"""
        Porygon was created by Silph Co. and is given out as a prize at the
        Celadon Game Corner. All {N} individuals descend from a single
        prototype that was first compiled 30 generations ago.
        """,
        "Celadon",
        "Porygon given out at the Celadon Game Corner",
        [("size", 30, 1)],
    )


def _branching(p, params, name, description, story, forms, founders=150, T=400):
    """
    A species whose individuals come in several forms, or evolve along
    several branches: each form split from the base population.
    """
    N = params["population_size"]
    N_form = int(N / (len(forms) + 1))
    base = p.genus
    populations = [
        {
            "name": base,
            "description": f"{p.name} of the {p.gen.region} region",
            "size": N,
        }
    ]
    events = []
    for form, what in forms:
        populations.append({"name": form, "description": what, "size": N_form})
        events.append(("size", T - 40, form, founders))
    for form, _ in forms:
        events.append(("merge", T, form, base))
    events.append(("size", 8 * T, base, 2 * N))
    return {
        "id": f"{name}_{len(forms) + 1}{p.gen.suffix}",
        "description": description,
        "long_description": f"""
            {story} In this model {len(forms)} lineages of {founders}
            founders each split from the {p.name} population of {N}
            individuals {T} generations ago, and each grew to {N_form}
            individuals 40 generations later. There is no migration after
            the split. The {p.name} population itself declined from
            {2 * N} individuals {8 * T} generations ago.
        """,
        "populations": populations,
        "events": events,
    }


# One model for each of the later generations, keyed by Pokedex number.
_BRANCHING = {
    236: (
        "FightingDojo",
        "Three schools of fighting",
        "Tyrogue grows into one of three fighters, depending on how it trains.",
        [
            ("Hitmonlee", "Lineage that trained its attack and kicks"),
            ("Hitmonchan", "Lineage that trained its defence and punches"),
            ("Hitmontop", "Lineage that trained both equally and spins"),
        ],
    ),
    265: (
        "CocoonFork",
        "Two kinds of cocoon",
        "Nobody can tell which of two cocoons a Wurmple will spin.",
        [
            ("Silcoon", "Lineage that spins a white cocoon"),
            ("Cascoon", "Lineage that spins a purple cocoon"),
        ],
    ),
    412: (
        "ThreeCloaks",
        "Three cloaks for three habitats",
        "Burmy covers itself with whatever is at hand where it lives.",
        [
            ("PlantCloak", "Burmy of the forests, cloaked in leaves"),
            ("SandyCloak", "Burmy of the caves, cloaked in sand"),
            ("TrashCloak", "Burmy of the towns, cloaked in litter"),
        ],
    ),
    585: (
        "FourSeasons",
        "Four seasonal forms",
        "Deerling changes its coat with the season in which it was born.",
        [
            ("Spring", "Deerling born in spring"),
            ("Summer", "Deerling born in summer"),
            ("Autumn", "Deerling born in autumn"),
            ("Winter", "Deerling born in winter"),
        ],
    ),
    710: (
        "PumpkinSizes",
        "Three sizes",
        "Pumpkaboo comes in sizes, and the sizes do not interbreed.",
        [
            ("Small", "Small Pumpkaboo"),
            ("Large", "Large Pumpkaboo"),
            ("Super", "Super Size Pumpkaboo"),
        ],
    ),
    744: (
        "TimeOfDay",
        "Three forms for three times of day",
        "Rockruff takes a different form depending on the hour it evolves.",
        [
            ("Midday", "Lineage that evolves in daylight"),
            ("Midnight", "Lineage that evolves at night"),
            ("Dusk", "Lineage that evolves at dusk"),
        ],
    ),
    840: (
        "SweetAndTart",
        "Two kinds of apple",
        "Applin lives in an apple, and what it becomes depends on the apple.",
        [
            ("Tart", "Lineage of tart apples, which evolves into Flapple"),
            ("Sweet", "Lineage of sweet apples, which evolves into Appletun"),
        ],
    ),
    935: (
        "ArmorSchism",
        "Two suits of armor",
        "Charcadet evolves when it is given one of two suits of armor.",
        [
            ("Auspicious", "Lineage that evolves into Armarouge"),
            ("Malicious", "Lineage that evolves into Ceruledge"),
        ],
    ),
}

_SPECIAL = {
    "PikVol": lambda p, params: [
        _out_of_viridian_3(),
        _out_of_viridian_2(),
        _vermilion_admixture_4(),
        _zigzag_1(),
    ],
    "ZubCav": lambda p, params: [
        _cave_network(
            p, params, ["MtMoon", "RockTunnel", "SeafoamIslands", "VictoryRoad"]
        )
    ],
    "GeoLap": lambda p, params: [
        _cave_network(p, params, ["MtMoon", "RockTunnel", "VictoryRoad"])
    ],
    "EevIns": lambda p, params: [_eeveelution(p, params)],
    "MewArt": lambda p, params: [_cinnabar_cloning(p, params)],
    "TauGre": lambda p, params: [_safari_zone(p, params)],
    "SnoDor": lambda p, params: [_route_blockade(p, params)],
    "CleLun": lambda p, params: [_moon_stone(p, params)],
    "CubSol": lambda p, params: [_lavender_orphans(p, params)],
    "GasGas": lambda p, params: [_pokemon_tower(p, params)],
    "PorDig": lambda p, params: [_game_corner(p, params)],
}


###########################################################################
#
# The scenarios. Besides its default model, every ordinary species has one
# of the classic scenarios of population genetics, so that between them the
# species of the catalog cover most of the histories that people study and
# test methods on. Which scenario a species gets, and its numbers, are
# drawn at random (but always the same) for each species; times and
# migration rates are set relative to the population size, so that every
# scenario leaves a signal that can be seen in data.
#
###########################################################################


def _sig(x, digits=3):
    return float(f"{x:.{digits - 1}e}")


def _isolation_migration(p, N, rng, suffix):
    N1, N2 = int(N * rng.uniform(0.4, 0.8)), int(N * rng.uniform(0.2, 0.6))
    T = int(N * rng.uniform(0.2, 1.0))
    M = round(rng.uniform(0.2, 5), 1)
    m = _sig(M / (4 * N))
    return {
        "id": f"IsolationMigration_2{suffix}",
        "description": "Isolation with migration",
        "long_description": f"""
            Two populations of {N1} and {N2} {p.name} that split {T}
            generations ago from an ancestral population of {N}
            individuals, and have exchanged migrants ever since at a rate
            of {m} per generation (4Nm = {M} for the ancestral size).
        """,
        "populations": [
            {"name": "North", "description": f"Northern {p.name}", "size": N1},
            {"name": "South", "description": f"Southern {p.name}", "size": N2},
        ],
        "migration": [("North", "South", m)],
        "events": [
            ("merge", T, "South", "North"),
            ("migration", T, "North", "South", 0),
            ("size", T, "North", N),
        ],
    }


def _secondary_contact(p, N, rng, suffix):
    N1, N2 = int(N * rng.uniform(0.4, 0.8)), int(N * rng.uniform(0.4, 0.8))
    T = int(N * rng.uniform(0.5, 1.5))
    T_contact = max(5, int(T * rng.uniform(0.02, 0.1)))
    M = round(rng.uniform(2, 10), 1)
    m = _sig(M / (4 * N))
    return {
        "id": f"SecondaryContact_2{suffix}",
        "description": "Secondary contact after isolation",
        "long_description": f"""
            Two populations of {N1} and {N2} {p.name} that split {T}
            generations ago from an ancestral population of {N}
            individuals and were completely isolated until they met again
            {T_contact} generations ago. Since then they have exchanged
            migrants at a rate of {m} per generation.
        """,
        "populations": [
            {"name": "East", "description": f"Eastern {p.name}", "size": N1},
            {"name": "West", "description": f"Western {p.name}", "size": N2},
        ],
        "migration": [("East", "West", m)],
        "events": [
            ("migration", T_contact, "East", "West", 0),
            ("merge", T, "West", "East"),
            ("size", T, "East", N),
        ],
    }


def _stepping_stone(p, N, rng, suffix):
    n = 5
    N_deme = int(N / n)
    T = int(N * rng.uniform(0.3, 1.0))
    M = round(rng.uniform(1, 10), 1)
    m = _sig(M / (4 * N_deme))
    names = [f"Route{j}" for j in range(1, n + 1)]
    pairs = list(zip(names[:-1], names[1:]))
    events = [("merge", T, name, names[0]) for name in names[1:]]
    events += [("migration", T, a, b, 0) for a, b in pairs]
    events.append(("size", T, names[0], N))
    return {
        "id": f"SteppingStone_{n}{suffix}",
        "description": "Stepping stones along a line of routes",
        "long_description": f"""
            Five populations of {N_deme} {p.name} each, strung out along
            a line of routes. Each exchanges migrants only with its
            neighbours, at a rate of {m} per generation (4Nm = {M}), so
            populations that are further apart are more different:
            isolation by distance. All five descend from a single
            population of {N} individuals that broke up {T} generations
            ago.
        """,
        "populations": [
            {
                "name": name,
                "description": f"{p.name} of the {j + 1}. route along the line",
                "size": N_deme,
            }
            for j, name in enumerate(names)
        ],
        "migration": [(a, b, m) for a, b in pairs],
        "events": events,
    }


def _island_founder(p, N, rng, suffix):
    founders = int(rng.uniform(10, 100))
    T = int(rng.uniform(50, 500))
    r = _sig(math.log(N / 5 / founders) / T)
    N_island = _grow(founders, r, T)
    m = _sig(rng.uniform(0.1, 1) / (4 * N_island))
    return {
        "id": f"IslandFounder_2{suffix}",
        "description": "Founding of an island population",
        "long_description": f"""
            A mainland population of {N} {p.name}, and an island that was
            colonised {T} generations ago by {founders} founders. The
            island population has grown exponentially since, to {N_island}
            individuals, and exchanges a few migrants with the mainland
            (a rate of {m} per generation).
        """,
        "populations": [
            {"name": "Mainland", "description": f"{p.name} of the mainland", "size": N},
            {
                "name": "Island",
                "description": f"{p.name} of the island",
                "size": N_island,
                "growth_rate": r,
            },
        ],
        "migration": [("Mainland", "Island", m)],
        "events": [
            ("merge", T, "Island", "Mainland"),
            ("migration", T, "Mainland", "Island", 0),
        ],
    }


def _ghost_introgression(p, N, rng, suffix):
    T_pulse = int(N * rng.uniform(0.02, 0.1))
    T1 = int(N * rng.uniform(0.2, 0.6))
    T2 = int(T1 * rng.uniform(2, 4))
    f = round(rng.uniform(0.01, 0.08), 3)
    return {
        "id": f"GhostIntrogression_3{suffix}",
        "description": "Introgression from an unsampled lineage",
        "long_description": f"""
            Two sister populations of {p.name} that split {T1} generations
            ago, one of which received {100 * f:.1f}% of its ancestry
            {T_pulse} generations ago from a third lineage that had
            split off {T2} generations ago. That third lineage, the
            Ghost, is in the model so that it can be left unsampled, as
            archaic lineages usually are.
        """,
        "populations": [
            {
                "name": "Recipient",
                "description": f"{p.name} with ancestry from the ghost lineage",
                "size": N,
            },
            {
                "name": "Sister",
                "description": f"{p.name} without that ancestry",
                "size": int(N / 2),
            },
            {
                "name": "Ghost",
                "description": f"A lineage of {p.name} that is not usually sampled",
                "size": int(N / 4),
            },
        ],
        "events": [
            ("pulse", T_pulse, "Recipient", "Ghost", f),
            ("merge", T1, "Sister", "Recipient"),
            ("merge", T2, "Ghost", "Recipient"),
            ("size", T2, "Recipient", N),
        ],
    }


def _serial_founder(p, N, rng, suffix):
    T = int(N * rng.uniform(0.02, 0.08))
    gap = max(1, T // 10)
    founders = int(rng.uniform(20, 200))
    names = ["Origin", "Step1", "Step2", "Step3"]
    sizes = [N, int(N / 2), int(N / 3), int(N / 4)]
    events = []
    for j in (3, 2, 1):
        when = (4 - j) * T
        events.append(("size", when - gap, names[j], founders))
        events.append(("merge", when, names[j], names[j - 1]))
    return {
        "id": f"SerialFounder_4{suffix}",
        "description": "Range expansion by serial founder events",
        "long_description": f"""
            {p.name} spread from where it began in three steps. Each new
            population was founded from the one before it by {founders}
            individuals, {3 * T}, {2 * T} and {T} generations ago, and
            stayed that small for {gap} generations. Diversity falls with
            each step away from the origin.
        """,
        "populations": [
            {
                "name": name,
                "description": f"{p.name}, {j} founder events from the origin",
                "size": size,
            }
            for j, (name, size) in enumerate(zip(names, sizes))
        ],
        "events": events,
    }


def _admixture(p, N, rng, suffix):
    T_admix = int(rng.uniform(10, 200))
    T = int(N * rng.uniform(0.3, 1.0))
    f = round(rng.uniform(0.2, 0.5), 2)
    return {
        "id": f"Admixture_3{suffix}",
        "description": "Recent admixture between two diverged populations",
        "long_description": f"""
            Two populations of {p.name} that split {T} generations ago,
            and a hybrid population that formed {T_admix} generations ago
            with {100 * f:.0f}% of its ancestry from the second of them
            and the rest from the first.
        """,
        "populations": [
            {
                "name": "SourceA",
                "description": f"{p.name}, first source",
                "size": int(N / 2),
            },
            {
                "name": "SourceB",
                "description": f"{p.name}, second source",
                "size": int(N / 2),
            },
            {"name": "Hybrid", "description": f"Admixed {p.name}", "size": int(N / 4)},
        ],
        "events": [
            ("pulse", T_admix, "Hybrid", "SourceB", f),
            ("pulse", T_admix, "Hybrid", "SourceA", 1.0),
            ("merge", T, "SourceB", "SourceA"),
            ("size", T, "SourceA", N),
        ],
    }


def _boom_bust(p, N, rng, suffix):
    period = int(N * rng.uniform(0.02, 0.06))
    width = max(1, period // 10)
    N_bust = int(N / rng.uniform(15, 40))
    name = p.gen.region
    events = []
    for k in range(1, 5):
        events.append(("size", k * period - width, name, N_bust))
        events.append(("size", k * period, name, N))
    return {
        "id": f"BoomBust_1{suffix}",
        "description": "Recurrent bottlenecks",
        "long_description": f"""
            A population of {N} {p.name} that has crashed to {N_bust}
            individuals four times, once every {period} generations, for
            {width} generations each time. A test for methods that infer
            the history of population size.
        """,
        "populations": [
            {
                "name": name,
                "description": f"Wild {p.name} of the {name} region",
                "size": N,
            }
        ],
        "events": events,
    }


def _rapid_growth(p, N, rng, suffix):
    T = int(rng.uniform(100, 1000))
    N0 = int(N / rng.uniform(5, 30))
    r = _sig(math.log(N / N0) / T)
    name = p.gen.region
    return {
        "id": f"RapidGrowth_1{suffix}",
        "description": "Recent exponential growth",
        "long_description": f"""
            A population of {p.name} that was {N0} individuals until {T}
            generations ago, and has grown exponentially since at a rate
            of {r} per generation, to {_grow(N0, r, T)} individuals. This
            leaves an excess of rare variants.
        """,
        "populations": [
            {
                "name": name,
                "description": f"Wild {p.name} of the {name} region",
                "size": _grow(N0, r, T),
                "growth_rate": r,
            }
        ],
        "events": [("size", T, name, N0, 0)],
    }


SCENARIOS = [
    _isolation_migration,
    _secondary_contact,
    _stepping_stone,
    _island_founder,
    _ghost_introgression,
    _serial_founder,
    _admixture,
    _boom_bust,
    _rapid_growth,
]


def scenario(p, params):
    """
    The scenario of a species, or None for the species that there are too
    few of (the legendary and the fossil ones) and for the flagship, which
    has models of its own.
    """
    if p.category in ("legendary", "fossil") or p.id == "PikVol":
        return None
    rng = random.Random(f"stdpokesim:scenario:{p.dex}")
    build = rng.choice(SCENARIOS)
    return build(p, params["population_size"], rng, p.gen.suffix)


def extra_dfes(p, dfe):
    """
    The DFEs that a species has besides its Gamma DFE: one with a few
    beneficial mutations, one with recessive lethals, and any that are
    written out for it above.
    """
    suffix = p.gen.suffix
    gamma = {
        "dominance_coeff": 0.5,
        "distribution_type": "g",
        "distribution_args": [dfe["mean"], dfe["shape"]],
    }
    return (
        [
            {
                "id": f"PosNeg_{suffix}",
                "description": "Deleterious Gamma DFE with beneficial mutations",
                "long_description": f"""
                The Gamma DFE of this species, with one selected mutation
                in two hundred being beneficial instead: additive, with an
                exponentially distributed selection coefficient of mean
                {-dfe["mean"] / 2:g}. For simulating recurrent sweeps along
                with background selection.
            """,
                "classes": [
                    gamma,
                    {
                        "dominance_coeff": 0.5,
                        "distribution_type": "e",
                        "distribution_args": [-dfe["mean"] / 2],
                    },
                ],
                "proportions": [0.3, 0.6965, 0.0035],
            },
            {
                "id": f"Lethal_{suffix}",
                "description": "Deleterious Gamma DFE with recessive lethals",
                "long_description": """
                The Gamma DFE of this species, with one mutation in a
                hundred being a fully recessive lethal instead. For
                simulating inbreeding depression and genetic load.
            """,
                "classes": [
                    gamma,
                    {
                        "dominance_coeff": 0,
                        "distribution_type": "f",
                        "distribution_args": [-1],
                    },
                ],
                "proportions": [0.3, 0.69, 0.01],
            },
        ]
        + EXTRA_DFES.get(p.id, [])
    )


def demographic_models(p, params):
    """
    Returns the list of demographic model descriptions for the species.
    """
    models = [_default_model(p, params)]
    if p.id in _SPECIAL:
        models.extend(_SPECIAL[p.id](p, params))
    if p.dex in _BRANCHING:
        models.append(_branching(p, params, *_BRANCHING[p.dex]))
    extra = scenario(p, params)
    if extra is not None:
        models.append(extra)
    ids = [model["id"] for model in models]
    assert len(set(ids)) == len(ids)
    return models
