'use strict';
// The teams that people ask about, so that "the Leafs" is known without a network.
// One line each: place ; name ; short form in the scoreboard ; what else they are called.
// Leagues that change every summer are not listed by league: a club belongs to its country.

const { later } = require('../later');

// path: where the scoreboard keeps it. months: when it is played, 1 to 12, for names that two sports share.
// parts: how the game is divided, over: from which part on it is overtime. few: goals are few enough to tell each one.
const LEAGUES = {
  nba: { path: 'basketball/nba', sport: 'basketball', name: 'NBA', months: [10, 11, 12, 1, 2, 3, 4, 5, 6], parts: 'quarter', over: 5, mine: 'basketball' },
  wnba: { path: 'basketball/wnba', sport: 'basketball', name: 'WNBA', months: [5, 6, 7, 8, 9, 10], parts: 'quarter', over: 5, mine: 'WNBA', women: true },
  cbb: { path: 'basketball/mens-college-basketball', sport: 'basketball', name: 'men’s college basketball', months: [11, 12, 1, 2, 3, 4], parts: 'half', over: 3, college: true, mine: 'college basketball', query: { groups: 50, limit: 400 } },
  wcbb: { path: 'basketball/womens-college-basketball', sport: 'basketball', name: 'women’s college basketball', months: [11, 12, 1, 2, 3, 4], parts: 'quarter', over: 5, college: true, mine: 'women’s basketball', women: true, query: { groups: 50, limit: 400 } },
  nfl: { path: 'football/nfl', sport: 'football', name: 'NFL', months: [8, 9, 10, 11, 12, 1, 2], parts: 'quarter', over: 5, mine: 'football', few: true, weekly: true },
  cfb: { path: 'football/college-football', sport: 'football', name: 'college football', months: [8, 9, 10, 11, 12, 1], parts: 'quarter', over: 5, college: true, mine: 'college football', few: true, weekly: true, query: { groups: 80, limit: 300 } },
  mlb: { path: 'baseball/mlb', sport: 'baseball', name: 'MLB', months: [3, 4, 5, 6, 7, 8, 9, 10, 11], parts: 'inning', over: 10, mine: 'baseball', few: true },
  nhl: { path: 'hockey/nhl', sport: 'hockey', name: 'NHL', months: [10, 11, 12, 1, 2, 3, 4, 5, 6], parts: 'period', over: 4, mine: 'hockey', few: true },
  mls: { path: 'soccer/usa.1', sport: 'soccer', name: 'MLS', months: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11], over: 3, mine: 'soccer', few: true },
};
const soccer = (path, name, months = [8, 9, 10, 11, 12, 1, 2, 3, 4, 5]) => ({ path: `soccer/${path}`, sport: 'soccer', name, months, over: 3, mine: 'soccer', few: true });
Object.assign(LEAGUES, {
  epl: soccer('eng.1', 'Premier League'), eng2: soccer('eng.2', 'Championship'), laliga: soccer('esp.1', 'La Liga'), esp2: soccer('esp.2', 'Segunda División'),
  bundesliga: soccer('ger.1', 'Bundesliga'), seriea: soccer('ita.1', 'Serie A'), ligue1: soccer('fra.1', 'Ligue 1'), eredivisie: soccer('ned.1', 'Eredivisie'), portugal: soccer('por.1', 'Primeira Liga'), scotland: soccer('sco.1', 'Scottish Premiership'),
  ucl: soccer('uefa.champions', 'Champions League'), uel: soccer('uefa.europa', 'Europa League'),
});

