"""
Tests for the species in the catalog. Every species is checked against the
tables that the catalog is generated from, and against the generic
expectations for species and genomes.
"""

import numpy as np
import pytest

import stdpokesim
from maintenance import lore
from maintenance import main as maint
from maintenance import pokedex
from tests import test_species

ALL_IDS = [p.id for p in pokedex.POKEMON]


class TestCatalog:
    def test_all_1025(self):
        assert len(pokedex.POKEMON) == 1025
        assert sorted(sp.id for sp in stdpokesim.all_species()) == sorted(ALL_IDS)

    def test_names_are_unique(self):
        for attr in ["id", "name", "common_name", "ensembl_id"]:
            values = [getattr(sp, attr) for sp in stdpokesim.all_species()]
            assert len(set(values)) == len(values)

    def test_first_and_last(self):
        assert stdpokesim.get_species("BulSem").common_name == "Bulbasaur"
        assert stdpokesim.get_species("MewPri").common_name == "Mew"
        assert stdpokesim.get_species("ChiHor").common_name == "Chikorita"
        last = pokedex.POKEMON[-1]
        assert stdpokesim.get_species(last.id).common_name == "Pecharunt"

    def test_generations(self):
        sizes = [len(gen.species) for gen in pokedex.GENERATIONS.values()]
        assert sizes == [151, 100, 135, 107, 156, 72, 88, 96, 120]
        suffixes = [gen.suffix for gen in pokedex.GENERATIONS.values()]
        assert suffixes[0] == "O96"
        assert len(set(suffixes)) == 9
        # The models and DFEs of a species are named for its generation.
        for p in pokedex.POKEMON:
            species = stdpokesim.get_species(p.id)
            for model in species.demographic_models:
                assert model.id.endswith(p.gen.suffix)
                assert model.citations[0].author == p.gen.professor
                assert model.citations[0].year == p.gen.year
            assert species.demographic_models[0].id.startswith(
                p.gen.region
            ) or p.category in ("fossil", "legendary")
            assert species.citations[0].doi == p.gen.species_url

    def test_every_species_has_models_and_dfes(self):
        for species in stdpokesim.all_species():
            assert len(species.demographic_models) >= 1
            gen = pokedex.BY_ID[species.id].gen
            assert f"Gamma_{gen.suffix}" in [dfe.id for dfe in species.dfes]

    def test_every_model_has_qc(self):
        for model in stdpokesim.all_demographic_models():
            assert model.qc_model is not None

    def test_only_the_flagship_has_maps_and_annotations(self):
        for species in stdpokesim.all_species():
            expected = 2 if species.id == "PikVol" else 0
            assert len(species.genetic_maps) == expected
            assert len(species.annotations) == expected


class SpeciesDataMixin(test_species.SpeciesTestBase):
    pokemon = None
    params = None

    def test_names(self):
        assert self.species.id == self.pokemon.id
        assert self.species.name == self.pokemon.binomial
        assert self.species.common_name == self.pokemon.name

    def test_population_size(self):
        assert self.species.population_size == self.params["population_size"]
        assert isinstance(self.species.population_size, int)

    def test_generation_time(self):
        assert self.species.generation_time == self.params["generation_time"]

    def test_ploidy(self):
        assert self.species.ploidy == self.params["species_ploidy"]

    def test_separate_sexes(self):
        sexless = self.pokemon.dex in pokedex.SEXLESS
        assert self.species.separate_sexes is not sexless

    def test_models_match_lore(self):
        expected = [m["id"] for m in lore.demographic_models(self.pokemon, self.params)]
        assert [m.id for m in self.species.demographic_models] == expected

    def test_model_populations(self):
        specs = lore.demographic_models(self.pokemon, self.params)
        for spec, model in zip(specs, self.species.demographic_models):
            assert spec["id"].split("_")[1].startswith(str(len(spec["populations"])))
            assert [pop.name for pop in model.populations] == [
                pop["name"] for pop in spec["populations"]
            ]
            for pop, pop_spec in zip(model.populations, spec["populations"]):
                assert pop.initial_size == pop_spec["size"]
                assert pop.default_sampling_time == pop_spec.get("sampling_time")

    def test_default_model_uses_species_parameters(self):
        model = self.species.demographic_models[0]
        assert model.generation_time == self.species.generation_time
        assert model.mutation_rate is None
        assert model.recombination_rate is None

    @pytest.mark.filterwarnings("ignore:.*model has mutation rate.*")
    def test_models_simulate(self):
        engine = stdpokesim.get_default_engine()
        contig = self.species.get_contig(length=5000)
        for model in self.species.demographic_models:
            samples = {pop.name: 2 for pop in model.populations}
            ts = engine.simulate(model, contig, samples, seed=1)
            assert ts.num_samples == 2 * self.species.ploidy * len(samples)
            assert ts.num_populations == model.num_populations


