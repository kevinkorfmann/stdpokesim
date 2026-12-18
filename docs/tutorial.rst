.. _sec_tutorial:

=========
Tutorials
=========

There are two main ways of using ``stdpokesim``: the
:ref:`command-line interface <sec_cli_tute>` (CLI) and the
:ref:`Python interface <sec_python_tute>`. The CLI is the quickest way to
get a simulated data set, and the Python interface gives you more control.

``stdpokesim`` is a fork of `stdpopsim <https://popsim-consortium.github.io/stdpopsim-docs/stable/index.html>`__
with a different catalog, so everything that the
`stdpopsim tutorial <https://popsim-consortium.github.io/stdpopsim-docs/stable/tutorial.html>`__
teaches also works here once you replace ``stdpopsim`` with ``stdpokesim``
and pick a species from our :ref:`sec_catalog`. This page walks through the
main features using the species of this catalog; see the stdpopsim tutorial
for more depth on selective sweeps, recapitation and masking.

Every command and code block on this page has been run against the catalog.

.. _sec_cli_tute:

********************************************
Running ``stdpokesim`` from the command-line
********************************************

Choosing a species
==================

The first thing to do is to choose a species. The ``--help`` option lists
all 1025 of them, by ID:

.. command-output:: stdpokesim --help
    :ellipsis: 20

The ID of a species is made from the first three letters of its name and the
first three letters of its specific epithet, so *Pikachu voltaicus* is
``PikVol`` and *Mew primigenius* is ``MewPri``. The :ref:`sec_catalog` has
the full list.

Once we have chosen a species, ``--help`` shows what we can simulate for it:

.. command-output:: stdpokesim PikVol --help
    :ellipsis: 30

A first simulation
==================

Let's simulate chromosome 25 for five Pikachu, and save the result as a
`tree sequence <https://tskit.dev/learn/>`__ in the file ``pikachu.trees``.

.. code-block:: console

    $ stdpokesim PikVol -c chr25 -o pikachu.trees pop_0:5

Since we did not choose a demographic model, this used a single population
(called ``pop_0``) of constant size, with the effective population size of
the species. The sample ``pop_0:5`` asks for five individuals, and since
Pikachu is diploid the tree sequence has ten sample genomes. Without ``-o``
the tree sequence is written to standard output, so you will usually want to
give a file name.

``stdpokesim`` prints a summary of the simulation and a list of citations
before it starts; use ``-q`` to silence this. To simulate only part of a
chromosome, use ``--left`` and ``--right``. To simulate a stretch of generic
genome with the average rates of the species instead of a particular
chromosome, use ``-L`` with a length in bases, as in
``stdpokesim PikVol -L 1000000 pop_0:5``.

Choosing a demographic model
============================

The demographic models of a species are listed by ``--help-models``:

.. command-output:: stdpokesim PikVol --help-models
    :ellipsis: 30

Models are chosen with ``-d``. Here we use the two population
out-of-Viridian model, which has populations named ``Viridian`` and
``PowerPlant``, and sample two individuals from the first and three from the
second, for the second megabase of chromosome 22:

.. code-block:: console

    $ stdpokesim PikVol -c chr22 --left 1000000 --right 2000000 -o foo.trees \
    $    -d OutOfViridian_2O96 Viridian:2 PowerPlant:3

Populations that are not mentioned get no samples.

Ancient samples
===============

The fossil species (Omanyte, Omastar, Kabuto, Kabutops and Aerodactyl) were
revived from fossils, and their models have two populations: the ``Revived``
population of today, and the ``Ancient`` population that the fossils came
from. Samples from the ``Ancient`` population are taken in the past, which
makes them ancient samples:

.. code-block:: console

    $ stdpokesim KabDom -L 100000 -o kabuto.trees -d DomeFossil_2O96 \
    $    Revived:5 Ancient:5

Choosing a genetic map
======================

