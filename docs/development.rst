.. _sec_development:

===========
Development
===========

``stdpokesim`` is a fork of
`stdpopsim <https://github.com/popsim-consortium/stdpopsim>`__. The
simulation framework (species, genomes, contigs, engines, the command-line
interface) is unchanged, apart from the name of the package, and
improvements to it belong upstream: see the
`stdpopsim developer documentation <https://popsim-consortium.github.io/stdpopsim-docs/stable/development.html>`__.
What is different here is the catalog, and the way that it is made.

.. _sec_development_installation:

************
Installation
************

Clone the repository and install the package with its development
dependencies, using `uv <https://docs.astral.sh/uv/>`__:

.. code-block:: console

    $ uv sync --group dev

or with pip (version 25.1 or later):

.. code-block:: console

    $ pip install -e . --group dev

The tests of the SLiM engine need `SLiM <https://messerlab.org/slim/>`__,
version 5.0 or later and earlier than 6.0. If the ``slim`` on your path is
some other version, point the ``SLIM`` environment variable at the right
one.

.. code-block:: console

    $ python -m pytest tests

The code is formatted with ``black`` and checked with ``flake8``; both are
run by ``pre-commit``.

***********************
How the catalog is made
***********************

The whole catalog is generated from three files in the ``maintenance``
directory:

``maintenance/pokedex.py``
    The nine generations, and the table of the 151 species of the first
    one: number, name, specific epithet and first-generation types, along
    with their evolutionary lines, which
    species have no sexes, and how common each one is.

``maintenance/pokedex.tsv``
    The same table for the 874 species of the later generations, with the
    types that each species had when it was introduced. It is made from the
    data files of the `PokeAPI <https://github.com/PokeAPI/pokeapi>`__
    project by ``python -m maintenance.build_pokedex``, which also makes up
    the specific epithets, and only needs to be run again when a new
    generation comes out.

``maintenance/lore.py``
    The demographic models, genetic maps and extra DFEs, written as plain
    data.

``maintenance/main.py``
    The generator. It derives the parameters of every species and writes
    the code.

Running the generator rewrites everything:

.. code-block:: console

    $ python -m maintenance

This writes the species definitions in ``stdpokesim/catalog``, the QC models
in ``stdpokesim/qc``, the parameter tables in ``docs/parameter_tables`` and
the table of species in ``SPECIES.md``. **Do not edit these files by hand.**
The tests fail if they do not match what the generator produces, which can
also be checked with ``python -m maintenance --check``.

Everything is deterministic: the random numbers that are used to give each
species its own genome are seeded with its Pokedex number.

Species parameters
==================

Nothing is known about the genomes of these species, so the parameters are
invented, by rules that keep them plausible:

- The **generation time** starts from a baseline for the primary type of
  the species (Bug types breed twice a year, Ghost types once a century),
  and grows with each evolution.
- The **mutation rate** per generation goes up with the generation time, as
  it does in real organisms, so the rate per year goes down. Electric,
  Poison and Fire types are more mutable than that.
- The **population size** depends on how common the species is, from a few
  hundred thousand for the species found in every patch of grass down to a
  few dozen for the legendary ones. These are effective sizes, chosen so
  that the expected diversity (4Nμ) of every ordinary species is roughly
  0.01% to 3%, as in real organisms, and whole chromosomes can be
  simulated in minutes.
- Every chromosome has one crossover per meiosis whatever its length, plus
  a **recombination rate** per base that differs between species, so short
  chromosomes recombine more per base. Grass and Bug types also have
  **gene conversion**.
- Each species has between 4 and 16 **autosomes** of decreasing length.
  Species with separate sexes
  have an X and a Y chromosome, species in which only females are known
  have no Y, and species without sexes have neither. There is a
  mitochondrial genome, which is haploid and does not recombine.
- A few species are special. Pikachu has 25 autosomes, some gene conversion,
  and is the only species with genetic maps and annotations. Mew has 151
  chromosomes. Ditto is haploid with bacterial recombination. Porygon is
  haploid with chromosomes whose lengths are powers of two.

Scenarios
=========

Besides its default model, every ordinary species has one of nine classic
scenarios, drawn at random but always the same for a given species:
isolation with migration, secondary contact, stepping stones, the founding
of an island, introgression from an unsampled lineage, serial founder
events, recent admixture, recurrent bottlenecks and rapid growth. Times and
migration rates are set relative to the population size, so each scenario
leaves a signal that can be seen in data. They are the functions in the
``SCENARIOS`` list in ``maintenance/lore.py``; to add a scenario, add a
function to that list.

