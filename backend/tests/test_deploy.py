from app.config import ROOT_DIR


def test_vercel_installs_the_same_requirements():
    """Vercel reads the root file, everything else reads backend/."""
    assert (ROOT_DIR / "requirements.txt").read_text() == (ROOT_DIR / "backend" / "requirements.txt").read_text()