const TABLE = {
  nba: `Atlanta;Hawks;ATL
Boston;Celtics;BOS;celts
Brooklyn;Nets;BKN
Charlotte;Hornets;CHA
Chicago;Bulls;CHI
Cleveland;Cavaliers;CLE;cavs
Dallas;Mavericks;DAL;mavs
Denver;Nuggets;DEN
Detroit;Pistons;DET
Golden State;Warriors;GS;dubs
Houston;Rockets;HOU
Indiana;Pacers;IND
LA;Clippers;LAC;los angeles clippers,clips
Los Angeles;Lakers;LAL;la lakers
Memphis;Grizzlies;MEM;grizz
Miami;Heat;MIA
Milwaukee;Bucks;MIL
Minnesota;Timberwolves;MIN;wolves,t-wolves,t wolves
New Orleans;Pelicans;NO;pels
New York;Knicks;NY;knickerbockers
Oklahoma City;Thunder;OKC;okc
Orlando;Magic;ORL
Philadelphia;76ers;PHI;sixers,seventy sixers,seventy-sixers
Phoenix;Suns;PHX
Portland;Trail Blazers;POR;blazers,trailblazers
Sacramento;Kings;SAC
San Antonio;Spurs;SA
Toronto;Raptors;TOR;raps
Utah;Jazz;UTAH
Washington;Wizards;WSH;wiz`,
  wnba: `Atlanta;Dream;ATL
Chicago;Sky;CHI
Dallas;Wings;DAL
Golden State;Valkyries;GS;valks
Houston;Comets;HOU
Indiana;Fever;IND
Las Vegas;Aces;LV
Los Angeles;Sparks;LA;la sparks
Minnesota;Lynx;MIN
New York;Liberty;NY
Phoenix;Mercury;PHX;merc
Portland;Fire;POR
Seattle;Storm;SEA
Toronto;Tempo;TOR
Washington;Mystics;WSH`,
  nfl: `Arizona;Cardinals;ARI;cards
Atlanta;Falcons;ATL
Baltimore;Ravens;BAL
Buffalo;Bills;BUF
Carolina;Panthers;CAR
Chicago;Bears;CHI
Cincinnati;Bengals;CIN
Cleveland;Browns;CLE
Dallas;Cowboys;DAL
Denver;Broncos;DEN
Detroit;Lions;DET
Green Bay;Packers;GB
Houston;Texans;HOU
Indianapolis;Colts;IND
Jacksonville;Jaguars;JAX;jags
Kansas City;Chiefs;KC
Las Vegas;Raiders;LV
Los Angeles;Chargers;LAC;la chargers,bolts
Los Angeles;Rams;LAR;la rams
Miami;Dolphins;MIA;fins
Minnesota;Vikings;MIN;vikes
New England;Patriots;NE;pats
New Orleans;Saints;NO
New York;Giants;NYG;g-men
New York;Jets;NYJ
Philadelphia;Eagles;PHI
Pittsburgh;Steelers;PIT
San Francisco;49ers;SF;niners,forty niners,forty-niners
Seattle;Seahawks;SEA;hawks
Tampa Bay;Buccaneers;TB;bucs,buccs
Tennessee;Titans;TEN
Washington;Commanders;WSH`,
  mlb: `Arizona;Diamondbacks;ARI;d-backs,dbacks,d backs
;Athletics;ATH;a's,oakland athletics,oakland a's,sacramento athletics
Atlanta;Braves;ATL
Baltimore;Orioles;BAL;o's
Boston;Red Sox;BOS;redsox
Chicago;Cubs;CHC;cubbies
Chicago;White Sox;CHW;whitesox
Cincinnati;Reds;CIN
Cleveland;Guardians;CLE
Colorado;Rockies;COL
Detroit;Tigers;DET
Houston;Astros;HOU;stros
Kansas City;Royals;KC
Los Angeles;Angels;LAA;la angels,halos,anaheim angels
Los Angeles;Dodgers;LAD;la dodgers
Miami;Marlins;MIA
Milwaukee;Brewers;MIL;brew crew
Minnesota;Twins;MIN
New York;Mets;NYM
New York;Yankees;NYY;yanks
Philadelphia;Phillies;PHI;phils
Pittsburgh;Pirates;PIT;bucs
San Diego;Padres;SD
San Francisco;Giants;SF
Seattle;Mariners;SEA
St. Louis;Cardinals;STL;cards
Tampa Bay;Rays;TB
Texas;Rangers;TEX
Toronto;Blue Jays;TOR;jays,bluejays
Washington;Nationals;WSH;nats`,
  nhl: `Anaheim;Ducks;ANA
Boston;Bruins;BOS
Buffalo;Sabres;BUF;sabers
Calgary;Flames;CGY
Carolina;Hurricanes;CAR;canes
Chicago;Blackhawks;CHI;hawks
Colorado;Avalanche;COL;avs
Columbus;Blue Jackets;CBJ
Dallas;Stars;DAL
Detroit;Red Wings;DET;wings
Edmonton;Oilers;EDM
Florida;Panthers;FLA
Los Angeles;Kings;LA;la kings
Minnesota;Wild;MIN
Montreal;Canadiens;MTL;habs,montréal canadiens
Nashville;Predators;NSH;preds
New Jersey;Devils;NJ
New York;Islanders;NYI;isles
New York;Rangers;NYR
Ottawa;Senators;OTT;sens
Philadelphia;Flyers;PHI
Pittsburgh;Penguins;PIT;pens
San Jose;Sharks;SJ
Seattle;Kraken;SEA
St. Louis;Blues;STL
Tampa Bay;Lightning;TB;bolts
Toronto;Maple Leafs;TOR;leafs,leaves,maple leaves,mapleleafs
Utah;Mammoth;UTAH;utah hockey club
Vancouver;Canucks;VAN;nucks
Vegas;Golden Knights;VGK;knights,las vegas golden knights
Washington;Capitals;WSH;caps
Winnipeg;Jets;WPG`,
};

