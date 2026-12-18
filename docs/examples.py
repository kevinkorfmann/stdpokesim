"""
The examples used in the tutorial section.
"""

import os
import sys

sys.path.insert(0, os.path.abspath(".."))

import stdpokesim  # noqa: E402


def generic_models_example():
    species = stdpokesim.get_species("PikVol")
    contig = species.get_contig("chr22", length_multiplier=0.1)
    model = stdpokesim.PiecewiseConstantSize(species.population_size)
    samples = {"pop_0": 5}
    engine = stdpokesim.get_default_engine()
    ts = engine.simulate(model, contig, samples)
    print("num_trees =", ts.num_trees)
    print("num_sites =", ts.num_sites)


generic_models_example()
