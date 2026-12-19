// Health vocabulary, grouped by condition. The profile compiler allows a group
// only when the family has entered that condition; the output guard blocks any
// term from a group that is not allowed. Romanised Hindi, Devanagari and English.

export const conditionIds = [
  'diabetes',
  'hypertension',
  'heart',
  'thyroid',
  'arthritis',
  'asthma_copd',
  'kidney',
  'memory',
  'parkinsons',
  'vision',
  'hearing',
  'depression',
] as const;

export type ConditionId = (typeof conditionIds)[number];

export const conditionLabels: Record<ConditionId, { en: string; hi: string }> = {
  diabetes: { en: 'Diabetes (sugar)', hi: 'शुगर / मधुमेह' },
  hypertension: { en: 'High blood pressure', hi: 'बीपी / ब्लड प्रेशर' },
  heart: { en: 'Heart condition', hi: 'दिल की बीमारी' },
  thyroid: { en: 'Thyroid', hi: 'थायरॉइड' },
  arthritis: { en: 'Joint pain / arthritis', hi: 'जोड़ों का दर्द / गठिया' },
  asthma_copd: { en: 'Asthma / COPD', hi: 'दमा / साँस की बीमारी' },
  kidney: { en: 'Kidney condition', hi: 'किडनी की बीमारी' },
  memory: { en: 'Memory problems', hi: 'याददाश्त की परेशानी' },
  parkinsons: { en: "Parkinson's", hi: 'पार्किंसन' },
  vision: { en: 'Weak eyesight', hi: 'कमज़ोर नज़र' },
  hearing: { en: 'Hard of hearing', hi: 'कम सुनाई देना' },
  depression: { en: 'Low mood / depression', hi: 'उदासी / डिप्रेशन' },
};

/** Terms that would only come up because of this condition. */
export const conditionTerms: Record<ConditionId, string[]> = {
  diabetes: ['diabetes', 'diabetic', 'sugar', 'shugar', 'insulin', 'glucose', 'metformin', 'hba1c', 'शुगर', 'मधुमेह', 'डायबिटीज़', 'डायबिटीज', 'इंसुलिन', 'ग्लूकोज़'],
  hypertension: ['blood pressure', 'bp', 'hypertension', 'amlodipine', 'telmisartan', 'बीपी', 'ब्लड प्रेशर', 'रक्तचाप'],
  heart: ['heart disease', 'cardiac', 'angina', 'dil ki bimari', 'aspirin', 'दिल की बीमारी', 'हृदय रोग'],
  thyroid: ['thyroid', 'thyroxine', 'थायरॉइड', 'थायराइड'],
  arthritis: ['arthritis', 'gathiya', 'ghutne', 'ghutna', 'jodon', 'गठिया', 'घुटने', 'घुटना', 'जोड़ों'],
  asthma_copd: ['asthma', 'copd', 'inhaler', 'dama', 'nebulizer', 'दमा', 'इनहेलर'],
  kidney: ['kidney', 'dialysis', 'creatinine', 'किडनी', 'डायलिसिस'],
  memory: ['dementia', 'alzheimer', 'yaaddasht', 'yaddasht', 'bhoolne ki bimari', 'डिमेंशिया', 'याददाश्त'],
  parkinsons: ['parkinson', 'पार्किंसन'],
  vision: ['cataract', 'motiyabind', 'glaucoma', 'मोतियाबिंद'],
  hearing: ['hearing aid', 'कान की मशीन'],
  depression: ['depression', 'antidepressant', 'डिप्रेशन'],
};

/** Generic medicine words: allowed only if the profile lists at least one medicine. */
export const medicineWords = ['dawai', 'dawa', 'davai', 'goli', 'tablet', 'medicine', 'capsule', 'दवा', 'दवाई', 'गोली', 'टैबलेट'];

/** Common medicine names Saathi must never suggest unless the family listed them. */
export const commonMedicineNames = [
  'paracetamol', 'crocin', 'dolo', 'combiflam', 'ibuprofen', 'disprin', 'painkiller', 'antibiotic',
  'sleeping pill', 'alprazolam', 'diazepam', 'cough syrup', 'antacid', 'digene', 'eno',
  'पैरासिटामोल', 'क्रोसिन', 'पेनकिलर', 'एंटीबायोटिक', 'नींद की गोली',
];
