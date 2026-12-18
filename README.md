# stdpokesim

Population genetic simulation models for all 1025 Pokémon.

`stdpokesim` is a fork of [stdpopsim](https://github.com/popsim-consortium/stdpopsim)
in which the catalog of real species is replaced by a fictional one. The
framework is unchanged: simulations run with [msprime](https://tskit.dev/msprime)
or [SLiM](https://messerlab.org/slim/) and produce tree sequences.

```console
$ pip install stdpokesim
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

## The catalog

- **1025 species** in nine generations, each with a genome, a default
  demographic model and three DFEs.
- **1952 demographic models**. Nearly every species has one of nine classic
  scenarios: isolation with migration, secondary contact, stepping stones,
  island founding, ghost introgression, serial founders, admixture, recurrent
  bottlenecks and rapid growth.
- **Plausible numbers**. Everything is invented, but mutation rates,
  generation times, population sizes and recombination rates hang together
  as they do in real organisms.
- **Offline**. Nothing is downloaded.

It is meant for teaching, for testing software built on stdpopsim, and for
benchmarking methods on histories nobody has seen before. The full list of
species is in [SPECIES.md](SPECIES.md), and the documentation is at
[stdpokesim.readthedocs.io](https://stdpokesim.readthedocs.io).

## Development

The catalog is generated from the tables in `maintenance/`:

```console
$ uv sync --group dev
$ python -m maintenance
$ python -m pytest tests
```

Simulations with selection, and their tests, need SLiM 5.x.

## Credit and licence

The simulation framework is the work of the PopSim Consortium. If you use
`stdpokesim`, please cite the stdpopsim papers:
[Adrion et al. (2020)](https://doi.org/10.7554/eLife.54967),
[Lauterbur et al. (2023)](https://doi.org/10.7554/eLife.84874) and
[Gower et al. (2025)](https://doi.org/10.1093/molbev/msaf236).
Distributed under the GNU General Public License v3, like stdpopsim.

This is an unofficial fan project, not affiliated with or endorsed by
Nintendo, Creatures Inc. or GAME FREAK inc., who own the Pokémon trademarks.
The package contains no images; the sprites in the documentation are loaded
from [Pokémon Database](https://pokemondb.net/sprites) and are
© Nintendo/Game Freak.