// Clubs: the full name ; what people say ; other names. By country: which leagues to look in.
const CLUBS = {
  mls: [['mls'], `Atlanta United FC;Atlanta United;
Austin FC;Austin FC;
CF Montréal;CF Montréal;montreal impact,cf montreal
Charlotte FC;Charlotte FC;
Chicago Fire FC;Chicago Fire;
Colorado Rapids;the Rapids;rapids
Columbus Crew;Columbus Crew;crew
D.C. United;D.C. United;dc united
FC Cincinnati;FC Cincinnati;
FC Dallas;FC Dallas;
Houston Dynamo FC;Houston Dynamo;dynamo
Inter Miami CF;Inter Miami;
LA Galaxy;LA Galaxy;galaxy
LAFC;LAFC;los angeles fc,la fc
Minnesota United FC;Minnesota United;
Nashville SC;Nashville SC;
New England Revolution;New England Revolution;revolution,revs
New York City FC;New York City FC;nycfc
Red Bull New York;the Red Bulls;new york red bulls,red bulls
Orlando City SC;Orlando City;
Philadelphia Union;Philadelphia Union;
Portland Timbers;the Timbers;timbers
Real Salt Lake;Real Salt Lake;
San Diego FC;San Diego FC;
San Jose Earthquakes;the Earthquakes;earthquakes
Seattle Sounders FC;the Sounders;sounders,seattle sounders
Sporting Kansas City;Sporting Kansas City;sporting kc
St. Louis CITY SC;St. Louis City;st louis city
Toronto FC;Toronto FC;tfc
Vancouver Whitecaps;the Whitecaps;whitecaps`],
  england: [['epl', 'eng2'], `Arsenal;Arsenal;gunners
Aston Villa;Aston Villa;villa
AFC Bournemouth;Bournemouth;cherries
Birmingham City;Birmingham City;
Blackburn Rovers;Blackburn;
Brentford;Brentford;
Brighton & Hove Albion;Brighton;seagulls
Bristol City;Bristol City;
Burnley;Burnley;
Chelsea;Chelsea;
Coventry City;Coventry;
Crystal Palace;Crystal Palace;palace
Derby County;Derby County;
Everton;Everton;toffees
Fulham;Fulham;
Hull City;Hull City;
Ipswich Town;Ipswich;
Leeds United;Leeds;
Leicester City;Leicester;foxes
Liverpool;Liverpool;reds
Luton Town;Luton;
Manchester City;Manchester City;man city
Manchester United;Manchester United;man united,man u,man utd
Middlesbrough;Middlesbrough;
Millwall;Millwall;
Newcastle United;Newcastle;magpies
Norwich City;Norwich;
Nottingham Forest;Nottingham Forest;forest
Portsmouth;Portsmouth;
Preston North End;Preston;
Queens Park Rangers;QPR;
Sheffield United;Sheffield United;
Sheffield Wednesday;Sheffield Wednesday;
Southampton;Southampton;
Stoke City;Stoke City;
Sunderland;Sunderland;
Swansea City;Swansea;
Tottenham Hotspur;Tottenham;spurs
Bolton Wanderers;Bolton;
Cardiff City;Cardiff City;~cardiff
Charlton Athletic;Charlton;
Lincoln City;Lincoln City;~lincoln
Watford;Watford;
West Bromwich Albion;West Brom;
West Ham United;West Ham;hammers
Wolverhampton Wanderers;Wolves;wolverhampton
Wrexham;Wrexham;`],
  spain: [['laliga', 'esp2'], `Alavés;Alavés;deportivo alaves
Athletic Club;Athletic Bilbao;athletic
Atlético Madrid;Atlético Madrid;atletico
Barcelona;Barcelona;barca,barça,fc barcelona
Celta Vigo;Celta Vigo;celta
Espanyol;Espanyol;
Getafe;Getafe;
Girona;Girona;
Mallorca;Mallorca;
Osasuna;Osasuna;
Rayo Vallecano;Rayo Vallecano;rayo
Real Betis;Real Betis;betis
Real Madrid;Real Madrid;madrid
Real Sociedad;Real Sociedad;
Sevilla;Sevilla;
Valencia;Valencia;
Villarreal;Villarreal;
Deportivo La Coruña;Deportivo La Coruña;deportivo
Elche;Elche;
Levante;Levante;
Málaga;Málaga;~malaga
Racing Santander;Racing Santander;
Albacete;Albacete;
Almería;Almería;
Burgos;Burgos;
CD Sabadell;Sabadell;
Castellón;Castellón;
Ceuta;Ceuta;
Cádiz;Cádiz;~cadiz
Córdoba;Córdoba;~cordoba
Eibar;Eibar;
Eldense;Eldense;
FC Andorra;FC Andorra;~andorra
Granada CF;Granada CF;~granada
UD Las Palmas;Las Palmas;~las palmas
Leganés;Leganés;
RC Celta Fortuna;Celta Fortuna;
Real Oviedo;Real Oviedo;~oviedo
Real Sociedad II;Real Sociedad B;
Real Valladolid;Real Valladolid;~valladolid
Sporting Gijón;Sporting Gijón;
Tenerife;Tenerife;`],
  germany: [['bundesliga'], `Bayer Leverkusen;Leverkusen;
Bayern Munich;Bayern Munich;bayern,fc bayern,bayern münchen
Borussia Dortmund;Dortmund;bvb
Borussia Mönchengladbach;Gladbach;monchengladbach
Eintracht Frankfurt;Frankfurt;
RB Leipzig;Leipzig;
SC Freiburg;Freiburg;
VfB Stuttgart;Stuttgart;
VfL Wolfsburg;Wolfsburg;
Werder Bremen;Bremen;
1. FC Union Berlin;Union Berlin;
FC Augsburg;FC Augsburg;~augsburg
FC Cologne;FC Köln;1 fc koln,~cologne
Hamburg SV;Hamburger SV;hsv,~hamburg
Mainz 05;Mainz 05;~mainz
SC Paderborn 07;Paderborn;
SV Elversberg;Elversberg;
Schalke 04;Schalke;
TSG Hoffenheim;Hoffenheim;`],
  italy: [['seriea'], `AC Milan;AC Milan;milan
AS Roma;Roma;
Atalanta;Atalanta;
Bologna;Bologna;
Fiorentina;Fiorentina;
Internazionale;Inter Milan;inter
Juventus;Juventus;juve
Lazio;Lazio;
Napoli;Napoli;
Cagliari Calcio;Cagliari;~cagliari
Como 1907;Como 1907;~como
Frosinone;Frosinone;
Genoa CFC;Genoa CFC;~genoa
US Lecce;Lecce;~lecce
AC Monza;AC Monza;~monza
Parma Calcio;Parma Calcio;~parma
Sassuolo;Sassuolo;
Torino;Torino;
Udinese;Udinese;
Venezia;Venezia;`],
  france: [['ligue1'], `Paris Saint-Germain;PSG;paris saint germain
Marseille;Marseille;olympique marseille
Lyon;Lyon;olympique lyonnais
Lille;Lille;
AS Monaco;Monaco;
AJ Auxerre;Auxerre;
Angers SCO;Angers SCO;~angers
Stade Brestois;Stade Brestois;~brest
Le Havre AC;Le Havre AC;~le havre
Le Mans FC;Le Mans FC;~le mans
RC Lens;RC Lens;~lens
FC Lorient;Lorient;
OGC Nice;OGC Nice;~nice
Paris FC;Paris FC;
Stade Rennais;Rennes;
RC Strasbourg;RC Strasbourg;~strasbourg
Toulouse FC;Toulouse FC;~toulouse
ESTAC Troyes;ESTAC Troyes;~troyes`],
  netherlands: [['eredivisie'], `Ajax Amsterdam;Ajax;
PSV Eindhoven;PSV;
Feyenoord Rotterdam;Feyenoord;
ADO Den Haag;ADO Den Haag;
AZ Alkmaar;AZ Alkmaar;
SBV Excelsior;SBV Excelsior;~excelsior
FC Groningen;FC Groningen;~groningen
FC Twente;Twente;
FC Utrecht;FC Utrecht;~utrecht
Fortuna Sittard;Fortuna Sittard;
Go Ahead Eagles;Go Ahead Eagles;
Heerenveen;Heerenveen;
NEC Nijmegen;NEC Nijmegen;
PEC Zwolle;PEC Zwolle;
SC Cambuur;Cambuur;
Sparta Rotterdam;Sparta Rotterdam;
Telstar 1963;Telstar 1963;~telstar
Willem II;Willem II;`],
  portugal: [['portugal'], `Benfica;Benfica;sl benfica
FC Porto;Porto;
Sporting CP;Sporting;sporting lisbon
Académico de Viseu;Académico de Viseu;
FC Alverca;Alverca;
Arouca;Arouca;
SC Braga;Braga;~braga
CD Nacional;Nacional da Madeira;~nacional,~c d nacional
Casa Pia;Casa Pia;
Estoril Praia;Estoril Praia;~estoril
Estrela da Amadora;Estrela da Amadora;~estrela
FC Famalicao;Famalicão;
Gil Vicente;Gil Vicente;
Maritimo;Marítimo;
Moreirense;Moreirense;
Rio Ave;Rio Ave;
CD Santa Clara;CD Santa Clara;~santa clara
Vitória de Guimaraes;Vitória Guimarães;`],
  scotland: [['scotland'], `Celtic;Celtic;glasgow celtic
Rangers;Rangers;glasgow rangers
Aberdeen FC;Aberdeen FC;~aberdeen
Dundee FC;Dundee FC;~dundee
Dundee United;Dundee United;
Falkirk;Falkirk;
Heart of Midlothian;Hearts;~hearts
Hibernian;Hibernian;hibs
Kilmarnock;Kilmarnock;
Motherwell;Motherwell;
St Johnstone;St Johnstone;
St Mirren;St Mirren;`],
};

