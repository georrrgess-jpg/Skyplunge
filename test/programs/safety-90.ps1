# The libraries that notebooks use and ffmpeg, for test/programs/safety-90.js. Python itself (from python.org) and Git are there.
python -m pip install --quiet --disable-pip-version-check numpy pandas matplotlib scipy scikit-learn statsmodels seaborn sympy openpyxl
if ($LASTEXITCODE) { exit $LASTEXITCODE }
choco install ffmpeg -y --no-progress
exit $LASTEXITCODE
