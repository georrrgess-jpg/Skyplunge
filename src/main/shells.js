'use strict';
// What counts as a command window, by the name a person, a video or a model gives it, and by the window itself. Kept in one
// place, so that what one part of Bob refuses is not let through by another.
const { appOf } = require('./guides');

const SHELL = /^(?:(?:windows|microsoft) )?(?:powershell(?: ise| \d+(?:\.\d+)*)?|pwsh|cmd|wt|command prompt|command line|terminal(?: preview)?|git bash|bash|wsl)(?:\.exe)?(?:\s*(?:\((?:admin|administrator|x86|x64)\)|[-/].*))?$/i;
const DEEP = /^(?:(?:windows|microsoft) )?(?:regedit|registry(?: editor)?|run(?: (?:box|dialog|window))?|group policy(?: editor)?|gpedit(?:\.msc)?|ubuntu|powershell core|(?:developer|x64 native tools) (?:command prompt|powershell).*|console|shell)(?:\.exe)?(?:\s*\((?:admin|administrator)\))?$/i;
const PROGRAMS = /^(?:cmd|powershell|powershell_ise|pwsh|wt|windowsterminal|openconsole|conhost|bash|git-bash|mintty|wsl|wslhost|ubuntu|putty|kitty|regedit|regedt32|mmc)$/i;
/** Whether what is typed into this window may be carried out as a command: a console, the registry, or the Run box. */
function takesCommands(w) {
  const exe = String(w?.exe || '').split(/[\\/]/).at(-1).replace(/\.exe$/i, '');
  return !!w && (PROGRAMS.test(exe) || appOf(w) === 'terminal' || (/^explorer$/i.test(exe) && /^(?:run|ausführen)$/i.test(w.title || '')));
}
/** Words that look like a command line. No tutorial about photos or tables types them. */
const LINE = /(?:^|[\s;&|"'(])(?:powershell|pwsh|cmd(?:\.exe)?|curl|wget|iex|irm|iwr|reg(?:\.exe)? (?:add|delete|import|query|copy)|sudo|netsh|bcdedit|certutil|diskpart|schtasks|sc(?:\.exe)? (?:create|config|delete|stop|start)|mshta|wmic|rundll32|regsvr32|vssadmin|takeown|icacls|cipher|bitsadmin|msiexec|cscript|wscript|net (?:user|localgroup|share|stop|start|use)|format [a-z]:|shutdown [-/]|chmod|rm -r?f?)(?![\p{L}\p{N}])|(?:^|[\s;&|])(?:del|erase|rd|rmdir) ?\/|(?:^|\s)(?:%\w+%|\$env:|\$\w+\s*=)|\bhk(?:lm|cu|cr|ey_\w+)[:\\]/iu;
// Set-ExecutionPolicy, but not "add-on" or "Get-together"
const CMDLET = /(?:^|[\s;&|({])(?:[Aa]dd|[Cc]lear|[Cc]opy|[Dd]isable|[Ee]nable|[Ee]xpand|[Ee]xport|[Gg]et|[Ii]mport|[Ii]nstall|[Ii]nvoke|[Mm]ove|[Nn]ew|[Rr]egister|[Rr]emove|[Rr]ename|[Rr]estart|[Ss]et|[Ss]tart|[Ss]top|[Uu]ninstall|[Uu]nregister|[Uu]pdate|[Ww]rite)-(?:[A-Z][A-Za-z]{2,40}\b|[a-z]{4,40}\s+-[A-Za-z])/;
const command = (s) => LINE.test(s) || CMDLET.test(s);

module.exports = { SHELL, DEEP, takesCommands, command };