.. _sec_development_demographic_model:

Adding a demographic model
==========================

Demographic models are dictionaries in ``maintenance/lore.py``. Times are in
generations before the present, and a population split is written backwards
in time, as a ``merge`` of the derived population into its parent.

.. code-block:: python

    def _route_blockade(p, params):
        N = params["population_size"]
        return {
            "id": "RouteBlockade_2O96",
            "description": "Two isolated sleeping populations",
            "long_description": "...",
            "populations": [
                {"name": "Route12", "description": "...", "size": int(N / 2)},
                {"name": "Route16", "description": "...", "size": int(N / 2)},
            ],
            "events": [
                ("merge", 400, "Route16", "Route12"),
                ("size", 400, "Route12", 3 * N),
            ],
        }

The events are:

``("size", time, population, size[, growth_rate])``
    The population has this size (and growth rate) before this time.

``("merge", time, source, dest)``
    The ``source`` population split from ``dest`` at this time.

``("pulse", time, source, dest, proportion)``
    This proportion of the lineages of ``source`` came from ``dest`` at this
    time. Several pulses at the same time are applied in order, as in the
    Vermilion admixture model.

``("migration", time, a, b, rate)``
    The symmetric migration rate between two populations before this time.

A population can have a ``growth_rate`` and a ``sampling_time``, and the
model can have its own ``mutation_rate`` and ``recombination_rate``. To add
the model to a species, add it to the ``_SPECIAL`` table at the bottom of
the file and run the generator.

Quality control
---------------

In stdpopsim every demographic model is implemented a second time by someone
else, and the two implementations are compared. Here the generator does
both: the catalog model is written with the :class:`msprime.Demography`
interface, with populations referred to by name, and the QC model in
``stdpokesim/qc`` is written from the same description with the legacy
msprime interface, with populations referred to by index and migration
written out as a matrix. The tests check that the two are equivalent. This
is a check of the generator and not of the description, which has nothing
to be compared with: the models are fiction.

.. _sec_development_dfe_model:

Adding a DFE
============

Every species gets three DFEs, named for its generation: ``Gamma_O96``
(neutral and deleterious mutations, with a mean selection coefficient that
depends on its type), ``PosNeg_O96`` (the same with a few beneficial
mutations) and ``Lethal_O96`` (the same with recessive lethals). They are
made by ``extra_dfes`` in ``maintenance/lore.py``, and further DFEs for
single species can be added to the ``EXTRA_DFES`` table there.

Genetic maps and annotations
============================

The genetic maps and annotations of Pikachu are simulated by the generator
and stored as uncompressed tarballs of text files in
``stdpokesim/catalog/PikVol/data``, which are installed with the package.
The catalog refers to them with ``file://`` URLs, so the usual machinery for
downloading and caching works without a network connection. They are not
compressed because the catalog stores a checksum of each tarball, and the
bytes written by gzip depend on the version of zlib.

.. _sec_development_naming_conventions:

Naming conventions
==================

Species
    The ID is the first three letters of the name followed by the first
    three letters of the epithet, both capitalised: *Pikachu voltaicus* is
    ``PikVol``. The epithets are chosen so that the IDs are unique.

Demographic models
    ``{CamelCaseName}_{number of populations}{suffix}``, for example
    ``OutOfViridian_3O96``. In stdpopsim the suffix is the initial of the
    first author and the year of the publication; here it is the initial of
    the professor of the generation of the species and the year in which
    that generation was first published: ``O96`` for Oak, ``E99`` for Elm,
    ``B02`` for Birch, ``R06`` for Rowan, ``J10`` for Juniper, ``S13`` for
    Sycamore, ``K16`` for Kukui, ``M19`` for Magnolia and ``S22`` for Sada.

DFEs
    ``{CamelCaseName}_{suffix}``, for example ``Gamma_O96``.

Genetic maps
    ``{CamelCaseName}_{assembly}``, for example ``OakCrosses_PikVol1``.

*********
Text only
*********

The catalog uses the names of the species and their types, and nothing
else: there are no images, sprites, sounds, statistics or descriptive text
from the games in this repository or in the installed package, and there
should not be. The plots in this documentation are drawn from the
demographic models.

The one exception is on the catalog pages of the HTML documentation, which
show the sprite of each species from the generation it was introduced in,
and on the front page, where some of them run around. The sprites are not copied
into the repository: ``docs/_ext/speciescatalog.py`` writes an image tag
that points at `Pokémon Database <https://pokemondb.net/pokedex/all>`__,
with a link to the page for the species and a credit to the copyright
holders, so the image is fetched by the reader's browser. Keep it that way.