By default a chromosome is simulated with a uniform recombination rate.
Pikachu, the flagship species, also has two genetic maps:

.. command-output:: stdpokesim PikVol --help-genetic-maps

Genetic maps are chosen with ``-g``, and apply to whole chromosomes or to
regions of them. The ``-s`` option sets the random seed, so that the
simulation can be repeated exactly.

.. code-block:: console

    $ stdpokesim PikVol -s 1046 -g ViridianLD_PikVol1 -c chr22 -o foo.trees \
    $    -d OutOfViridian_2O96 Viridian:2 PowerPlant:3

In stdpopsim genetic maps are downloaded when they are first used. Here they
are small simulated files that ship with the package, so ``stdpokesim``
never needs a network connection. (They are still unpacked into a cache
directory the first time, which you can change with ``--cache-dir``.)

.. _sec_cli_vcf_output:

Converting the output
=====================

The output is a tree sequence, which is a compact way of storing the genomes
together with their genealogies, and can be analysed directly with
`tskit <https://tskit.dev/tskit/docs/stable/>`__. If you would rather have a
VCF file, tskit can convert it:

.. code-block:: console

    $ tskit vcf foo.trees | gzip > foo.vcf.gz

.. _sec_slim_scaling_factor:

Using the SLiM engine
=====================

Simulations use the `msprime <https://tskit.dev/msprime/docs/stable/>`__
coalescent simulator by default. The forwards-time simulator
`SLiM <https://messerlab.org/slim/>`__ can be used instead with ``-e slim``,
if it is :ref:`installed <sec_installation>`. Forwards-time simulations of
large populations are slow, so it is usual to rescale the simulation with
``--slim-scaling-factor``, which divides population sizes and times by the
factor and multiplies rates by it:

.. code-block:: console

    $ stdpokesim -e slim --slim-scaling-factor 10 PikVol -c chr22 \
    $    --left 1000000 --right 2000000 -o foo.trees \
    $    -d OutOfViridian_2O96 Viridian:1 PowerPlant:2

Rescaling is an approximation, and large factors change the results. The
``--slim-script`` option prints the SLiM script instead of running it.

.. _sec_simulating_sel:

Simulating selection
====================

The reason to use SLiM is to simulate selection. A distribution of fitness
effects (DFE) describes the selection coefficients of new mutations, and
every species in the catalog has three: one with deleterious mutations,
one that also has beneficial mutations and one that also has recessive
lethals. They are named after the professor of the generation of the
species, so for Pikachu the first is ``Gamma_O96``:

.. command-output:: stdpokesim PikVol --help-dfes

A DFE is chosen with ``--dfe``, and by default applies to the whole contig.
It can be restricted to an interval with ``--dfe-interval``, to the
intervals of a BED file with ``--dfe-bed-file``, or to an annotation track
with ``--dfe-annotation``. Pikachu has two annotation tracks:

.. command-output:: stdpokesim PikVol --help-annotations

This simulates a megabase of chromosome 25 with deleterious mutations
falling in coding sequence, and neutral mutations everywhere else:

.. code-block:: console

    $ stdpokesim -e slim --slim-scaling-factor 10 PikVol -c chr25 \
    $    --left 1000000 --right 2000000 -o sel.trees \
    $    --dfe Gamma_O96 --dfe-annotation pokedex_1_CDS \
    $    -d OutOfViridian_2O96 Viridian:5 PowerPlant:5

A species that is not diploid
=============================

Ditto (``DitMut``) reproduces by transformation and is modelled like a
bacterium: it is haploid, has a single chromosome, and recombines only by
gene conversion. Nothing special is needed to simulate it, but each sampled
individual is now a single genome:

.. code-block:: console

    $ stdpokesim DitMut -c 1 --right 100000 -o ditto.trees pop_0:10

.. _sec_python_tute:

************************************************
Running ``stdpokesim`` with the Python interface
************************************************

