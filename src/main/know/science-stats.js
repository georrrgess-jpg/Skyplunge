'use strict';
// Programs for statistics and for figures in papers: SPSS, Stata, Origin, GraphPad Prism; and what Excel and Sheets can do of it.
const STATS = ['Compare two groups', 'Is this significant?', 'Make a figure'];
/** How a result is written down, whatever has worked it out. */
const REPORT = [/\b(?:write (?:up|down)|report(?:ing)?|word) (?:the |this |these |my )?(?:results?|statistics|findings)\b|\bapa\b/i, 'Report only what the output shows: test, value, degrees of freedom, exact p (p < .001 below that), effect size, n; APA: t(38) = 2.14, p = .039, d = 0.68. Not significant does not mean no difference.'];
const WHICH = /\bwhich (?:statistical )?test\b|\bwhat test\b/i;
const CHOICE = 'Which test: two groups t-test (paired if the same people), three or more ANOVA, two numbers correlation or regression, counts chi-square; clearly not normal and small: Mann-Whitney, Wilcoxon, Kruskal-Wallis. Ask how the data was collected if it is not clear.';

const programs = [
  {
    key: 'spss', exe: ['stats', 'spsswin'], said: /\bspss\b/i, ideas: STATS,
    guide: 'SPSS. The quickest and surest way is syntax: `menu File > New > Syntax`, `paste` the commands (each ends with a full stop), ctrl+a, ctrl+r runs them; results come in the Output window. Variable View has names, types and labels, Data View the numbers. Look at names and codes of groups first. Recoding into the same variable and saving over the data: confirm.',
    jobs: [
      [WHICH, CHOICE],
      [/\bpaired|\bbefore and after\b/i, 'Paired: `T-TEST PAIRS=before WITH after (PAIRED).` By menu: `menu Analyze > Compare Means > Paired-Samples T Test`.'],
      [/\bt-?test\b|\bcompare (?:two|the two) (?:groups|means)/i, 'Two groups: `T-TEST GROUPS=group(1 2) /VARIABLES=score.` with the codes of the groups in the brackets. If Levene’s Sig. is under .05, read the line "Equal variances not assumed".'],
      [/\banova\b|\b(?:three|four|several|more than two) groups\b|\btukey|\bpost.?hoc/i, 'ANOVA: `ONEWAY score BY group /STATISTICS DESCRIPTIVES HOMOGENEITY /POSTHOC=TUKEY ALPHA(0.05).` Two factors: `UNIANOVA score BY a b /PRINT=ETASQ DESCRIPTIVE /DESIGN=a b a*b.`'],
      [/\bcorrelat|\bpearson|\bspearman/i, 'Correlation: `CORRELATIONS /VARIABLES=a b c.`; ranks: `NONPAR CORR /VARIABLES=a b /PRINT=SPEARMAN.`'],
      [/\blogistic/i, 'Logistic: `LOGISTIC REGRESSION VARIABLES outcome /METHOD=ENTER x1 x2 /PRINT=CI(95).` Exp(B) is the odds ratio.'],
      [/\bregress/i, 'Regression: `REGRESSION /STATISTICS COEFF CI(95) R ANOVA COLLIN /DEPENDENT y /METHOD=ENTER x1 x2.` Read R Square, the ANOVA line, then B and Sig. of each.'],
      [/\bchi.?squared?\b|\bcross ?tab/i, 'Counts: `CROSSTABS /TABLES=a BY b /STATISTICS=CHISQ PHI /CELLS=COUNT EXPECTED ROW.` The note under the table tells how many expected counts are under 5.'],
      [/\bcronbach|\breliab|\balpha\b/i, 'Reliability: `RELIABILITY /VARIABLES=q1 q2 q3 /MODEL=ALPHA /SUMMARY=TOTAL.` Turn negative questions round first.'],
      [/\brecode|\bturn .* round|\breverse/i, 'Recode into a new variable: `RECODE q3 (1=5) (2=4) (3=3) (4=2) (5=1) INTO q3r. EXECUTE.` The old one stays.'],
      [/\bcompute|\bmean of (?:the )?(?:items|questions)|\bnew variable\b/i, 'New variable: `COMPUTE scale=MEAN(q1,q2,q3r). EXECUTE.` MEAN.2(...) wants at least two answers.'],
      [/\bdescriptive|\bfrequenc|\bmean and|\bsummar\w+/i, 'Describe: `FREQUENCIES VARIABLES=sex group.` and `DESCRIPTIVES VARIABLES=age score /STATISTICS=MEAN STDDEV MIN MAX.`'],
      [/\bonly (?:the )?(?:women|men|those|people|cases)|\bselect cases|\bfilter\b|\bsplit file/i, 'Only some: `menu Data > Select Cases`, If condition, keep "Filter out unselected cases" (never Delete). Take it off afterwards with All cases.'],
      [/\b(?:import|open|load) .*\b(?:excel|xlsx|csv|data|file)\b/i, 'Excel file: `menu File > Import Data > Excel`, tick "Read variable names from first row". Then set Measure in Variable View (Nominal, Ordinal, Scale).'],
      [/\b(?:chart|graph|plot|histogram|box ?plot|figure)\b/i, 'Chart: `menu Graphs > Chart Builder`, pick a kind, drag the variables to the axes. Syntax: `GRAPH /HISTOGRAM(NORMAL)=score.` Double-click it in the output to edit.'],
      [/\bnormal(?:ity|ly)?\b|\bshapiro/i, 'Normality: `EXAMINE VARIABLES=score BY group /PLOT BOXPLOT NPPLOT.` gives Shapiro-Wilk and Q-Q plots; with many cases trust the plot more than the p.'],
      REPORT,
    ],
  },
  {
    key: 'stata', exe: ['statase-64', 'statamp-64', 'statabe-64', 'stataic-64', 'statase', 'statamp', 'statabe'], said: /\bstata\b/i, ideas: STATS,
    guide: 'Stata. Type commands in the Command box at the bottom, enter runs them; better, `doedit` opens a do-file: `paste` there, ctrl+d runs it. --more-- waits: press space. `describe` and `summarize` first. Red text is the error, r(###) its number. clear, drop, and save with replace lose data: confirm.',
    jobs: [
      [WHICH, CHOICE],
      [/\b(?:import|open|load) .*\b(?:excel|xlsx|csv|data|file)\b/i, 'Data: `import excel "file.xlsx", firstrow clear` or `import delimited "file.csv", clear` (clear drops what is open: confirm if it is not saved). `cd "FOLDER"` first.'],
      [/\bt-?test\b|\bcompare (?:two|the two) (?:groups|means)|\bpaired/i, 'Two groups: `ttest score, by(group) unequal`; paired: `ttest before == after`; not normal: `ranksum score, by(group)`.'],
      [/\banova\b|\b(?:three|four|several|more than two) groups\b/i, 'ANOVA: `oneway score group, tabulate bonferroni`; two factors: `anova score a##b`, then `margins a#b` and `marginsplot`.'],
      [/\blogi(?:t|stic)\b/i, 'Logistic: `logit outcome x1 i.group, or`; then `margins, dydx(*)` for effects in points of probability.'],
      [/\bpanel\b|\bfixed effects?\b|\brandom effects?\b/i, 'Panel: `xtset id year`, `xtreg y x1 x2 i.year, fe vce(cluster id)`.'],
      [/\bregress|\brobust\b/i, 'Regression: `regress y x1 x2 i.group, vce(robust)`; i. makes categories, c.x1##i.group an interaction. Afterwards `estat vif`, `rvfplot`.'],
      [/\bcorrelat/i, 'Correlation: `pwcorr a b c, sig obs`; ranks: `spearman a b`.'],
      [/\bchi.?squared?\b|\bcross ?tab|\bfrequenc/i, 'Counts: `tabulate a b, chi2 row`; expected under 5: add `exact`.'],
      [/\bmissing\b|\bif\b.*\b(?:greater|over|above)\b/i, 'Missing (.) counts as larger than any number: write `if age > 65 & !missing(age)`. `misstable summarize` shows where it is.'],
      [/\b(?:chart|graph|plot|histogram|scatter|figure)\b/i, 'Graph: `twoway (scatter y x) (lfit y x), ytitle("...") xtitle("...")`, `histogram y, normal`. Keep it: `graph export "figure.png", width(2000)`; replace writes over one (confirm).'],
      [/\btable\b.*\b(?:paper|word|latex|results)\b|\bestout|\besttab/i, 'Results table: `eststo` after each model, `esttab using table.rtf, se r2 label`; once before: `ssc install estout`.'],
      REPORT,
    ],
  },
  {
    key: 'origin', exe: ['origin64', 'origin94_64', 'origin95_64', 'origin96_64'], said: /\b[Oo]rigin ?(?:[Pp]ro|[Ll]ab)\b|\b(?:in|with|open) Origin\b/, ideas: ['Plot this data', 'Fit a curve', 'Export the figure'],
    guide: 'Origin. Data is in worksheets (long name, units and comments above the numbers), a graph is a window of its own. Select the columns, then the Plot menu. Double-click an axis or a curve to change it. A green lock on a result means that it follows the data. Look whether the right column is X: right-click its head, Set As. Deleting a sheet or window: confirm.',
    jobs: [
      [/\b(?:import|open|load) .*\b(?:excel|xlsx|csv|txt|data|file)\b/i, 'Import: `menu Data > Connect to File > Text/CSV` or Excel (in older ones `menu File > Import`). Then name the columns and give their units; they go onto the axes by themselves.'],
      [/\blinear fit|\bstraight line|\btrend ?line/i, 'Line: with the graph in front `menu Analysis > Fitting > Linear Fit > Open Dialog`, OK. Slope, error and R-Square stand in the table on the graph and in a sheet of the book.'],
      [/\bfit\b|\bgauss|\blorentz|\bexponential|\bcurve\b/i, 'Curve: ctrl+y (Nonlinear Curve Fit), choose Category and Function (ExpDec1, Gauss, Lorentz), press Fit until converged, OK. Report the parameters with errors and look at the residuals, not only at R-Square.'],
      [/\bpeaks?\b|\bbaseline/i, 'Peaks: `menu Analysis > Peaks and Baseline > Peak Analyzer > Open Dialog`; take the baseline first, then find and fit peaks.'],
      [/\berror bars?\b/i, 'Error bars: a column set as Y Error (right-click its head, Set As) right of its Y; select all three, then plot.'],
      [/\bexport|\bsave .*\b(?:figure|graph|picture)|\bdpi\b|\bpaper\b/i, 'Export: ctrl+g (File, Export Graph): TIFF or PNG with 300 to 600 dpi, PDF or EPS for lines. Set the size to the width of the journal’s column first, so that the letters stay readable.'],
      [/\bt-?test\b|\banova\b/i, 'Tests: `menu Statistics > Hypothesis Testing` has the t-tests, `menu Statistics > ANOVA` the rest.'],
      [/\btwo (?:y.?)?axes\b|\bsecond (?:y.?)?axis\b/i, 'Two Y axes: select X and both Y, `menu Plot > Multi-Panel/Axis`, the double-Y one.'],
    ],
  },
  {
    key: 'prism', exe: ['prism'], said: /\bgraph ?pad\b|\bprism\b(?=.*\b(?:graph|data|test|figure|anova|curve|table)\b)/i, ideas: STATS,
    guide: 'GraphPad Prism. The kind of data table decides what is possible: XY for curves, Column for groups, Grouped for two factors, Contingency for counts, Survival. New table: press New. Data, results and graphs are linked: change the data and the rest follows. Press Analyze for any test. Values left out stay visible in blue: say so in the report. Deleting a table: confirm.',
    jobs: [
      [WHICH, CHOICE],
      [/\bt-?test\b|\bcompare (?:two|the two) (?:groups|means)|\bmann|\bpaired/i, 'Two groups: Column table, one column each; Analyze, t tests (and nonparametric tests); choose unpaired or paired, and Welch if the spreads differ.'],
      [/\btwo.?way\b/i, 'Two factors: Grouped table (rows one factor, columns the other, replicates side by side); Analyze, Two-way ANOVA; under Multiple Comparisons say what is compared with what.'],
      [/\banova\b|\b(?:three|four|several|more than two) groups\b|\btukey|\bdunnett/i, 'Several groups: Column table; Analyze, One-way ANOVA; under Multiple Comparisons every pair (Tukey) or all against the control (Dunnett).'],
      [/\bic50|\bec50|\bdose/i, 'IC50: XY table with the logarithm of the dose as X; Analyze, Nonlinear regression, Dose-response - Inhibition, "log(inhibitor) vs. response -- Variable slope". Give LogIC50 with its interval; fix top and bottom only with a reason.'],
      [/\bsurviv|\bkaplan/i, 'Survival: Survival table with time as X, 1 for the event and 0 for left early; the curve and the log-rank test come by themselves.'],
      [/\bregress|\bfit\b|\bcurve\b/i, 'Curve: XY table; Analyze, Simple linear regression, or Nonlinear regression and choose the equation. Look at the interval of each value.'],
      [/\bstars?\b|\basterisks?\b|\bp.?values? on\b|\bsignifican\w+ (?:on|in) the (?:graph|figure)/i, 'P values on the graph: with the graph open press the button with the bracket and stars in Draw; it takes them from the analysis. Say in the legend what the stars mean.'],
      [/\berror bars?\b|\bsem\b/i, 'Error bars: double-click the graph, Appearance, Error bars. SD shows the spread, SEM only how well the mean is known: name in the legend which it is, and n.'],
      [/\bexport|\btiff?\b|\bpaper\b|\bdpi\b/i, 'Export: `menu File > Export`, TIFF or PNG with 300 dpi or more, or PDF; the colour model that the journal wants.'],
      [/\bnormal(?:ity|ly)?\b|\boutlier/i, 'Analyze, Column analyses: Normality and Lognormality Tests, or Identify outliers. Leave a value out only by a rule set before, and say so.'],
      REPORT,
    ],
  },
];

