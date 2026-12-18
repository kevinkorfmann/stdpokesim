.. _sec_installation:

============
Installation
============

``stdpokesim`` requires Python 3.11 or later, and is installed from PyPI
with pip. It is not on conda-forge.

.. _sec_installation_requirements:

************
Requirements
************

The Python dependencies (``msprime``, ``tskit``, ``pyslim`` and a few
others) are installed automatically.

.. _sec_installation_pip:
.. _sec_installation_conda:

***
Pip
***

Install the latest release with::

    $ python -m pip install stdpokesim

or, for the development version, clone the
`repository <https://github.com/kevinkorfmann/stdpokesim>`__ and run
``python -m pip install .`` from its root.

and then try it out::

    $ stdpokesim --version
    $ stdpokesim PikVol -L 100000 -o pikachu.trees pop_0:5

If the ``stdpokesim`` command is not on your path, ``python -m stdpokesim``
does the same thing.

****
SLiM
****

The default simulation engine, msprime, is installed with the package.
Simulations with selection need `SLiM <https://messerlab.org/slim/>`__,
which is installed separately. ``stdpokesim`` supports SLiM version 5.0 or
later, and earlier than 6.0. It can be installed with
``conda install -c conda-forge slim``, or built from source, as described in
the `SLiM manual <http://benhaller.com/slim/SLiM_Manual.pdf>`__.

If the ``slim`` program is not on your path, or is a different version, give
the path to the right one with the ``--slim-path`` option or the ``SLIM``
environment variable.

*********************
Running the notebook
*********************

The repository has an example notebook, ``stdpokesim_example.ipynb``. To run
it you also need ``jupyter`` and ``matplotlib``.
