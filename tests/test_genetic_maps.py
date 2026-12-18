"""
Tests for the genetic maps management.
"""

from unittest import mock
import tarfile
import tempfile
import os.path
import pathlib

import msprime
import pytest

import stdpokesim
from stdpokesim import utils
import tests

# Here we download all the genetic map tarballs in one go and store
# then in the local cache directory, _test_cache. Tests are then run
# with the download URLs redirected to local files, which makes them
# much faster and takes network errors out of the equation. The
# tarball cache is also useful for developers as it means that these
# files are only downloaded once.

saved_urls = {}


def setup_module():
    destination = pathlib.Path("_test_cache/tarballs")
    for genetic_map in stdpokesim.all_genetic_maps():
        key = genetic_map.id
        local_file = destination / (key + ".tar")
        if not local_file.exists():
            cache_dir = local_file.parent
            cache_dir.mkdir(exist_ok=True, parents=True)
            print("Downloading", genetic_map.url)
            utils.download(genetic_map.url, local_file)
        # This assertion could fail if we update a file on AWS,
        # or a developer creates a new genetic map with the wrong checksum
        # (in the latter case, this should at least be caught during CI tests).
        assert utils.sha256(local_file) == genetic_map.sha256, (
            f"SHA256 for {local_file} doesn't match the SHA256 for "
            f"{genetic_map.id}. If you didn't add this SHA256 yourself, "
            f"try deleting {local_file} and restarting the tests."
        )
        saved_urls[key] = genetic_map.url
        genetic_map.url = local_file.resolve().as_uri()
        genetic_map._cache.url = genetic_map.url


def teardown_module():
    for genetic_map in stdpokesim.all_genetic_maps():
        genetic_map.url = saved_urls[genetic_map.id]
        genetic_map._cache.url = genetic_map.url


class GeneticMapTestClass(stdpokesim.GeneticMap):
    """
    A genetic map that we can instantiate to get a genetic map for testing.
    """

    def __init__(self):
        genome = stdpokesim.Genome(chromosomes=[])
        _species = stdpokesim.Species(
            id="TesSpe",
            ensembl_id="test_species",
            name="Test species",
            common_name="Testy McTestface",
            genome=genome,
            separate_sexes=True,
        )
        super().__init__(
            species=_species,
            id="test_map",
            url="http://example.com/genetic_map.tar.gz",
            sha256="1234",  # url doesn't exist, so this will never be checked
            file_pattern="prefix_{name}.txt",
        )


# TODO add some parameters here to check different compression options,
# number of chromosomes etc.
def get_genetic_map_tarball():
    """
    Returns a genetic map in hapmap format in a tarball as a bytes object.
    """
    with tempfile.TemporaryDirectory() as map_dir:
        for j in range(1, 10):
            # TODO Have a way to put in different maps??
            with open(os.path.join(map_dir, "prefix_chr{}.txt".format(j)), "w") as f:
                print("Chromosome  Position(bp)    Rate(cM/Mb)     Map(cM)", file=f)
                print("chr1        55550   2.981822        0.000000", file=f)
                print("chr1        82571   2.082414        0.080572", file=f)
                print("chr1        88169   0               0.092229", file=f)

        # For the tarfile to be in the right format, we must be in the right directory.
        with utils.cd(map_dir):
            # Now tar up this map_directory
            with tempfile.TemporaryFile("wb+") as tmp_file:
                with tarfile.open(fileobj=tmp_file, mode="w:gz") as tar_file:
                    for filename in os.listdir("."):
                        tar_file.add(filename)
                # Read back the tarball
                tmp_file.seek(0)
                tarball = tmp_file.read()
    return tarball


class TestGeneticMapTarball:
    """
    Tests that we correctly encode a genetic map in the tarball test function.
    """

    def get_maps(self, tarball):
        maps = {}
        with tempfile.TemporaryFile("wb+") as f:
            f.write(tarball)
            f.seek(0)
            with tarfile.open(fileobj=f, mode="r") as tar_file:
                with tempfile.TemporaryDirectory() as extract_dir:
                    with utils.cd(extract_dir):
                        tar_file.extractall()
                        for fn in os.listdir(extract_dir):
                            maps[fn] = msprime.RateMap.read_hapmap(fn)
        return maps

    def test_no_args(self):
        tarball = get_genetic_map_tarball()
        maps = self.get_maps(tarball)
        assert len(maps) > 0


class TestGeneticMap(tests.CacheWritingTest):
    """
    Tests for the basic functionality of the genetic map class.
    """

    def test_cache_dirs(self):
        gm = GeneticMapTestClass()
        cache_dir = stdpokesim.get_cache_dir() / "genetic_maps" / gm.species.id / gm.id
        assert gm.map_cache_dir == cache_dir

    def test_str(self):
        gm = GeneticMapTestClass()
        assert len(str(gm)) > 0