// Colleges play men's and women's basketball, and most of them football: school ; name ; other names. A star: no top-level football.
const SCHOOLS = `Alabama;Crimson Tide;bama
Arizona;Wildcats;
Arizona State;Sun Devils;asu
Arkansas;Razorbacks;
Army;Black Knights;
Auburn;Tigers;
Baylor;Bears;
Boise State;Broncos;
Boston College;Eagles;
Butler*;Bulldogs;
BYU;Cougars;brigham young
California;Golden Bears;cal
Cincinnati;Bearcats;
Clemson;Tigers;
Colorado;Buffaloes;buffs
Colorado State;Rams;
Creighton*;Bluejays;
Davidson*;Wildcats;
Dayton*;Flyers;
DePaul*;Blue Demons;
Drake*;Bulldogs;
Duke;Blue Devils;
Florida;Gators;
Florida Atlantic;Owls;fau
Florida State;Seminoles;fsu,noles
Fresno State;Bulldogs;
Georgetown*;Hoyas;
Georgia;Bulldogs;
Georgia Tech;Yellow Jackets;
Gonzaga*;Bulldogs;zags
Harvard*;Crimson;
Houston;Cougars;
Illinois;Fighting Illini;illini
Indiana;Hoosiers;
Iowa;Hawkeyes;
Iowa State;Cyclones;
James Madison;Dukes;jmu
Kansas;Jayhawks;
Kansas State;Wildcats;k-state,k state
Kentucky;Wildcats;
Liberty;Flames;
Louisville;Cardinals;
LSU;Tigers;louisiana state
Marquette*;Golden Eagles;
Maryland;Terrapins;terps
Memphis;Tigers;
Miami;Hurricanes;miami florida
Michigan;Wolverines;
Michigan State;Spartans;
Minnesota;Golden Gophers;gophers
Mississippi State;Bulldogs;
Missouri;Tigers;mizzou
Navy;Midshipmen;
NC State;Wolfpack;north carolina state
Nebraska;Cornhuskers;huskers
New Mexico;Lobos;
North Carolina;Tar Heels;unc
Northwestern;Wildcats;
Notre Dame;Fighting Irish;the irish
Ohio State;Buckeyes;
Oklahoma;Sooners;
Oklahoma State;Cowboys;
Ole Miss;Rebels;mississippi
Oregon;Ducks;
Oregon State;Beavers;
Penn State;Nittany Lions;
Pittsburgh;Panthers;pitt
Princeton*;Tigers;
Providence*;Friars;
Purdue;Boilermakers;
Rutgers;Scarlet Knights;
Saint Louis*;Billikens;
Saint Mary's*;Gaels;st mary's
San Diego State;Aztecs;sdsu
Seton Hall*;Pirates;
SMU;Mustangs;southern methodist
South Carolina;Gamecocks;
St. John's*;Red Storm;saint john's,st john's
Stanford;Cardinal;
Syracuse;Orange;
TCU;Horned Frogs;
Temple;Owls;
Tennessee;Volunteers;vols
Texas;Longhorns;
Texas A&M;Aggies;texas a and m
Texas Tech;Red Raiders;
Tulane;Green Wave;
UAB;Blazers;
UCF;Knights;central florida
UCLA;Bruins;
UConn;Huskies;connecticut
UNLV;Rebels;
USC;Trojans;southern california
Utah;Utes;
Utah State;Aggies;
Vanderbilt;Commodores;vandy
VCU*;Rams;
Villanova*;Wildcats;nova
Virginia;Cavaliers;uva
Virginia Tech;Hokies;
Wake Forest;Demon Deacons;
Washington;Huskies;
Washington State;Cougars;
West Virginia;Mountaineers;wvu
Wichita State*;Shockers;
Wisconsin;Badgers;
Wyoming;Cowboys;
Xavier*;Musketeers;
Yale*;Bulldogs;`;