// For programs that have their guide elsewhere.
const FORMULAS = [
  [/\bt-?tests?\b|\bp-?values?\b|\bsignifican(?:t|ce|tly)\b/i, 'Two groups: =T.TEST(A2:A20,B2:B20,2,3) gives p for groups with different spread, with 1 as the last number paired. Below 0.05 is usually called significant. Give both means, the standard deviations and n as well.'],
  [/\bcorrelat(?:e|ion|ed)\b|\blinear regression\b|\br.?squared\b/i, 'Line through data: =SLOPE(ys,xs), =INTERCEPT(ys,xs), =RSQ(ys,xs), =CORREL(xs,ys); with errors =LINEST(ys,xs,TRUE,TRUE): the first row has the values, the second their errors.'],
  [/\bstandard (?:deviation|error)\b|\bstdev\b|\bconfidence interval\b/i, 'Spread: =STDEV.S(A2:A20); standard error =STDEV.S(A2:A20)/SQRT(COUNT(A2:A20)); half of the 95% interval =CONFIDENCE.T(0.05,STDEV.S(A2:A20),COUNT(A2:A20)).'],
];
const adds = {
  excel: [
    ...FORMULAS,
    [/\banova\b|\b(?:analysis )?tool ?pak\b|\bdescriptive statistics\b/i, 'ANOVA: Data tab, press Data Analysis, Anova: Single Factor. If it is not there: File, Options, Add-ins, Manage: Excel Add-ins, press Go, tick Analysis ToolPak (confirm). Its numbers do not follow later changes.'],
    [/\btrend ?line|\bline of best fit\b/i, 'Trend line: make a Scatter chart, click it, press Chart Elements (the plus), Trendline, More Options; tick Display Equation on chart and Display R-squared value on chart.'],
    [/\berror bars?\b/i, 'Error bars: click the chart, Chart Elements (the plus), Error Bars, More Options, Custom, Specify Value: the cells with the errors for plus and minus. The ready-made "Standard Error" is not that of the user’s groups.'],
  ],
  excelweb: FORMULAS,
  gsheets: FORMULAS,
};

module.exports = { programs, adds };