class GenomeDataMixin(test_species.GenomeTestBase):
    pokemon = None
    params = None

    def test_chromosomes_match(self):
        expected = self.params["chromosomes"]
        assert [c.id for c in self.genome.chromosomes] == list(expected)
        for chrom in self.genome.chromosomes:
            assert chrom.length == expected[chrom.id]
            assert chrom.mutation_rate == self.params["mutation_rate"]
            assert (
                chrom.recombination_rate == self.params["recombination_rate"][chrom.id]
            )
            assert chrom.ploidy == self.params["ploidy"][chrom.id]

    def test_sex_chromosomes(self):
        ids = [c.id for c in self.genome.chromosomes]
        if self.pokemon.dex in pokedex.SEXLESS:
            assert "X" not in ids and "Y" not in ids
        elif self.pokemon.dex in pokedex.FEMALE_ONLY:
            assert "X" in ids and "Y" not in ids
        else:
            assert "X" in ids and "Y" in ids

    def test_non_recombining_chromosomes(self):
        for chrom in self.genome.chromosomes:
            if chrom.id in ("Y", "MT"):
                assert chrom.recombination_rate == 0
                assert chrom.ploidy == 1
            else:
                assert chrom.recombination_rate > 0

    def test_mutation_rate_is_plausible(self):
        type_rate = pokedex.TYPES[self.pokemon.type1][0]
        type_rate *= maint.STAGE_FACTOR[self.pokemon.stage - 1] ** 0.3
        if self.pokemon.id != "PorDig":
            assert 0.7 * type_rate <= self.params["mutation_rate"] <= 1.3 * type_rate

    def test_diversity_is_plausible(self):
        # The expected diversity of a population of constant size, 4 N mu,
        # is in the range of real organisms unless the species is one of
        # the few that there are hardly any of.
        theta = 4 * self.params["population_size"] * self.params["mutation_rate"]
        assert theta < 0.03
        if self.pokemon.category not in ("legendary", "fossil"):
            if self.pokemon.id not in ("PorDig", "MewArt"):
                assert theta > 5e-5

    def test_every_chromosome_has_a_crossover(self):
        if self.pokemon.id in ("DitMut", "PorDig"):
            return
        for chrom in self.genome.chromosomes:
            if chrom.id.isdigit():
                morgans = chrom.recombination_rate * chrom.length
                assert morgans >= 0.2
                if chrom.recombination_rate < maint.MAX_RECOMBINATION_RATE:
                    assert morgans >= maint.OBLIGATE_CROSSOVER

    def test_assembly(self):
        assert self.genome.assembly_source == "pokedex"
        assert self.genome.assembly_name == f"{self.pokemon.id}_1.0"
        assert self.genome.assembly_accession == f"PKA_{self.pokemon.dex:09d}.1"


for _pokemon in pokedex.POKEMON:
    _species = stdpokesim.get_species(_pokemon.id)
    _params = maint.species_parameters(_pokemon)
    _attrs = dict(pokemon=_pokemon, params=_params)
    globals()[f"TestSpecies{_pokemon.id}"] = type(
        f"TestSpecies{_pokemon.id}",
        (SpeciesDataMixin,),
        dict(species=_species, **_attrs),
    )
    globals()[f"TestGenome{_pokemon.id}"] = type(
        f"TestGenome{_pokemon.id}",
        (GenomeDataMixin,),
        dict(genome=_species.genome, **_attrs),
    )
