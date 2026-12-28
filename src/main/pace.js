'use strict';
// Sense for how much a thing is worth. A step of one or two clicks must not take ten calls,
// a request of several parts must not lose one on the way, and nobody looks at the same page
// for ever. Here he notices it himself, without the model; what he notices goes along as a line.
const { reference } = require('./relative');

const SMALL = 2; // things done in a call that is hardly worth one
const SLOW = 3; // such calls in a row before he is told
const IDLE = 2; // calls in a row that only looked
const LONG = 7; // calls for one stage of the plan

const LOOKS = /^\s*(?:look|zoom|screen|move|list)\b/i; // waiting for something is no dawdling
const SAYS = /^\s*(?:say|plan|step|note|clear|bubble|circle|arrow|box)\b/i;
const WORTH = /^\s*(?:write|fill|paste|browse|aside|gather|watch|confirm|picture|draw|diagram|docs|read|mail|calendar|disk)\b/i;

class Pace {
  constructor() {
    this.begin();
  }

  begin() {
    Object.assign(this, { slow: 0, idle: 0, calls: 0, stage: 0, told: 0 });
  }

  /**
   * After each call.
   * @param lines what he wrote in it, acts how many things he did to the screen, stage the one he is on (0 without a plan)
   * @param trouble something went wrong, which has its own advice
   * @returns a line for him, or ''
   */
  after({ lines = [], acts = 0, stage = 0, trouble = false }) {
    if (stage !== this.stage) Object.assign(this, { stage, calls: 0 });
    this.calls++;
    const work = lines.filter((l) => l.trim() && !SAYS.test(l));
    const looked = !acts && work.length > 0 && work.every((l) => LOOKS.test(l));
    const small = acts > 0 && acts <= SMALL && !work.some((l) => WORTH.test(l));
    this.idle = looked ? this.idle + 1 : 0;
    this.slow = small ? this.slow + 1 : looked ? this.slow : 0;
    if (trouble) return '';
    if (this.idle >= IDLE) {
      this.idle = 0;
      return 'You have only looked, twice. You know enough: take the likeliest step now, and put what comes after it in the same call behind an `expect`.';
    }
    if (this.slow >= SLOW) {
      this.slow = 0;
      this.told++;
      return this.told === 1
        ? `The last ${SLOW} calls did a click or two each. This is a simple stretch: write all the rest of it in one call, with \`press\` by name and an \`expect\` between screens.`
        : 'Still a click or two per call. Is there a shorter way to the same result: a direct address, a shortcut, a command that needs no mouse? Take that, or write everything that is left in one call.';
    }
    if (stage && this.calls >= LONG) {
      this.calls = 0;
      return `Stage ${stage} has taken ${LONG} calls. If the result does not hang on it, take the simplest version that will do and go on with the next stage; if it does, change the route.`;
    }
    return '';
  }
}

const VERB = "(?:open|go|find|look|search|write|draft|make|create|send|e-?mail|text|message|reply|add|put|move|copy|paste|save|download|upload|delete|remove|rename|close|play|pause|set|start|stop|turn|check|compare|read|summari[sz]e|tell|show|book|order|buy|schedule|remind|print|share|export|convert|translate|calculate|work out|fill|sort|format|draw|take|get|pull|fetch|give|call|post|log|sign|install|update|change|switch|organi[sz]e|list|count|explain|clean|attach|highlight|bold|insert|build|plan|research|collect|enter|type|click|choose|pick|refresh|reload|rewrite|merge|fix|edit|tidy|combine|split|filter|archive|mark|run|insert|press|select|scroll|minimi[sz]e|maximi[sz]e|snap|bring)";
const JOINT = new RegExp(`(?:[.;!]\\s+|,\\s*|\\s+)(?:(?:and |but )?(?:(?:then|after that|afterwards|next|also|finally|lastly|once (?:that|you)(?:'s|'re| is| are) done)\\b[ ,]*)+(?:(?:please|also|i want you to|can you|could you) )*|(?:and|plus) (?:please |also )?(?=${VERB}\\b))|(?:[.;!,]\\s+)(?=(?:please )?${VERB}\\b)`, 'gi');