The Python interface has the same ingredients as the command line: a
species, a contig, a demographic model, some samples, and an engine to run
the simulation.

.. _sec_tutorial_existing_models:

Running a model from the catalog
================================

We start by choosing a species and looking at its demographic models.

.. code-block:: python

    import stdpokesim

    species = stdpokesim.get_species("PikVol")
    for model in species.demographic_models:
        print(model.id, "-", model.description)
    # KantoDecline_1O96 - Single population in decline
    # OutOfViridian_3O96 - Three population out-of-Viridian
    # OutOfViridian_2O96 - Two population out-of-Viridian
    # VermilionAdmixture_4O96 - Vermilion admixture
    # Zigzag_1O96 - Periodic growth and decline

We'll use the three population model, and look at its populations.

.. code-block:: python

    model = species.get_demographic_model("OutOfViridian_3O96")
    print(model.num_populations)
    # 3
    print([pop.name for pop in model.populations])
    # ['Viridian', 'PowerPlant', 'Pallet']

Next we need a contig, which describes the piece of genome to simulate along
with its mutation rate and recombination map. This model was (we are told)
fitted using a mutation rate that is a little lower than the current
estimate for the species, so to get the diversity that the model was fitted
to we should simulate with the mutation rate of the model. ``stdpokesim``
warns if the two rates differ.

.. code-block:: python

    print(species.genome.get_chromosome("chr25").mutation_rate)
    # 2.75e-08
    print(model.mutation_rate)
    # 2.5e-08
    contig = species.get_contig("chr25", mutation_rate=model.mutation_rate)
    print(contig.recombination_map.mean_rate)
    # 4.41e-08

Finally we choose the number of individuals to sample from each population
and an engine, and run the simulation.

.. code-block:: python

    samples = {"Viridian": 5, "PowerPlant": 5, "Pallet": 5}
    engine = stdpokesim.get_engine("msprime")
    ts = engine.simulate(model, contig, samples, seed=25)
    print(ts.num_samples, ts.num_trees, ts.num_sites)
    # 30 69015 46616

The result is a :class:`tskit.TreeSequence`, with two sample genomes for
each of the fifteen diploid individuals.

.. _sec_tutorial_generic_models:

Running a generic model
=======================

It is not necessary to use a model from the catalog. ``stdpokesim`` has a
few generic models (see :ref:`sec_api_generic_models`), and any
:class:`msprime.Demography` can be wrapped in a
:class:`.DemographicModel`. Here we simulate a single population of
constant size, with the effective population size of the species and one of
its genetic maps.

.. code-block:: python

    model = stdpokesim.PiecewiseConstantSize(species.population_size)
    contig = species.get_contig("chr25", genetic_map="OakCrosses_PikVol1")
    ts = engine.simulate(model, contig, {"pop_0": 10}, seed=25)
    print(ts.num_samples, ts.num_trees, ts.num_sites)
    # 20 61318 45266

The population of a generic model is called ``pop_0``.

.. _sec_tute_selection:

Incorporating selection
=======================

.. _sec_tute_genome_wide_dfe:
.. _sec_tute_selection_single_gene:
.. _sec_tute_selection_annotation:

To simulate selection we add a DFE to some intervals of the contig, and use
the SLiM engine. Here the DFE applies to the coding sequence of the Pokedex
annotations, on a megabase of chromosome 25.

.. code-block:: python

    species = stdpokesim.get_species("PikVol")
    model = species.get_demographic_model("OutOfViridian_2O96")
    contig = species.get_contig("chr25", left=1_000_000, right=2_000_000)

    dfe = species.get_dfe("Gamma_O96")
    annotations = species.get_annotations("pokedex_1_CDS")
    intervals = annotations.get_chromosome_annotations("chr25")
    contig.add_dme(intervals=intervals, DME=dfe)

    engine = stdpokesim.get_engine("slim")
    samples = {"Viridian": 10, "PowerPlant": 10}
    ts = engine.simulate(
        model,
        contig,
        samples,
        seed=25,
        slim_scaling_factor=10,
        slim_burn_in=10,
    )

