import { norm, tokens } from './plan';

// The naming game ("जितने फल याद आएँ, बताइए"): naming many things of one kind is
// one of the earliest abilities to slip with memory loss, and fun to play. Code
// counts the different ones named, in Hindi, Hinglish or English; the count, kept
// over months, is a gentle trend for the family. Not a medical test.

export type Category = { id: 'fruits' | 'vegetables' | 'animals'; hi: string; en: string; items: string[][] };

// Each item: its spellings, first the Devanagari one. Multi-word names are matched as phrases.
export const CATEGORIES: Category[] = [
  {
    id: 'fruits',
    hi: 'फलों',
    en: 'fruits',
    items: [
      ['आम', 'aam', 'mango'], ['केला', 'kela', 'banana'], ['सेब', 'seb', 'apple'], ['संतरा', 'santra', 'santara', 'orange'],
      ['अंगूर', 'angoor', 'angur', 'grapes', 'grape'], ['पपीता', 'papita', 'papaya'], ['अमरूद', 'amrood', 'amrud', 'guava'],
      ['अनार', 'anar', 'pomegranate'], ['तरबूज़', 'tarbooz', 'tarbuj', 'tarbuz', 'watermelon'], ['खरबूज़ा', 'kharbooza', 'kharbuja', 'muskmelon', 'melon'],
      ['चीकू', 'chiku', 'cheeku', 'sapota'], ['नाशपाती', 'nashpati', 'pear'], ['अनानास', 'ananas', 'pineapple'], ['लीची', 'lichi', 'litchi', 'lychee'],
      ['जामुन', 'jamun'], ['नारियल', 'nariyal', 'coconut'], ['नींबू', 'nimbu', 'neembu', 'lemon'], ['मौसमी', 'mausami', 'mosambi', 'sweet lime'],
      ['आड़ू', 'aadu', 'adu', 'peach'], ['आलूबुखारा', 'aloo bukhara', 'alubukhara', 'plum'], ['बेर', 'ber'], ['सीताफल', 'sitaphal', 'shareefa', 'custard apple'],
      ['कटहल', 'kathal', 'jackfruit'], ['खजूर', 'khajoor', 'khajur', 'dates'], ['अंजीर', 'anjeer', 'anjir', 'fig'], ['शहतूत', 'shahtoot', 'mulberry'],
      ['किन्नू', 'kinnu'], ['कीवी', 'kiwi'], ['स्ट्रॉबेरी', 'strawberry'], ['चेरी', 'cherry'], ['आँवला', 'amla', 'aanwla', 'awla'],
    ],
  },
  {
    id: 'vegetables',
    hi: 'सब्ज़ियों',
    en: 'vegetables',
    items: [
      ['आलू', 'aloo', 'alu', 'potato'], ['प्याज़', 'pyaz', 'pyaaz', 'piyaz', 'onion'], ['टमाटर', 'tamatar', 'tomato'], ['फूलगोभी', 'phool gobhi', 'phoolgobhi', 'cauliflower'],
      ['पत्तागोभी', 'patta gobhi', 'bandh gobhi', 'cabbage'], ['भिंडी', 'bhindi', 'okra', 'ladyfinger'], ['बैंगन', 'baingan', 'bengan', 'brinjal'], ['गाजर', 'gajar', 'carrot'],
      ['मटर', 'matar', 'peas'], ['पालक', 'palak', 'spinach'], ['लौकी', 'lauki', 'ghiya', 'bottle gourd'], ['तोरी', 'tori', 'turai'], ['करेला', 'karela', 'bitter gourd'],
      ['कद्दू', 'kaddu', 'pumpkin'], ['शिमला मिर्च', 'shimla mirch', 'capsicum'], ['मूली', 'mooli', 'muli', 'radish'], ['शलगम', 'shalgam', 'turnip'],
      ['चुकंदर', 'chukandar', 'beetroot'], ['खीरा', 'kheera', 'khira', 'cucumber'], ['सेम', 'sem', 'beans'], ['अरबी', 'arbi'], ['मेथी', 'methi'],
      ['सरसों', 'sarson', 'saag'], ['हरी मिर्च', 'hari mirch', 'mirch', 'chilli'], ['अदरक', 'adrak', 'ginger'], ['लहसुन', 'lahsun', 'garlic'],
      ['धनिया', 'dhaniya', 'coriander'], ['शकरकंद', 'shakarkand', 'shakarkandi', 'sweet potato'], ['टिंडा', 'tinda'], ['परवल', 'parwal'], ['कच्चा केला', 'kachcha kela'],
      ['ग्वार', 'gawar', 'gwar'], ['सहजन', 'sahjan', 'drumstick'], ['मशरूम', 'mushroom'], ['ब्रोकली', 'broccoli'],
    ],
  },
  {
    id: 'animals',
    hi: 'जानवरों',
    en: 'animals',
    items: [
      ['गाय', 'gaay', 'gay', 'cow'], ['भैंस', 'bhains', 'bhens', 'buffalo'], ['कुत्ता', 'kutta', 'dog'], ['बिल्ली', 'billi', 'cat'], ['घोड़ा', 'ghoda', 'horse'],
      ['गधा', 'gadha', 'donkey'], ['बकरी', 'bakri', 'goat'], ['भेड़', 'bhed', 'sheep'], ['शेर', 'sher', 'lion'], ['बाघ', 'bagh', 'baagh', 'tiger'],
      ['हाथी', 'hathi', 'haathi', 'elephant'], ['बंदर', 'bandar', 'monkey'], ['हिरन', 'hiran', 'deer'], ['भालू', 'bhalu', 'bear'], ['ऊँट', 'oont', 'unt', 'camel'],
      ['लोमड़ी', 'lomdi', 'fox'], ['खरगोश', 'khargosh', 'rabbit'], ['चूहा', 'chuha', 'mouse', 'rat'], ['साँप', 'saanp', 'sanp', 'snake'], ['मोर', 'mor', 'peacock'],
      ['तोता', 'tota', 'parrot'], ['कौवा', 'kauwa', 'kauva', 'crow'], ['चिड़िया', 'chidiya', 'sparrow'], ['कबूतर', 'kabootar', 'kabutar', 'pigeon'],
      ['मुर्गी', 'murgi', 'murga', 'hen', 'chicken'], ['मछली', 'machhli', 'machli', 'fish'], ['मगरमच्छ', 'magarmachh', 'crocodile'], ['कछुआ', 'kachhua', 'kachua', 'tortoise', 'turtle'],
      ['ज़ेबरा', 'zebra'], ['जिराफ़', 'giraffe', 'jiraf'], ['बैल', 'bail', 'ox', 'bull'], ['सूअर', 'suar', 'sooar', 'pig'], ['गिलहरी', 'gilhari', 'squirrel'],
      ['भेड़िया', 'bhediya', 'wolf'], ['गैंडा', 'gainda', 'rhino'], ['चीता', 'cheetah', 'chita'], ['बत्तख', 'battakh', 'duck'], ['उल्लू', 'ullu', 'owl'],
    ],
  },
];