/** "Open the report, copy the totals and email them to Dana" in its parts, when there are at least three. */
function partsOf(text) {
  const plain = String(text || '').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
  if (plain.length > 1500 || /[“"«]/.test(plain)) return []; // what is in quotes is to be written, not done
  const parts = plain.split(JOINT).map((p) => (p || '').replace(/^[\s,.;]+|[\s,.;!]+$/g, '')).filter((p) => p.split(' ').length > 1 || new RegExp(`^${VERB}$`, 'i').test(p));
  const doing = parts.filter((p) => new RegExp(`\\b${VERB}\\b`, 'i').test(p));
  return doing.length >= 3 && doing.length === parts.length && parts.length <= 12 ? parts : [];
}

// --- "click Save" -----------------------------------------------------------------
const CLICK = /^(?:(?:please|now|just|bob|ok|okay|and|can you|could you|would you|go ahead and)[ ,]+)*(?:click|press|hit|tap|push)(?: on)? (.+?)(?: (?:please|for me|now))*$/i;
const THING = / (?:button|link|tab|menu|menu item|icon|option|entry)$/i;
// What has to be seen to be found, or is a key: that is for the model.
const OKAY = /^(?:o\.?k\.?|okay)$/i; // so many boxes have one, and it is called OK
const UNSURE = /^(?:it|that|this|them|these|those|here|there|one|play|pause|record|a|b|x|y|\w|f\d+)$|\b(?:it|that|this|here|there|one|my|your|first|second|third|last|next to|top|bottom|left|right|corner|middle|red|blue|green|yellow|orange|purple|pink|gr[ae]y|white|black|big|small|ctrl|control|alt|shift|windows|win|escape|esc|enter|return|space|spacebar|tab|delete|backspace|arrow|key|keys|times|twice|again|until|every|all|each|some|any|and|or|if|when|to|for|with|around|through|away)\b/i;

/** A direction can qualify a named control. Neither a position alone nor an instruction disguised as a label is a name. */
function localReference(said, ref) {
  if (said.length > 90 || /[^\p{L}\p{N} '"“”’-]/u.test(said) || /\b(?:then|unless|except|not|never|don'?t|but|before|after|instead|click|press|type|tap|push|hit)\b/i.test(said)) return false;
  const named = (s) => {
    const label = s.replace(THING, '').replace(/ (?:field|checkbox|switch|toggle|dropdown|slider)$/, '');
    return label && !UNSURE.test(label) && label.split(' ').length <= 4 &&
      !/^(?:button|link|tab|menu|menu item|icon|option|entry|field|check ?box|toggle|switch|dropdown|slider|item|thing|control|result|box|label|screen|window)$/.test(label);
  };
  return named(ref.what) && (!ref.where || named(ref.where));
}

/** "Click Save", "click File, then Save as": the names in their order, or [] when it takes eyes or thought. */
function clicksOf(text) {
  const plain = String(text || '').replace(/[‘’]/g, "'").trim().replace(/[.!\s]+$/, '');
  const parts = plain.split(/,? (?:and )?then |, (?:and )?(?=(?:click|press|hit|tap)\b)| and (?=(?:click|press|hit|tap)\b)/i);
  if (parts.length > 4) return [];
  const names = parts.map((p, i) => {
    const said = CLICK.exec(p)?.[1] ?? (i ? p : '');
    const ref = said.length <= 90 && reference(said);
    if (ref) return parts.length === 1 && localReference(said, ref) ? said : '';
    const name = said.replace(/^(?:the|on|on the) /i, '').replace(THING, '').replace(/^["“'](.+)["”']$/, '$1').trim();
    if (OKAY.test(name)) return 'OK';
    return name && !UNSURE.test(name) && name.length <= 40 && name.split(/\s+/).length <= 4 && !/[?|#:]/.test(name) ? name : '';
  });
  return names.every(Boolean) ? names : [];
}

module.exports = { Pace, partsOf, clicksOf };
