"""Assemble the public portfolio and compiled FINAL app, never backend files."""
from pathlib import Path
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / '_site'
PORTFOLIO = ROOT / 'dist'
FINAL = ROOT / 'CSCI3210/FINAL/pixel-war/frontend/dist'
PUBLIC_EXTENSIONS = {
    '.html', '.css', '.js', '.json', '.svg', '.png', '.jpg', '.jpeg', '.gif',
    '.webp', '.avif', '.ico', '.txt', '.pdf', '.mp3', '.mp4', '.webm',
    '.woff', '.woff2', '.ttf', '.otf',
}


def is_public(path):
    if any(part.startswith('.') for part in path.parts):
        return False
    if path.parts[:2] == ('CSCI3210', 'FINAL'):
        return False  # Only the compiled app is published here.
    if any(part in {'node_modules', '__pycache__', 'backend'} for part in path.parts):
        return False
    if path.name in {'package.json', 'package-lock.json'}:
        return False
    return path.suffix.lower() in PUBLIC_EXTENSIONS


def main():
    if not (PORTFOLIO / 'index.html').is_file():
        raise SystemExit('Build the portfolio with npm run build first.')
    if not (FINAL / 'index.html').is_file():
        raise SystemExit('Build the FINAL frontend with npm run build first.')
    if SITE.is_symlink():
        raise SystemExit('Refusing to replace a symlink at _site.')
    if SITE.exists():
        shutil.rmtree(SITE)
    shutil.copytree(PORTFOLIO, SITE)
    tracked = subprocess.check_output(
        ['git', 'ls-files', '-z', '--', 'CSCI3210'], cwd=ROOT
    ).decode().split('\0')
    for name in filter(None, tracked):
        relative = Path(name)
        source = ROOT / relative
        if is_public(relative) and source.is_file() and not source.is_symlink():
            destination = SITE / relative
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, destination)
    shutil.copytree(FINAL, SITE / 'CSCI3210/FINAL')
    (SITE / '.nojekyll').touch()
    print('Pages artifact ready at _site/. FINAL is at /CSCI3210/FINAL/.')


if __name__ == '__main__':
    main()
