/**
 * Khmer names for Cambodian public holidays. The holidays come from an outside calendar in English
 * (and the wording differs a little between years), so names are matched by keywords, in order.
 * A name that matches nothing is shown as it is.
 */
const KM: [RegExp, string][] = [
  [/khmer new year|choul chnam/, 'ពិធីបុណ្យចូលឆ្នាំថ្មីប្រពៃណីជាតិ'],
  [/new year/, 'ទិវាចូលឆ្នាំសកល'],
  [/genocide|victory/, 'ទិវាជ័យជម្នះលើរបបប្រល័យពូជសាសន៍'],
  [/women/, 'ទិវាអន្តរជាតិនារី'],
  [/labou?r/, 'ទិវាពលកម្មអន្តរជាតិ'],
  [/meak bochea/, 'ពិធីបុណ្យមាឃបូជា'],
  [/visak|vesak/, 'ពិធីបុណ្យវិសាខបូជា'],
  [/plou?gh/, 'ព្រះរាជពិធីច្រត់ព្រះនង្គ័ល'],
  [
    /queen mother/,
    'ព្រះរាជពិធីបុណ្យចម្រើនព្រះជន្ម សម្ដេចព្រះមហាក្សត្រី ព្រះវររាជមាតា'
  ],
  [/children/, 'ទិវាកុមារអន្តរជាតិ'],
  [
    /king father|late king|commemoration/,
    'ទិវាប្រារព្ធពិធីគោរពព្រះវិញ្ញាណក្ខន្ធ ព្រះបរមរតនកោដ្ឋ'
  ],
  [/coronation/, 'ព្រះរាជពិធីគ្រងព្រះបរមរាជសម្បត្តិ'],
  [
    /king.*birthday|birthday.*king/,
    'ព្រះរាជពិធីបុណ្យចម្រើនព្រះជន្ម ព្រះមហាក្សត្រ'
  ],
  [/constitution/, 'ទិវាប្រកាសរដ្ឋធម្មនុញ្ញ'],
  [/pchum ben/, 'ពិធីបុណ្យភ្ជុំបិណ្ឌ'],
  [/independence/, 'ពិធីបុណ្យឯករាជ្យជាតិ'],
  [/water festival|bon om touk/, 'ព្រះរាជពិធីបុណ្យអុំទូក'],
  [/human rights/, 'ទិវាសិទ្ធិមនុស្សអន្តរជាតិ'],
  [/peace/, 'ទិវាសន្តិភាពនៅកម្ពុជា']
];

/** The holiday's name in the given language: Khmer when known, otherwise the name as stored. */
export function holidayName(name: string, lang: string): string {
  if (lang !== 'km' || !name) return name;
  const n = name.toLowerCase();
  const hit = KM.find(([re]) => re.test(n));
  if (!hit) return name;
  // "Day 2" / "(observed)" and the like: keep a day number, drop the rest
  const day = /day\s*(\d)\b/.exec(n);
  return day ? `${hit[1]} (ថ្ងៃទី${day[1]})` : hit[1];
}
