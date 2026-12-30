# Writes src/main/craft/latex/names.json: which commands and environments LaTeX itself, each class and each package bring along.
# It tells an unknown command from a package that was forgotten, and it is the list of what a document from Bob may use.
# Asked of a real LuaLaTeX, which can list all that it knows:  python3 scripts/latex-names.py
import concurrent.futures, json, os, re, subprocess, tempfile

CLASSES = 'article report book letter beamer exam scrartcl scrreprt scrbook scrlttr2 IEEEtran amsart amsbook elsarticle memoir standalone revtex4-2 acmart'.split()
PACKAGES = '''inputenc fontenc babel csquotes geometry fancyhdr titlesec tocloft setspace parskip microtype lmodern mathptmx  helvet palatino courier charter fontspec unicode-math
amsmath amssymb amsthm amsfonts mathtools bm mathrsfs cancel esint physics braket siunitx mhchem chemfig nicefrac xfrac units gensymb textcomp
graphicx xcolor tikz pgfplots pgfplotstable caption subcaption float wrapfig placeins adjustbox overpic rotating pdflscape tcolorbox mdframed framed eso-pic
array tabularx booktabs multirow longtable makecell threeparttable dcolumn colortbl tabulary diagbox
enumitem hyperref url cleveref varioref nameref bookmark footmisc xspace ragged2e lipsum blindtext verbatim listings algorithm algpseudocode algorithmic algorithm2e
natbib biblatex cite appendix abstract authblk lineno todonotes comment multicol etoolbox calc ifthen lastpage soul ulem marvosym pifont circuitikz tikz-cd qrcode epigraph datetime2 isodate pdfpages changepage needspace titling'''.split()
# What reads, writes, starts or builds names out of letters stays out, whoever defines it.
NEVER = re.compile(r'^(?:input|include|includeonly|InputIfFileExists|IfFileExists|subfile\w*|import|openin|openout|closein|closeout|read|readline|write|immediate|special|directlua|latelua|luaexec|luadirect\w*|csname|endcsname|ifcsname|catcode|scantokens|uppercase|lowercase|expandafter|noexpand|escapechar|endlinechar|makeatletter|makeatother|ExplSyntax\w*|csuse|csdef|csedef|csgdef|cslet|csletcs|csxdef|letcs|csappto|cspreto|nameuse|namedef|UseName|NameUse|ShellEscape|pdfshellescape|shellescape|usepackage|RequirePackage|LoadClass\w*|PassOptions\w*|verbatiminput|verbatimtabinput|lstinputlisting|inputminted|VerbatimInput|includegraphics|includepdf|includemovie|includestandalone|pgfplotstableread\w*|pgfplotstabletypesetfile|pgfplotstableinput|pgfutil\w*|pgfkeys\w*|pgfplotsset|filecontents|begin|end|documentclass|bibliography|addbibresource|bibliographystyle|write\w*|\w*openout\w*|\w*openin\w*|pdfobj|pdfliteral|pdfextension|pdffile\w*|pdfmdfivesum|pdfcreationdate|pdfunescape\w*|pdfescape\w*|XeTeX\w*|lua\w*|system|jobname|everyjob|everypar|everyeof|batchmode|errorstopmode|scrollmode|nonstopmode|dump|tracing\w+|meaning|showthe|show|showbox|showtokens|embedfile|attachfile\w*|href@\w*|run|movie|sound|hyperlinkmovie|media9|includemedia|animategraphics|url@\w*|addplotgraphicsnatural|tikzexternal\w*|usetikzlibrary|usepgfplotslibrary|usepgflibrary|tcbuselibrary|tcbinputlisting|tcbincludegraphics|tcbincludepdf|DTLloaddb|input\w+|endinput|afterassignment|futurelet|toksdef|chardef|mathchardef|countdef|dimendef|skipdef|muskipdef)$')

def ask(head, body='', tex='lualatex'):
    with tempfile.TemporaryDirectory() as d:
        lua = r'''\directlua{local f=io.open("names.txt","w") for _,t in ipairs(tex.hashtokens()) do if t:match("^[A-Za-z]+$") then local c=token.create(t) if c.cmdname and not c.cmdname:match("undefined") then f:write(t,string.char(10)) end end end f:close()}'''
        open(os.path.join(d, 'x.tex'), 'w').write(head + '\n\\begin{document}\n' + lua + body + 'x\n\\end{document}\n')
        subprocess.run([tex, '-interaction=nonstopmode', 'x.tex'], cwd=d, capture_output=True, timeout=110)
        try: return set(open(os.path.join(d, 'names.txt')).read().split())
        except FileNotFoundError: return None

jobs = [('class', c, '\\documentclass{%s}%s' % (c, '')) for c in CLASSES] + [('package', p, '\\documentclass{article}\\usepackage{%s}' % p) for p in PACKAGES]
with concurrent.futures.ThreadPoolExecutor(4) as pool: got = dict(zip([(k, n) for k, n, _ in jobs], pool.map(lambda j: ask(j[2]), jobs)))
kernel = ask('\\documentclass{minimal}')
base = got[('class', 'article')]
INNER = re.compile(r'^(?:pgf(?!plots$|plotstabletypeset$|mathsetmacro$|mathtruncatemacro$|mathsetlength$|mathsetseed$|mathrandominteger$|mathprintnumber$|mathresult$|mathparse$|deflinearaxis)|tikz(?!$|set$|style$|cdset$|markpos)|Hy[A-Z]|Hy$|XC|KV|Gin|Gscale|blx|lst[A-Z]|beamer(?!button|goto|skip|return|link|rec)|bbl|if[A-Z]|luatex|hyx|adj|tcb[A-Z]|pdf(?!bookmark|page|outline|tooltip|info)|circuitikz[a-z]|ctikz(?!set|cir)|algocf|CT[a-z]|FP|MHB|MT|MH|SI[a-z])')
raw = lambda s: {n for n in s if not NEVER.match(n) and not INNER.match(n) and (not n.startswith('end') or n in ('endgroup', 'endfoot', 'endhead', 'endfirsthead', 'endlastfoot'))}
sort = lambda s: ' '.join(sorted(raw(s)))
envs = lambda s: ' '.join(sorted(n for n in s if 'end' + n in s and not NEVER.match(n)))
out = {'kernel': sort(kernel), 'classes': {}, 'packages': {}, 'environments': {}}
allnames = set(base)
for (k, n), s in got.items():
    if s is None: print('not here:', n); continue
    more = s - (kernel if k == 'class' else base) - (got[('package', 'tikz')] - got[('package', 'graphicx')] if k == 'package' and n in ('pgfplots', 'pgfplotstable', 'circuitikz', 'tikz-cd', 'todonotes') else set())
    out['classes' if k == 'class' else 'packages'][n] = sort(more)
    out['environments'][n] = envs(more)
    allnames |= s
file = os.path.join(os.path.dirname(__file__), '..', 'src', 'main', 'craft', 'latex', 'names.json')
json.dump(out, open(file, 'w'), separators=(',', ':'))
print(len(out['classes']), 'classes', len(out['packages']), 'packages', len(allnames), 'names', os.path.getsize(file))
