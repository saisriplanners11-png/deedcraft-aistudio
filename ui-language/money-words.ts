// Display-only equivalent of the existing English amount-in-words helper.
// Word downloads continue to use their existing language-specific renderers.
const small = ['సున్నా','ఒకటి','రెండు','మూడు','నాలుగు','ఐదు','ఆరు','ఏడు','ఎనిమిది','తొమ్మిది','పది','పదకొండు','పన్నెండు','పదమూడు','పద్నాలుగు','పదిహేను','పదహారు','పదిహేడు','పద్దెనిమిది','పంతొమ్మిది'];
const tens = ['','','ఇరవై','ముప్పై','నలభై','యాభై','అరవై','డెబ్బై','ఎనభై','తొంభై'];
function spell(value: number): string {
  if (value < 20) return small[value];
  if (value < 100) return tens[Math.floor(value / 10)] + (value % 10 ? ' ' + small[value % 10] : '');
  for (const [unit, singular, plural, joining] of [[10000000,'ఒక కోటి','కోట్లు','కోట్ల'],[100000,'ఒక లక్ష','లక్షలు','లక్షల'],[1000,'వెయ్యి','వేలు','వేల'],[100,'వంద','వందలు','వందల']] as const) {
    if (value < unit) continue;
    const count = Math.floor(value / unit), rest = value % unit;
    const head = count === 1 ? singular : spell(count) + ' ' + (rest ? joining : plural);
    return head + (rest ? ' ' + spell(rest) : '');
  }
  return '';
}
const english = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const englishTens = ['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
function read(text: string): number | null {
  let total = 0, group = 0;
  for (const word of text.toLowerCase().split(/[\s-]+/)) {
    if (word === 'and' || !word) continue;
    if (english.includes(word)) group += english.indexOf(word);
    else if (englishTens.includes(word)) group += englishTens.indexOf(word) * 10;
    else if (word === 'hundred') group *= 100;
    else if (['thousand','lakh','crore'].includes(word)) { total += group * ({thousand:1000,lakh:100000,crore:10000000}[word]); group = 0; }
    else return null;
  }
  return Number.isSafeInteger(total + group) ? total + group : null;
}
export function teluguMoneyWords(text: string): string | null {
  const match = text.match(/^([A-Za-z\s-]+) Rupees(?: and ([A-Za-z\s-]+) Paise)? Only$/i);
  if (!match) return null;
  const rupees = read(match[1]), paise = match[2] ? read(match[2]) : 0;
  return rupees === null || paise === null ? null : spell(rupees) + ' రూపాయలు' + (paise ? ' ' + spell(paise) + ' పైసలు' : '') + ' మాత్రమే';
}
