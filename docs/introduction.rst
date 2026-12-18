.. _sec_introduction:

============
Introduction
============

This is the documentation for ``stdpokesim``, a library of population
genetic simulation models for the 1025 species of the nine generations.

``stdpokesim`` is a fork of
`stdpopsim <https://popsim-consortium.github.io/stdpopsim-docs/stable/index.html>`__,
the standard library of population genetic simulation models, in which the
catalog of real species has been replaced by a fictional one. It uses
`msprime <https://tskit.dev/software/msprime.html>`_ and
`SLiM <https://messerlab.org/slim/>`_ to generate sample datasets in the
`tree sequence <https://tskit.dev/learn/>`_ format.

Everything in the catalog is invented. The species names and their types
are the only things taken from the source material; the genomes, mutation
and recombination rates, population sizes and demographic histories are
made up, within the range of what is biologically plausible. That makes the
catalog useful for a few things:

- **Teaching**, with species that students already know.
- **Testing** software that uses stdpopsim, on a catalog that is small,
  self-contained and never downloads anything.
- **Benchmarking** inference methods on demographic histories that are not
  in anyone's training data.

It is not useful for learning anything about real organisms. For that, use
stdpopsim.


First steps
-----------

 - Head to the :ref:`Installation <sec_installation>` page to get ``stdpokesim`` installed
   on your computer.

 - Skim the :ref:`Catalog <sec_catalog>` to see what simulations are currently supported
   by ``stdpokesim``.

 - Read the :ref:`Tutorials <sec_tutorial>` to see some examples of ``stdpokesim`` in
   action.

 - Read the :ref:`Development <sec_development>` page to see how the catalog is
   generated.


Citations
---------

``stdpokesim`` is stdpopsim with a different catalog, so if you use it in
your work, please cite the stdpopsim papers:

* `Adrion, et al. (2020) <https://doi.org/10.7554/eLife.54967>`__
* `Lauterbur, et al. (2023) <https://doi.org/10.7554/eLife.84874>`__
* `Gower, et al. (2025) <https://doi.org/10.1093/molbev/msaf236>`__

along with the simulation engine that you used: ``stdpokesim`` prints the
citations for each simulation, and can write them out with ``--bibtex``.


Licence and trademarks
----------------------

``stdpokesim`` is distributed under the GNU General Public License v3, like
stdpopsim.

This is an unofficial fan project. Pokemon and the names of the species are
trademarks of Nintendo, Creatures Inc. and GAME FREAK inc., and this project
is not affiliated with, endorsed or sponsored by any of them. The catalog
uses those names and the types of the species and nothing else: the
repository and the installed package contain no images, sprites, sounds,
statistics or text from the games.

The sprite shown for each species in the :ref:`sec_catalog` is not part of
``stdpokesim``. It is loaded from
`Pokémon Database <https://pokemondb.net/pokedex/all>`__ when the page is
viewed, and each one links to the page it comes from. The sprites are
© Nintendo/Game Freak.
