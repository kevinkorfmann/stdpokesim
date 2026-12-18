"""
Tests for the maintenance code that generates the catalog.
"""

import stdpokesim
from stdpokesim import utils
from maintenance import lore
from maintenance import main as maint
from maintenance import pokedex


class TestPokedex:
    def test_complete(self):
        assert [p.dex for p in pokedex.POKEMON] == list(range(1, 1026))
        assert pokedex.POKEMON[:151] == pokedex.GENERATION_ONE

    def test_ids(self):
        for p in pokedex.POKEMON:
            assert utils.is_valid_species_id(p.id)
            assert utils.is_valid_species_name(p.binomial)
            assert utils.is_valid_species_common_name(p.name)
            assert pokedex.BY_ID[p.id] is p
            assert pokedex.BY_DEX[p.dex] is p

    def test_types(self):
        assert len(pokedex.TYPES) == 18
        assert len(pokedex.FIRST_GENERATION_TYPES) == 15
        for later_type in ["Steel", "Dark", "Fairy"]:
            assert later_type not in pokedex.FIRST_GENERATION_TYPES
        for p in pokedex.POKEMON:
            types = pokedex.TYPES
            if p.generation == 1:
                types = pokedex.FIRST_GENERATION_TYPES
            assert p.type1 in types
            assert p.type2 is None or p.type2 in types
            assert p.type1 != p.type2

    def test_slugs(self):
        assert pokedex.BY_DEX[29].slug == "nidoran-f"
        assert pokedex.BY_DEX[83].slug == "farfetchd"
        assert pokedex.BY_DEX[122].slug == "mr-mime"
        assert pokedex.BY_DEX[250].slug == "ho-oh"
        assert pokedex.BY_DEX[250].genus == "Hooh"
        assert pokedex.BY_DEX[233].genus == "Porygon"
        for p in pokedex.POKEMON:
            assert p.slug == p.slug.lower()
            assert p.slug.isascii()

    def test_lines(self):
        for p in pokedex.POKEMON:
            assert p.dex in p.line
            assert 1 <= p.stage <= 3
            assert pokedex.BY_DEX[p.line[0]].stage == 1

    def test_categories(self):
        counts = {}
        for p in pokedex.POKEMON:
            counts[p.category] = counts.get(p.category, 0) + 1
        assert set(counts) == set(maint.POPULATION_SIZE)
        first = pokedex.GENERATION_ONE
        assert sum(p.category == "legendary" for p in first) == 5
        assert sum(p.category == "fossil" for p in first) == 5
        assert counts["fossil"] == 25


class TestGenerator:
    def test_catalog_is_up_to_date(self):
        # If this fails, run `python -m maintenance`.
        assert maint.stale_files() == []

    def test_deterministic(self):
        p = pokedex.BY_ID["PikVol"]
        assert maint.species_parameters(p) == maint.species_parameters(p)
        params = maint.species_parameters(p)
        spec = lore.GENETIC_MAPS["PikVol"][0]
        assert maint.make_genetic_map(p, params, spec) == maint.make_genetic_map(
            p, params, spec
        )

    def test_tarball_is_reproducible(self):
        files = {"a.txt": "one\n", "b.txt": "two\n"}
        assert maint.make_tarball(files) == maint.make_tarball(files)

    def test_write(self, tmp_path):
        num_files = maint.write(tmp_path)
        assert num_files == len(maint.generate())
        assert maint.stale_files(tmp_path) == []
        stale = tmp_path / "stdpokesim" / "catalog" / "PikVol" / "species.py"
        stale.write_text("# edited by hand\n")
        extra = tmp_path / "stdpokesim" / "catalog" / "PikVol" / "extra.py"
        extra.write_text("")
        assert maint.stale_files(tmp_path) == [
            "stdpokesim/catalog/PikVol/extra.py",
            "stdpokesim/catalog/PikVol/species.py",
        ]

    def test_sig(self):
        assert maint.sig(123456, 2) == 120000
        assert maint.sig(0.000123456, 3) == 0.000123
        assert maint.sig(0) == 0

    def test_model_ids(self):
        for p in pokedex.POKEMON:
            params = maint.species_parameters(p)
            for spec in lore.demographic_models(p, params):
                assert utils.is_valid_demographic_model_id(spec["id"])
                times = [event[1] for event in spec.get("events", [])]
                assert times == sorted(times)

    def test_parameter_table(self):
        p = pokedex.BY_ID["TauGre"]
        params = maint.species_parameters(p)
        spec = lore.demographic_models(p, params)[1]
        table = maint.render_parameter_table(spec, params["generation_time"])
        assert "Mutation rate,1.1e-08" in table
        assert "Recombination rate,9e-09" in table
        model = stdpokesim.get_species("TauGre").get_demographic_model(spec["id"])
        assert model.mutation_rate == 1.1e-8