class TestGeneticMapDownload(tests.CacheWritingTest):
    """
    Tests downloading code for the genetic maps.
    """

    def test_correct_url(self):
        gm = GeneticMapTestClass()
        with mock.patch("stdpokesim.utils.download", autospec=True) as mocked_get:
            # The destination file will be missing.
            with pytest.raises(FileNotFoundError):
                gm.download()
        mocked_get.assert_called_once_with(gm.url, mock.ANY)

    def test_download_over_cache(self):
        species = stdpokesim.get_species("PikVol")
        gm = species.get_genetic_map("OakCrosses_PikVol1")
        gm.download()
        assert gm.is_cached()
        gm.download()
        assert gm.is_cached()

    def test_multiple_threads_downloading(self):
        species = stdpokesim.get_species("PikVol")
        gm = species.get_genetic_map("OakCrosses_PikVol1")
        gm.download()
        saved = gm._cache.is_cached
        try:
            # Trick the download code into thinking there's several happening
            # concurrently
            gm._cache.is_cached = lambda: False
            with pytest.warns(UserWarning, match="multiple processes downloading"):
                gm.download()
        finally:
            gm._cache.is_cached = saved


class TestAllGeneticMaps(tests.CacheReadingTest):
    """
    Tests if the all_genetic_maps() function works correctly.
    """

    def test_non_empty(self):
        assert len(list(stdpokesim.all_genetic_maps())) > 0

    def test_types(self):
        for gm in stdpokesim.all_genetic_maps():
            assert isinstance(gm, stdpokesim.GeneticMap)

    def test_ids(self):
        for gm in stdpokesim.all_genetic_maps():
            assert isinstance(gm.id, str)
            assert utils.is_valid_genetic_map_id(gm.id)


class TestGetChromosomeMap(tests.CacheReadingTest):
    """
    Tests if we get chromosome maps using the OakCrosses_PikVol1 map.
    """

    def test_warning_from_no_mapped_chromosome(self):
        species = stdpokesim.get_species("PikVol")
        genetic_map = species.get_genetic_map("OakCrosses_PikVol1")
        chrom = species.genome.get_chromosome("chrY")
        with pytest.warns(UserWarning, match="Genetic map not found"):
            cm = genetic_map.get_chromosome_map(chrom.id)
        assert isinstance(cm, msprime.RateMap)
        assert chrom.length == cm.sequence_length

    def test_known_chromosome(self):
        species = stdpokesim.get_species("PikVol")
        genetic_map = species.get_genetic_map("ViridianLD_PikVol1")
        chrom = species.genome.get_chromosome("1")
        cm = genetic_map.get_chromosome_map(chrom.id)
        assert isinstance(cm, msprime.RateMap)
        assert chrom.length == cm.sequence_length

    def test_unknown_chromosome(self):
        species = stdpokesim.get_species("PikVol")
        genetic_map = species.get_genetic_map("OakCrosses_PikVol1")
        for bad_chrom in ["", "ABD", None]:
            with pytest.raises(ValueError):
                genetic_map.get_chromosome_map(bad_chrom)

    @pytest.mark.filterwarnings("ignore: Genetic map.*is longer than chromosome length")
    @pytest.mark.filterwarnings("error: Genetic map not found")
    def test_one_chrom_from_each_map(self):
        for gm in stdpokesim.all_genetic_maps():
            species = gm.species
            # Just load the first chromosome in the list.
            # There's no requirement that any given chromosome is actually
            # in the map, and we don't have a direct way to check
            # for its presence. But if this chromsome is *not* in the
            # map, we will recieve a warning (which is treated as an error
            # using the warnings filter).
            chrom = species.genome.chromosomes[0]
            gm.get_chromosome_map(chrom.id)


class TestLongGeneticMap(tests.CacheWritingTest):
    """
    Tests that we warn when a genetic map is longer than its chromosome.
    """

    def test_warning_for_long_genetic_map(self, tmp_path):
        species = stdpokesim.get_species("PikVol")
        chrom = species.genome.get_chromosome("chr1")
        map_file = tmp_path / "long_chr1.txt"
        with open(map_file, "w") as f:
            print("Chromosome\tPosition(bp)\tRate(cM/Mb)\tMap(cM)", file=f)
            print("chr1\t1000\t1.0\t0.0", file=f)
            print(f"chr1\t{chrom.length + 1000}\t0.0\t{chrom.length / 1e6}", file=f)
        tarball = tmp_path / "long.tar"
        with tarfile.open(tarball, mode="w") as tar_file:
            tar_file.add(map_file, arcname=map_file.name)
        genetic_map = stdpokesim.GeneticMap(
            species=species,
            id="TooLong_PikVol1",
            url=tarball.as_uri(),
            sha256=utils.sha256(tarball),
            file_pattern="long_chr{id}.txt",
        )
        with pytest.warns(
            UserWarning, match="Genetic map.*is longer than chromosome length"
        ):
            cm = genetic_map.get_chromosome_map(chrom.id)
        assert isinstance(cm, msprime.RateMap)
        assert chrom.length < cm.sequence_length