Passing ``intervals=[[0, contig.length]]`` instead would apply the DFE to
the whole contig, and any array of intervals will do, such as the
coordinates of a single gene. SLiM records the selection coefficient of
every mutation in its metadata, so we can count the mutations that are under
selection:

.. code-block:: python

    num_selected = sum(
        any(md["selection_coeff"] != 0 for md in mut.metadata["mutation_list"])
        for mut in ts.mutations()
    )
    print(ts.num_sites, num_selected)
    # 5022 7

Only thirteen short exons lie in this megabase, and most deleterious
mutations are quickly lost, so few of them are segregating in the sample.

.. _sec_tute_selective_sweep:
.. _sec_tute_moving_dfes:
.. _sec_tute_recapitation:
.. _sec_tute_missing_data:

Selective sweeps (see :func:`stdpokesim.selective_sweep`), masking of
regions (the ``inclusion_mask`` and ``exclusion_mask`` arguments of
:meth:`.Species.get_contig`) and using the DFE of one species in another work
exactly as they do in stdpopsim, and are described in the
`stdpopsim tutorial <https://popsim-consortium.github.io/stdpopsim-docs/stable/tutorial.html>`__.

.. _sec_tute_analyses:

****************
Example analyses
****************

.. _sec_tute_divergence:

Divergence between the evolved forms of Eevee
=============================================

Eevee (``EevIns``) has a model in which three lineages split from the Eevee
population when they were exposed to different stones. We simulate five
megabases for five individuals of each population and compute the genetic
divergence between every pair of populations with tskit. The diagonal is
the diversity within each population.

.. code-block:: python

    import stdpokesim

    species = stdpokesim.get_species("EevIns")
    model = species.get_demographic_model("Eeveelution_4O96")
    contig = species.get_contig(length=5_000_000)
    names = [pop.name for pop in model.populations]
    engine = stdpokesim.get_engine("msprime")
    ts = engine.simulate(model, contig, {name: 5 for name in names}, seed=133)

    sample_sets = [ts.samples(population=j) for j in range(len(names))]
    indexes = [(j, k) for j in range(4) for k in range(4)]
    divergence = ts.divergence(sample_sets, indexes=indexes).reshape(4, 4)

    print(f"{'':10}" + "".join(f"{name:>10}" for name in names))
    for name, row in zip(names, divergence):
        print(f"{name:10}" + "".join(f"{x:10.6f}" for x in row))
    #                Eevee  Vaporeon   Jolteon   Flareon
    # Eevee       0.000742  0.000754  0.000758  0.000759
    # Vaporeon    0.000754  0.000599  0.000771  0.000772
    # Jolteon     0.000758  0.000771  0.000628  0.000765
    # Flareon     0.000759  0.000772  0.000765  0.000609

The three evolved forms went through a founder event, so they are less
diverse than Eevee itself, and the split was recent, so the populations have
barely diverged from each other.

.. _sec_tute_sfs:

Diversity before and after extinction
=====================================

Kabuto (``KabDom``) was revived from a few fossils. Sampling the ``Ancient``
population gives ancient samples, so we can compare the diversity of the
revived population with the diversity before the extinction.

.. code-block:: python

    species = stdpokesim.get_species("KabDom")
    model = species.get_demographic_model("DomeFossil_2O96")
    contig = species.get_contig(length=1_000_000)
    ts = engine.simulate(model, contig, {"Revived": 5, "Ancient": 5}, seed=140)

    print(sorted(set(ts.nodes_time[ts.samples()])))
    # [0.0, 12.0]
    revived, ancient = ts.samples(population=0), ts.samples(population=1)
    print(ts.diversity([revived, ancient]))
    # [0.00644524 0.00818296]

The revival cost Kabuto about a fifth of its diversity.