# The mixins have no species of their own, so they should not be collected.
del SpeciesDataMixin, GenomeDataMixin


class TestLore:
    """
    Tests for the species that are special in some way.
    """

    def test_pikachu(self):
        species = stdpokesim.get_species("PikVol")
        autosomes = [c for c in species.genome.chromosomes if c.id.isdigit()]
        assert len(autosomes) == 25
        assert [m.id for m in species.demographic_models] == [
            "KantoDecline_1O96",
            "OutOfViridian_3O96",
            "OutOfViridian_2O96",
            "VermilionAdmixture_4O96",
            "Zigzag_1O96",
        ]
        assert species.genome.mean_gene_conversion_fraction > 0

    def test_mew_has_a_chromosome_for_every_species(self):
        species = stdpokesim.get_species("MewPri")
        autosomes = [c for c in species.genome.chromosomes if c.id.isdigit()]
        assert len(autosomes) == 151

    def test_ditto_is_bacterial(self):
        species = stdpokesim.get_species("DitMut")
        assert species.ploidy == 1
        assert species.genome.bacterial_recombination
        assert [c.id for c in species.genome.chromosomes] == ["1"]
        contig = species.get_contig("1")
        assert contig.ploidy == 1
        assert contig.gene_conversion_length == 500

    def test_porygon_is_digital(self):
        species = stdpokesim.get_species("PorDig")
        assert species.ploidy == 1
        for chrom in species.genome.chromosomes:
            assert chrom.length & (chrom.length - 1) == 0
            assert chrom.mutation_rate == 1e-11

    def test_mewtwo_is_cloned_from_mew(self):
        species = stdpokesim.get_species("MewArt")
        model = species.get_demographic_model("CinnabarCloning_2O96")
        engine = stdpokesim.get_default_engine()
        contig = species.get_contig(length=1000)
        ts = engine.simulate(model, contig, {"Mewtwo": 4}, seed=1)
        # Everything coalesces in the single founder or soon after.
        mew = [pop.metadata["name"] for pop in ts.populations()].index("Mew")
        for tree in ts.trees():
            assert ts.node(tree.root).population in (0, mew)
            assert ts.node(tree.root).time < 10_000

    @pytest.mark.parametrize(
        "species_id", [p.id for p in pokedex.POKEMON if p.category == "fossil"]
    )
    def test_fossils_have_ancient_samples(self, species_id):
        species = stdpokesim.get_species(species_id)
        model = species.demographic_models[0]
        assert "Fossil" in model.id or model.id == "OldAmber_2O96"
        engine = stdpokesim.get_default_engine()
        contig = species.get_contig(length=1000)
        ts = engine.simulate(model, contig, {"Revived": 2, "Ancient": 3}, seed=1)
        times = ts.nodes_time[ts.samples()]
        assert np.sum(times == 0) == 4
        assert np.sum(times == 12) == 6

    def test_eeveelutions(self):
        species = stdpokesim.get_species("EevIns")
        model = species.get_demographic_model("Eeveelution_4O96")
        assert [pop.name for pop in model.populations] == [
            "Eevee",
            "Vaporeon",
            "Jolteon",
            "Flareon",
        ]

    def test_evolutionary_lines(self):
        assert pokedex.BY_ID["ChaPyr"].line == (4, 5, 6)
        assert pokedex.BY_ID["ChaPyr"].stage == 3
        assert pokedex.BY_ID["EevIns"].line == (133, 134, 135, 136)
        assert pokedex.BY_ID["JolEle"].stage == 2
        assert pokedex.BY_ID["TauGre"].line == (128,)