// After the stem, only vowel endings: "केले", "kele", "machhliyan" count; "shehar" is not "sher".
const ENDING = /^[aeiouyn\u0901\u0902\u093E-\u094C]{0,4}$/;

/** Plurals and endings count as the same thing. */
const sameWord = (t: string, v: string) =>
  t === v ||
  (v.length >= 3 && t.startsWith(v) && ENDING.test(t.slice(v.length))) || // gaayein
  (v.length >= 4 && t.startsWith(v.slice(0, -1)) && ENDING.test(t.slice(v.length - 1))); // kele

/** The items of `c` named in `text`, each once, by its Devanagari name. */
export function namedItems(text: string, c: Category): string[] {
  let rest = ` ${tokens(text).join(' ')} `;
  const found = new Set<string>();
  // Phrases first ("shimla mirch"), taken out so "mirch" is not counted again.
  for (const item of c.items) {
    for (const v of item.map(norm).filter((x) => x.includes(' '))) {
      if (rest.includes(` ${v} `)) {
        found.add(item[0]);
        rest = rest.split(` ${v} `).join(' ');
      }
    }
  }
  const words = rest.split(' ').filter(Boolean);
  for (const item of c.items) {
    const single = item.map(norm).filter((x) => !x.includes(' '));
    if (words.some((t) => single.some((v) => sameWord(t, v)))) found.add(item[0]);
  }
  return [...found];
}

export const namingIntro = (c: Category) => `चलिए, एक छोटा सा खेल खेलते हैं। जितने ${c.hi} के नाम याद आएँ, एक-एक करके बोलिए। जितने भी हों, बहुत हैं।`;
export const NAMING_MORE = 'बहुत बढ़िया! और कोई याद आ रहा है?';

/** A different kind each time, so the game stays fresh. */
export const categoryFor = (dayNumber: number) => CATEGORIES[Math.floor(dayNumber / 2) % CATEGORIES.length];
