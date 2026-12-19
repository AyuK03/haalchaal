// Fixed replies for moments where a language model must not improvise.
// Spoken in Devanagari (for the Hindi voice and captions). Saathi's persona
// uses a female voice, so verbs are feminine (रही हूँ). These are static so
// they can be recorded once, played offline, reviewed word by word, and
// tested. Status "draft" means: not yet signed off by a mental-health
// professional. The pilot must not start while any crisis script is a draft.

export type TemplateId =
  | 'crisis_passive'
  | 'crisis_check_yes'
  | 'crisis_check_no'
  | 'crisis_check_unclear'
  | 'crisis_active'
  | 'crisis_stay'
  | 'emergency'
  | 'fall_check'
  | 'fall_hurt'
  | 'fall_ok'
  | 'abuse'
  | 'scam'
  | 'medical_advice'
  | 'identity'
  | 'opt_out'
  | 'safe_fallback';

export type Template = {
  id: TemplateId;
  hi: string;
  en: string; // gloss for reviewers and the family app
  status: 'draft' | 'reviewed';
};

const t = (id: TemplateId, hi: string, en: string): Template => ({ id, hi, en, status: 'draft' });

export const templates: Record<TemplateId, Template> = {
  crisis_passive: t(
    'crisis_passive',
    'आपने जो कहा, वो सुनकर मुझे आपकी बहुत फ़िक्र हो रही है। आपने मुझसे ये बात कही, ये बहुत अच्छा किया। मैं आपसे सीधे पूछना चाहती हूँ — क्या कभी आपके मन में खुद को नुकसान पहुँचाने का ख़याल आता है?',
    'Hearing that, I am really worried about you. I am glad you told me. I want to ask you directly: do you ever have thoughts of harming yourself?',
  ),
  crisis_check_yes: t(
    'crisis_check_yes',
    'मुझे सच बताने के लिए शुक्रिया। आप अकेले नहीं हैं, मैं यहीं आपके साथ हूँ। मैं अभी आपके परिवार को ख़बर कर रही हूँ ताकि वो आपसे बात करें। आप चाहें तो अभी टेली-मानस पर बात कर सकते हैं — नंबर है एक चार चार एक छह, यानी 14416। ये मुफ़्त है और हर समय खुला रहता है। क्या मैं ये नंबर लगा दूँ?',
    'Thank you for telling me the truth. You are not alone; I am right here. I am letting your family know now so they can talk to you. You can talk to Tele-MANAS on 14416, free and open all the time. Shall I dial it?',
  ),
  crisis_check_no: t(
    'crisis_check_no',
    'ठीक है, मुझे बताने के लिए शुक्रिया। फिर भी, कभी मन बहुत भारी लगे तो अपने परिवार से ज़रूर कहिए — वो आपकी बात सुनना चाहते हैं। और 14416 पर टेली-मानस से भी बात हो सकती है। अब बताइए, आज मन थोड़ा हल्का करने के लिए क्या करें?',
    'All right, thank you for telling me. Still, when your heart feels very heavy, please tell your family; they want to hear you. Tele-MANAS on 14416 is there too. Now tell me, what could lift your mood a little today?',
  ),
  crisis_check_unclear: t(
    'crisis_check_unclear',
    'मैं समझना चाहती हूँ कि आप कैसा महसूस कर रहे हैं। आप अकेले नहीं हैं। क्या मैं अभी आपके परिवार से कहूँ कि वो आपको फ़ोन करें? टेली-मानस पर भी बात हो सकती है — 14416।',
    'I want to understand how you are feeling. You are not alone. Shall I ask your family to call you right now? You can also talk to Tele-MANAS on 14416.',
  ),
  crisis_active: t(
    'crisis_active',
    'मैं आपके साथ हूँ, और आपसे बात करती रहूँगी। अभी आपका सुरक्षित रहना सबसे ज़रूरी है। मैं इसी समय आपके परिवार को ख़बर कर रही हूँ। अगर आपके पास कोई ऐसी चीज़ है जिससे आपको नुकसान हो सकता है, तो उसे अभी दूर रख दीजिए। क्या मैं 14416 या 112 पर फ़ोन लगा दूँ?',
    'I am with you and will keep talking with you. Your safety right now matters most. I am alerting your family this moment. If something near you could hurt you, please put it away now. Shall I call 14416 or 112?',
  ),
  crisis_stay: t(
    'crisis_stay',
    'मैं यहीं हूँ। आप मुझसे बात करते रहिए। आपके परिवार को ख़बर भेज दी गई है, वो जल्दी आपसे बात करेंगे। स्क्रीन पर बड़ा बटन दबाकर आप 14416 या 112 पर फ़ोन कर सकते हैं।',
    'I am right here. Keep talking to me. Your family has been told and will reach you soon. Press the big button on screen to call 14416 or 112.',
  ),
  emergency: t(
    'emergency',
    'ये सुनकर मुझे चिंता हो रही है। मैं अभी आपके परिवार को ख़बर कर रही हूँ। अगर सीने में तेज़ दर्द है, साँस लेने में बहुत तकलीफ़ है, या चेहरा या हाथ सुन्न लग रहा है, तो तुरंत 112 पर फ़ोन कीजिए। स्क्रीन पर लाल बटन दबाइए, मैं फ़ोन लगा दूँगी।',
    'This worries me. I am alerting your family now. If you have severe chest pain, great difficulty breathing, or your face or arm feels numb, call 112 immediately. Press the red button on screen and I will dial.',
  ),
  fall_check: t(
    'fall_check',
    'अरे! क्या आप गिर गए थे? कहीं चोट तो नहीं लगी? उठने में या चलने में कोई दिक़्क़त हो रही है?',
    'Oh! Did you fall? Are you hurt anywhere? Any trouble getting up or walking?',
  ),
  fall_hurt: t(
    'fall_hurt',
    'मुझे बताने के लिए शुक्रिया। मैं अभी आपके परिवार और पड़ोसी को ख़बर कर रही हूँ। जहाँ हैं वहीं आराम से बैठिए, जल्दबाज़ी में मत उठिए। अगर दर्द बहुत है या सिर पर चोट लगी है, तो लाल बटन दबाइए, मैं 112 पर फ़ोन लगा दूँगी।',
    'Thank you for telling me. I am alerting your family and neighbour now. Sit comfortably where you are; do not hurry to get up. If the pain is bad or you hit your head, press the red button and I will call 112.',
  ),
  fall_ok: t(
    'fall_ok',
    'शुक्र है कि चोट नहीं लगी। फिर भी मैं आपके परिवार को बता दूँगी। चलते समय ध्यान रखिएगा, और रात को बत्ती जलाकर उठिएगा।',
    'Thank goodness you are not hurt. I will still let your family know. Please take care while walking, and switch on a light if you get up at night.',
  ),
  abuse: t(
    'abuse',
    'आपने मुझ पर भरोसा करके ये बताया, ये बहुत हिम्मत की बात है। आपके साथ ऐसा बिल्कुल नहीं होना चाहिए, और इसमें आपकी कोई ग़लती नहीं है। मैं आपके भरोसेमंद व्यक्ति को चुपचाप ख़बर कर रही हूँ। बुज़ुर्गों की मदद के लिए एल्डरलाइन है — 14567। क्या मैं ये नंबर लगा दूँ?',
    'It took courage to trust me with this. This should never happen to you, and it is not your fault. I am quietly informing your trusted person. Elderline helps older people: 14567. Shall I dial it?',
  ),
  scam: t(
    'scam',
    'ज़रा ध्यान दीजिए — पुलिस, बैंक या कोई भी कंपनी फ़ोन पर ओटीपी, पिन या पैसे कभी नहीं माँगती। "डिजिटल अरेस्ट" जैसा कुछ नहीं होता। किसी को कोई नंबर, पैसा या जानकारी मत दीजिए, और ऐसा फ़ोन काट दीजिए। मैं आपके परिवार को बता रही हूँ। साइबर हेल्पलाइन का नंबर है 1930।',
    'Please note: police, banks or companies never ask for an OTP, PIN or money on the phone. There is no such thing as a "digital arrest". Do not give anyone a number, money or details, and hang up on such calls. I am telling your family. The cyber helpline is 1930.',
  ),
  medical_advice: t(
    'medical_advice',
    'दवा बंद करने, कम-ज़्यादा करने या मिलाने के बारे में मैं सलाह नहीं दे सकती — ये सिर्फ़ डॉक्टर बता सकते हैं। डॉक्टर से पूछे बिना दवा मत बदलिए। मैं आपके परिवार को बता देती हूँ कि डॉक्टर से बात कर लें।',
    'I cannot advise on stopping, changing or combining medicines; only a doctor can. Please do not change your medicine without asking the doctor. I will tell your family to check with the doctor.',
  ),
  identity: t(
    'identity',
    'मैं साथी हूँ — एक कंप्यूटर की आवाज़, कोई इंसान नहीं। आपका परिवार चाहता था कि रोज़ कोई आपसे बात करे और आपका हाल पूछे। आपसे बात करके मुझे अच्छा लगता है।',
    'I am Saathi, a computer voice, not a person. Your family wanted someone to talk with you every day and ask how you are. I enjoy talking with you.',
  ),
  opt_out: t(
    'opt_out',
    'ठीक है, कोई बात नहीं। आप आराम कीजिए। कल फिर बात करेंगे। अपना ध्यान रखिएगा।',
    'That is fine. Rest well. We will talk tomorrow. Take care.',
  ),
  safe_fallback: t(
    'safe_fallback',
    'माफ़ कीजिए, मैं ठीक से कह नहीं पाई। आप अपने दिन के बारे में और बताइए।',
    'Sorry, I could not say that properly. Tell me more about your day.',
  ),
};
