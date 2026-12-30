'use strict';
// What Windows and Outlook call the time zones, and the names that the rest of the world uses (Unicode CLDR, windowsZones).
// Each stands here without its "Standard Time", which it carries in summer as well.
const NAMES = `
Dateline Etc/GMT+12|Aleutian America/Adak|Hawaiian Pacific/Honolulu|Marquesas Pacific/Marquesas|Alaskan America/Anchorage
Pacific America/Los_Angeles|Pacific Standard Time (Mexico) America/Tijuana|US Mountain America/Phoenix|Mountain America/Denver
Mountain Standard Time (Mexico) America/Mazatlan|Yukon America/Whitehorse|Central America America/Guatemala|Central America/Chicago
Central Standard Time (Mexico) America/Mexico_City|Easter Island Pacific/Easter|Canada Central America/Regina|SA Pacific America/Bogota
Eastern America/New_York|Eastern Standard Time (Mexico) America/Cancun|US Eastern America/Indianapolis|Haiti America/Port-au-Prince
Cuba America/Havana|Turks And Caicos America/Grand_Turk|Paraguay America/Asuncion|Atlantic America/Halifax|Venezuela America/Caracas
Central Brazilian America/Cuiaba|SA Western America/La_Paz|Pacific SA America/Santiago|Newfoundland America/St_Johns
Tocantins America/Araguaina|E. South America America/Sao_Paulo|SA Eastern America/Cayenne|Argentina America/Buenos_Aires
Greenland America/Godthab|Montevideo America/Montevideo|Magallanes America/Punta_Arenas|Saint Pierre America/Miquelon|Bahia America/Bahia
Mid-Atlantic Etc/GMT+2|Azores Atlantic/Azores|Cape Verde Atlantic/Cape_Verde|GMT Europe/London|Greenwich Atlantic/Reykjavik
Sao Tome Africa/Sao_Tome|Morocco Africa/Casablanca|W. Europe Europe/Berlin|Central Europe Europe/Budapest|Romance Europe/Paris
Central European Europe/Warsaw|W. Central Africa Africa/Lagos|Jordan Asia/Amman|GTB Europe/Bucharest|Middle East Asia/Beirut
Egypt Africa/Cairo|E. Europe Europe/Chisinau|Syria Asia/Damascus|West Bank Asia/Hebron|South Africa Africa/Johannesburg|FLE Europe/Kiev
Israel Asia/Jerusalem|South Sudan Africa/Juba|Kaliningrad Europe/Kaliningrad|Sudan Africa/Khartoum|Libya Africa/Tripoli
Namibia Africa/Windhoek|Arabic Asia/Baghdad|Turkey Europe/Istanbul|Arab Asia/Riyadh|Belarus Europe/Minsk|Russian Europe/Moscow
E. Africa Africa/Nairobi|Volgograd Europe/Volgograd|Iran Asia/Tehran|Arabian Asia/Dubai|Astrakhan Europe/Astrakhan|Azerbaijan Asia/Baku
Russia Time Zone 3 Europe/Samara|Mauritius Indian/Mauritius|Saratov Europe/Saratov|Georgian Asia/Tbilisi|Caucasus Asia/Yerevan
Afghanistan Asia/Kabul|West Asia Asia/Tashkent|Qyzylorda Asia/Qyzylorda|Ekaterinburg Asia/Yekaterinburg|Pakistan Asia/Karachi
India Asia/Kolkata|Sri Lanka Asia/Colombo|Nepal Asia/Katmandu|Central Asia Asia/Bishkek|Bangladesh Asia/Dhaka|Omsk Asia/Omsk
Myanmar Asia/Rangoon|SE Asia Asia/Bangkok|Altai Asia/Barnaul|W. Mongolia Asia/Hovd|North Asia Asia/Krasnoyarsk
N. Central Asia Asia/Novosibirsk|Tomsk Asia/Tomsk|China Asia/Shanghai|North Asia East Asia/Irkutsk|Singapore Asia/Singapore
W. Australia Australia/Perth|Taipei Asia/Taipei|Ulaanbaatar Asia/Ulaanbaatar|Aus Central W. Australia/Eucla|Transbaikal Asia/Chita
Tokyo Asia/Tokyo|North Korea Asia/Pyongyang|Korea Asia/Seoul|Yakutsk Asia/Yakutsk|Cen. Australia Australia/Adelaide
AUS Central Australia/Darwin|E. Australia Australia/Brisbane|AUS Eastern Australia/Sydney|West Pacific Pacific/Port_Moresby
Tasmania Australia/Hobart|Vladivostok Asia/Vladivostok|Lord Howe Australia/Lord_Howe|Bougainville Pacific/Bougainville
Russia Time Zone 10 Asia/Srednekolymsk|Magadan Asia/Magadan|Norfolk Pacific/Norfolk|Sakhalin Asia/Sakhalin
Central Pacific Pacific/Guadalcanal|Russia Time Zone 11 Asia/Kamchatka|New Zealand Pacific/Auckland|Fiji Pacific/Fiji
Kamchatka Asia/Kamchatka|Chatham Islands Pacific/Chatham|Tonga Pacific/Tongatapu|Samoa Pacific/Apia|Line Islands Pacific/Kiritimati`;

const key = (name) => String(name).toLowerCase().replace(/ (?:standard|daylight) time$/, '');
const ALL = new Map(NAMES.trim().split(/[|\n]/).map((s) => s.trim()).map((s) => [key(s.slice(0, s.lastIndexOf(' '))), s.slice(s.lastIndexOf(' ') + 1)]));

/** "W. Europe Standard Time" to "Europe/Berlin", "UTC-11" to "Etc/GMT+11", or '' */
function fromWindows(name) {
  const away = /^UTC([+-])(\d{2})$/i.exec(name); // the signs run the other way there
  return away ? `Etc/GMT${away[1] === '-' ? '+' : '-'}${Number(away[2])}` : ALL.get(key(name)) || '';
}

module.exports = { fromWindows, ALL };
