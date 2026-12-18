# stdpokesim

A library of population genetic simulation models for all 1025 species of the
nine generations.

`stdpokesim` is a fork of [stdpopsim](https://github.com/popsim-consortium/stdpopsim),
the community-maintained library of standard population genetic simulation
models, in which the catalog of real species has been replaced by a fictional
one. The simulation framework is unchanged: it uses
[msprime](https://tskit.dev/msprime) and [SLiM](https://messerlab.org/slim/)
and produces [tree sequences](https://tskit.dev/learn/).

```console
$ stdpokesim PikVol -c chr25 -d OutOfViridian_3O96 -o pikachu.trees \
    Viridian:5 PowerPlant:5 Pallet:5
```

```python
import stdpokesim

species = stdpokesim.get_species("EevIns")
model = species.get_demographic_model("Eeveelution_4O96")
contig = species.get_contig(length=5_000_000)
samples = {"Eevee": 5, "Vaporeon": 5, "Jolteon": 5, "Flareon": 5}
engine = stdpokesim.get_engine("msprime")
ts = engine.simulate(model, contig, samples, seed=133)
```

## What is in the catalog

**1025 species, 9 generations, 1952 demographic models.** Every species has a
genome, a default demographic model and three distributions of fitness effects,
and nearly every species also has one of nine classic scenarios. The
full list, generation by generation, is in [SPECIES.md](SPECIES.md).

| Generation | Region | Species | Numbers | IDs end in |
|---|---|---|---|---|
| I | Kanto | 151 | 001–151 | `O96` |
| II | Johto | 100 | 152–251 | `E99` |
| III | Hoenn | 135 | 252–386 | `B02` |
| IV | Sinnoh | 107 | 387–493 | `R06` |
| V | Unova | 156 | 494–649 | `J10` |
| VI | Kalos | 72 | 650–721 | `S13` |
| VII | Alola | 88 | 722–809 | `K16` |
| VIII | Galar | 96 | 810–905 | `M19` |
| IX | Paldea | 120 | 906–1025 | `S22` |

The generation of a species decides which region its default population lives
in and which professor its models and DFEs are attributed to: the models of a
Johto species end in `E99`, for Professor Elm (1999), as those of a Kanto
species end in `O96`.

Everything is invented. The names of the species, the types they had when they
were introduced, their evolutionary lines and whether they have separate sexes
are the only things taken from the source material; the genomes, rates,
population sizes and demographic histories are made up, by rules that keep
them biologically plausible:

- Generation times depend on the type of the species (Bug types breed twice a
  year, Ghost types once a century), and mutation rates per generation go up
  with generation time, as they do in real organisms.
- Population sizes depend on how common the species is, from a few hundred
  thousand for Rattata and Zubat down to a few dozen for the legendary birds.
  The expected diversity (4Nμ) of every ordinary species is roughly 0.01% to
  3%, and is listed in [SPECIES.md](SPECIES.md).
- Every chromosome has one crossover per meiosis, so short chromosomes
  recombine more per base. Grass and Bug types have gene conversion.
- Species have 4 to 16 autosomes, an X and a Y chromosome if they have
  separate sexes (no Y if only females are known), and a mitochondrial genome.

### Scenarios

So that the catalog covers the histories people actually study, each ordinary
species has one of nine scenarios besides its default model (about a hundred
species each), with times and migration rates scaled to its population size:

| Model ID | Scenario |
|---|---|
| `IsolationMigration_2` | Two populations that split and keep exchanging migrants |
| `SecondaryContact_2` | Isolation, then recent gene flow |
| `SteppingStone_5` | Five demes in a line: isolation by distance |
| `IslandFounder_2` | A founder event and exponential growth on an island |
| `GhostIntrogression_3` | A pulse of ancestry from a lineage that is not sampled |
| `SerialFounder_4` | Range expansion with a bottleneck at each step |
| `Admixture_3` | A recent hybrid population |
| `BoomBust_1` | Four recurrent bottlenecks |
| `RapidGrowth_1` | Recent exponential growth |

Each ID ends in the suffix of the generation, as in `SteppingStone_5E99`; find
the species with a given scenario in [SPECIES.md](SPECIES.md). Every species
also has three DFEs: `Gamma` (deleterious), `PosNeg` (with beneficial
mutations, for sweeps) and `Lethal` (with recessive lethals).

Some species are special:

| ID | Species | What is special |
|---|---|---|
| `PikVol` | Pikachu | The flagship: 25 autosomes, gene conversion, two genetic maps, exon and CDS annotations, and models with growth, migration and admixture (`OutOfViridian_3O96`, `OutOfViridian_2O96`, `VermilionAdmixture_4O96`, `Zigzag_1O96`) |
| `EevIns` | Eevee | `Eeveelution_4O96`: three lineages split off after exposure to different stones |
| `ZubCav`, `GeoLap` | Zubat, Geodude | `CaveNetwork` models: cave populations connected by migration |
| `KabDom`, `OmaHel`, `AerSuc`, ... | The fossils | Revived from fossil DNA, with ancient samples from before the extinction |
| `MewArt` | Mewtwo | `CinnabarCloning_2O96`: cloned from a single Mew |
| `MewPri` | Mew | 151 chromosomes, one for every species known at the time |
| `UnoCog` | Unown | 28 chromosomes, one for each of its shapes |
| `ArcFab` | Arceus | 18 chromosomes, one for each type |
| `TyrInf`, `DeeQui`, `AppHor`, ... | Tyrogue, Deerling, Applin, ... | One branching model in each later generation: lineages that split into the forms the species can take |
| `DitMut` | Ditto | Haploid, one chromosome, bacterial recombination (it reproduces by transformation) |
| `PorDig` | Porygon | Haploid, chromosome lengths are powers of two, almost no mutation |
| `TauGre` | Tauros | `SafariZone_1O96`: a model with its own mutation and recombination rates |
| `SnoDor` | Snorlax | `RouteBlockade_2O96`: two populations that have not moved in 400 generations |

The genetic maps and annotations of Pikachu are small simulated data sets
that are bundled with the package, so `stdpokesim` never downloads anything.

## Why

- **Teaching**, with species that students already know.
- **Testing** software built on stdpopsim against a small, self-contained
  catalog that works offline.
- **Benchmarking** inference methods on demographic histories that are not in
  anyone's training data.

It is of no use for learning about real organisms. For that, use
[stdpopsim](https://github.com/popsim-consortium/stdpopsim).

## Installation

`stdpokesim` needs Python 3.11 or later:

```console
$ python -m pip install stdpokesim
$ stdpokesim --help
```

Simulations with selection also need [SLiM](https://messerlab.org/slim/),
version 5.0 or later and earlier than 6.0.

## Documentation

The documentation is at [stdpokesim.readthedocs.io](https://stdpokesim.readthedocs.io):
a catalog page for every generation, a tutorial, and a description of how the
catalog is generated. To build it yourself:

```console
$ uv sync --group docs
$ make -C docs
```

and open `docs/_build/html/index.html`. The framework is that of stdpopsim, so
the [stdpopsim documentation](https://popsim-consortium.github.io/stdpopsim-docs/stable/index.html)
applies too, with `stdpopsim` replaced by `stdpokesim`.

## Development

The whole catalog is generated from the tables in `maintenance/pokedex.py` and
`maintenance/lore.py`:

```console
$ uv sync --group dev
$ python -m maintenance          # regenerate the catalog
$ python -m maintenance --check  # check that it is up to date
$ python -m pytest tests
```

Each demographic model is written twice by the generator, through two
different msprime interfaces, and the tests check that the two agree.

## Citing

`stdpokesim` is stdpopsim with a different catalog. If you use it in your
work, please cite the stdpopsim papers:

* [Adrion, et al. (2020)](https://doi.org/10.7554/eLife.54967)
* [Lauterbur, et al. (2023)](https://doi.org/10.7554/eLife.84874)
* [Gower, et al. (2025)](https://doi.org/10.1093/molbev/msaf236)

## Licence and trademarks

`stdpokesim` is distributed under the GNU General Public License v3, like
stdpopsim, whose authors (the PopSim Consortium) wrote the simulation
framework.

This is an unofficial fan project. Pokemon and the names of the species are
trademarks of Nintendo, Creatures Inc. and GAME FREAK inc., and this project is
not affiliated with, endorsed or sponsored by any of them. The catalog uses
those names and the types of the species and nothing else: there are no
images, sprites, sounds, statistics or text from the games in this repository
or in the installed package. The catalog pages of the HTML documentation show
a small sprite for each species, and the front page has some of them running
across a meadow. Those pictures are loaded from
[Pokémon Database](https://pokemondb.net/pokedex/all) when the page is viewed,
with a link and a credit; those images are © Nintendo/Game Freak.