class TestBundledData:
    """
    Tests for the genetic maps and annotations of the flagship species.
    """

    species = stdpokesim.get_species("PikVol")

    @pytest.mark.parametrize("map_id", ["OakCrosses_PikVol1", "ViridianLD_PikVol1"])
    def test_map_matches_species_rates(self, map_id):
        genetic_map = self.species.get_genetic_map(map_id)
        for chrom in self.species.genome.chromosomes:
            if not chrom.id.isdigit():
                continue
            rate_map = genetic_map.get_chromosome_map(chrom.id)
            assert rate_map.sequence_length == chrom.length
            total = np.nansum(rate_map.rate * rate_map.span)
            assert np.isclose(total / chrom.length, chrom.recombination_rate, rtol=1e-4)

    def test_maps_are_bundled(self):
        for genetic_map in self.species.genetic_maps:
            assert genetic_map.url.startswith("file://")

    @pytest.mark.parametrize("annotation_id", ["pokedex_1_exons", "pokedex_1_CDS"])
    def test_annotations(self, annotation_id):
        annotation = self.species.get_annotations(annotation_id)
        for chrom in self.species.genome.chromosomes:
            if chrom.id in ("Y", "MT"):
                continue
            intervals = annotation.get_chromosome_annotations(chrom.id)
            assert intervals.shape[1] == 2
            assert np.all(intervals[:, 0] < intervals[:, 1])
            assert np.all(intervals[1:, 0] > intervals[:-1, 1])
            assert intervals[-1, 1] <= chrom.length

    def test_cds_within_exons(self):
        exons = self.species.get_annotations("pokedex_1_exons")
        cds = self.species.get_annotations("pokedex_1_CDS")
        e = exons.get_chromosome_annotations("25")
        c = cds.get_chromosome_annotations("25")
        assert e.shape == c.shape
        assert np.all(e[:, 0] <= c[:, 0]) and np.all(c[:, 1] <= e[:, 1])


class TestLaterGenerations:
    def test_new_types(self):
        types = {p.type1 for p in pokedex.POKEMON if p.generation > 1}
        assert {"Dark", "Steel", "Fairy"} <= types

    def test_types_are_those_of_the_time(self):
        # Togepi became a Fairy type four generations after it was introduced.
        togepi = pokedex.BY_DEX[175]
        assert togepi.generation == 2
        assert togepi.types == "Normal"

    def test_evolutions_of_older_species_join_their_lines(self):
        crobat = pokedex.BY_DEX[169]
        assert crobat.line == (41, 42, 169)
        assert crobat.stage == 3
        # ... but the first generation is left as it was.
        assert pokedex.BY_DEX[42].line == (41, 42)
        assert pokedex.BY_DEX[25].stage == 1

    def test_unown_and_arceus(self):
        unown = stdpokesim.get_species(pokedex.BY_DEX[201].id)
        assert sum(c.id.isdigit() for c in unown.genome.chromosomes) == 28
        arceus = stdpokesim.get_species(pokedex.BY_DEX[493].id)
        assert sum(c.id.isdigit() for c in arceus.genome.chromosomes) == 18

    @pytest.mark.parametrize("dex", [236, 265, 412, 585, 710, 744, 840, 935])
    def test_branching_models(self, dex):
        p = pokedex.BY_DEX[dex]
        species = stdpokesim.get_species(p.id)
        model = species.demographic_models[1]
        assert model.populations[0].name == p.genus
        samples = {pop.name: 2 for pop in model.populations}
        contig = species.get_contig(length=10_000)
        engine = stdpokesim.get_default_engine()
        ts = engine.simulate(model, contig, samples, seed=dex)
        assert ts.num_samples == 4 * model.num_populations
        for tree in ts.trees():
            assert ts.node(tree.root).population == 0

    def test_sexes(self):
        for dex, chromosomes in [(201, set()), (241, {"X"}), (236, {"X", "Y"})]:
            species = stdpokesim.get_species(pokedex.BY_DEX[dex].id)
            ids = {c.id for c in species.genome.chromosomes}
            assert ids & {"X", "Y"} == chromosomes