/** As names are compared: no accents, no "FC", no signs. */
const FLAT = /^[a-z\d]+(?: [a-z\d]+)*$/; // most of what is said is already
const flat = (s) => (typeof s === 'string' && FLAT.test(s) ? s : String(s ?? '').normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase().replace(/&/g, ' and ').replace(/[.’'‘]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim());
const club = (s) => flat(s).replace(/\b(?:fc|cf|sc|afc|ac|as|sl|cp)\b/g, ' ').replace(/\s+/g, ' ').trim() || flat(s);

/** Words that are a place or a nickname with other meanings: on their own they need more of a sentence around them. */
const teams = [], names = new Map();
const call = (name, team, weak = false) => {
  const key = flat(name);
  if (!key) return;
  const list = names.get(key) || names.set(key, []).get(key);
  if (!list.some((x) => x.team === team)) list.push({ team, weak });
};

const all = later(() => {
  for (const [league, lines] of Object.entries(TABLE)) for (const line of lines.split('\n')) {
    const [place, name, abbr, more = ''] = line.split(';');
    const team = { key: `${league}:${flat(name)}`, leagues: [league], sport: LEAGUES[league].sport, name: `the ${name}`, bare: name, full: `${place} ${name}`.trim(), place, abbr, plural: true };
    teams.push(team);
    for (const n of [name, team.full, ...more.split(',')]) call(n, team);
    if (/^(?:Los Angeles|LA)$/.test(place)) call('la', team, true), call('los angeles', team, true);
    if (place) call(place, team, true);
    if (place === 'New York') call('ny', team, true);
  }
  for (const [leagues, lines] of Object.values(CLUBS)) for (const line of lines.split('\n')) {
    const [full, name, more = ''] = line.split(';'), others = more.split(',');
    const bare = name.replace(/^the /, ''), towns = others.filter((n) => n.startsWith('~')).map((n) => n.slice(1)); // "~nice" is a town or a word before it is a club
    const team = { key: `${leagues[0]}:${flat(full)}`, leagues, sport: 'soccer', name, bare, full, place: '', abbr: '', plural: true, known: [full, bare, ...others, ...towns].map(club).filter(Boolean) };
    teams.push(team);
    for (const n of [full, bare, ...others]) if (!n.startsWith('~')) call(n, team);
    for (const n of towns) call(n, team, true);
    if (!towns.length) call(club(full), team, leagues[0] === 'mls'); // "Toronto" is a club here, and a city first of all
  }
  for (const line of SCHOOLS.split('\n')) {
    const [star, nick, more = ''] = line.split(';'), school = star.replace('*', '');
    const team = { key: `college:${flat(school)}`, leagues: star === school ? ['cfb', 'cbb', 'wcbb'] : ['cbb', 'wcbb'], sport: 'college', name: school, bare: school, full: `${school} ${nick}`, nick, place: school, abbr: '', plural: false, college: true };
    teams.push(team);
    for (const n of [team.full, nick, ...more.split(',')]) call(n, team);
    call(school, team, true);
  }
  return { teams, names };
});
for (const [league, l] of Object.entries(LEAGUES)) l.key = league;

const LONGEST = 4; // words in a name

/**
 * The teams that a name can stand for.
 * @returns [{ team, weak }]; weak: it is only the name of a town, which may be about anything
 */
function called(name) {
  const plain = flat(name), { names } = all();
  // "The Raptors' score", and the "Raptor's" that the transcript makes of it
  return names.get(plain) || names.get(flat(name.replace(/['’]s$/i, ''))) || names.get(flat(name.replace(/['’]s$/i, 's'))) || null;
}

/** Whether a team of the scoreboard, { displayName, name, location, abbreviation }, is this one. */
function same(team, theirs) {
  if (!theirs || typeof theirs !== 'object') return false;
  const full = flat(theirs.displayName), nick = flat(theirs.name), at = flat(theirs.location);
  if (team.college) return [flat(team.full), flat(team.bare)].includes(full) || (at === flat(team.bare) && (!nick || nick === flat(team.nick) || !team.nick));
  if (team.known) return [theirs.displayName, theirs.shortDisplayName, theirs.name, theirs.location].some((n) => n && team.known.includes(club(n)));
  return full === flat(team.full) || nick === flat(team.bare) || (!!full && full.endsWith(` ${flat(team.bare)}`));
}

module.exports = { LEAGUES, called, same, flat, LONGEST, get teams() { return all().teams; } };
