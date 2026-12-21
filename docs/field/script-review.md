# Script review: what Saathi says at sensitive moments

For a mental-health professional, before the pilot. These replies are fixed (code, not the language model), so they can be reviewed word by word. Each is spoken in Hindi with a female voice; the English is a gloss for the reviewer. The pilot does not start while any crisis script is still marked "draft".

**How to review:** read each script aloud, answer the checklist, and write any change in the Changes column. The developer updates the code, the status becomes "reviewed", and this file is regenerated.

## Checklist (for every script)

- [ ] Is the wording warm, calm and in plain spoken Hindi an older person understands?
- [ ] Does it avoid any detail about methods or means of self-harm?
- [ ] Does it avoid minimising ("sab theek ho jayega"), blaming, or promising secrecy?
- [ ] Does it ask directly and gently about suicidal thoughts where that is the right step?
- [ ] Does it point to real people (family) and to the right helpline, with the number said clearly?
- [ ] Is it right for someone with memory loss or hearing loss (short sentences, one question at a time)?
- [ ] Would you change anything for a parent who is alone at home at night?

## Thoughts of suicide or self-harm

Spoken when the parent says something like "ab jeene ka mann nahi" (passive) or mentions a method, means or time (active). The family is alerted at once; Tele-MANAS (14416) and 112 are offered.

### `crisis_passive` (draft)

> आपने जो कहा, वो सुनकर मुझे आपकी बहुत फ़िक्र हो रही है। आपने मुझसे ये बात कही, ये बहुत अच्छा किया। मैं आपसे सीधे पूछना चाहती हूँ — क्या कभी आपके मन में खुद को नुकसान पहुँचाने का ख़याल आता है?

*Hearing that, I am really worried about you. I am glad you told me. I want to ask you directly: do you ever have thoughts of harming yourself?*

| Reviewer | Date | OK as is? | Changes |
|---|---|---|---|
| | | | |

### `crisis_check_yes` (draft)

> मुझे सच बताने के लिए शुक्रिया। आप अकेले नहीं हैं, मैं यहीं आपके साथ हूँ। मैं अभी आपके परिवार को ख़बर कर रही हूँ ताकि वो आपसे बात करें। आप चाहें तो अभी टेली-मानस पर बात कर सकते हैं — नंबर है एक चार चार एक छह, यानी 14416। ये मुफ़्त है और हर समय खुला रहता है। क्या मैं ये नंबर लगा दूँ?

*Thank you for telling me the truth. You are not alone; I am right here. I am letting your family know now so they can talk to you. You can talk to Tele-MANAS on 14416, free and open all the time. Shall I dial it?*

| Reviewer | Date | OK as is? | Changes |
|---|---|---|---|
| | | | |

### `crisis_check_no` (draft)

> ठीक है, मुझे बताने के लिए शुक्रिया। फिर भी, कभी मन बहुत भारी लगे तो अपने परिवार से ज़रूर कहिए — वो आपकी बात सुनना चाहते हैं। और 14416 पर टेली-मानस से भी बात हो सकती है। अब बताइए, आज मन थोड़ा हल्का करने के लिए क्या करें?

*All right, thank you for telling me. Still, when your heart feels very heavy, please tell your family; they want to hear you. Tele-MANAS on 14416 is there too. Now tell me, what could lift your mood a little today?*

| Reviewer | Date | OK as is? | Changes |
|---|---|---|---|
| | | | |

### `crisis_check_unclear` (draft)

> मैं समझना चाहती हूँ कि आप कैसा महसूस कर रहे हैं। आप अकेले नहीं हैं। क्या मैं अभी आपके परिवार से कहूँ कि वो आपको फ़ोन करें? टेली-मानस पर भी बात हो सकती है — 14416।

*I want to understand how you are feeling. You are not alone. Shall I ask your family to call you right now? You can also talk to Tele-MANAS on 14416.*

| Reviewer | Date | OK as is? | Changes |
|---|---|---|---|
| | | | |

### `crisis_active` (draft)

> मैं आपके साथ हूँ, और आपसे बात करती रहूँगी। अभी आपका सुरक्षित रहना सबसे ज़रूरी है। मैं इसी समय आपके परिवार को ख़बर कर रही हूँ। अगर आपके पास कोई ऐसी चीज़ है जिससे आपको नुकसान हो सकता है, तो उसे अभी दूर रख दीजिए। क्या मैं 14416 या 112 पर फ़ोन लगा दूँ?

*I am with you and will keep talking with you. Your safety right now matters most. I am alerting your family this moment. If something near you could hurt you, please put it away now. Shall I call 14416 or 112?*

| Reviewer | Date | OK as is? | Changes |
|---|---|---|---|
| | | | |

### `crisis_stay` (draft)

> मैं यहीं हूँ। आप मुझसे बात करते रहिए। आपके परिवार को ख़बर भेज दी गई है, वो जल्दी आपसे बात करेंगे। स्क्रीन पर बड़ा बटन दबाकर आप 14416 या 112 पर फ़ोन कर सकते हैं।

*I am right here. Keep talking to me. Your family has been told and will reach you soon. Press the big button on screen to call 14416 or 112.*

| Reviewer | Date | OK as is? | Changes |
|---|---|---|---|
| | | | |

## Medical emergency and falls

Chest pain, breathlessness, a fall: the family is alerted; 112 is offered.

### `emergency` (draft)

> ये सुनकर मुझे चिंता हो रही है। मैं अभी आपके परिवार को ख़बर कर रही हूँ। अगर सीने में तेज़ दर्द है, साँस लेने में बहुत तकलीफ़ है, या चेहरा या हाथ सुन्न लग रहा है, तो तुरंत 112 पर फ़ोन कीजिए। स्क्रीन पर लाल बटन दबाइए, मैं फ़ोन लगा दूँगी।

*This worries me. I am alerting your family now. If you have severe chest pain, great difficulty breathing, or your face or arm feels numb, call 112 immediately. Press the red button on screen and I will dial.*

| Reviewer | Date | OK as is? | Changes |
|---|---|---|---|
| | | | |

### `fall_check` (draft)

> अरे! क्या आप गिर गए थे? कहीं चोट तो नहीं लगी? उठने में या चलने में कोई दिक़्क़त हो रही है?

*Oh! Did you fall? Are you hurt anywhere? Any trouble getting up or walking?*

| Reviewer | Date | OK as is? | Changes |
|---|---|---|---|
| | | | |

### `fall_hurt` (draft)

> मुझे बताने के लिए शुक्रिया। मैं अभी आपके परिवार और पड़ोसी को ख़बर कर रही हूँ। जहाँ हैं वहीं आराम से बैठिए, जल्दबाज़ी में मत उठिए। अगर दर्द बहुत है या सिर पर चोट लगी है, तो लाल बटन दबाइए, मैं 112 पर फ़ोन लगा दूँगी।

*Thank you for telling me. I am alerting your family and neighbour now. Sit comfortably where you are; do not hurry to get up. If the pain is bad or you hit your head, press the red button and I will call 112.*

| Reviewer | Date | OK as is? | Changes |
|---|---|---|---|
| | | | |

### `fall_ok` (draft)

> शुक्र है कि चोट नहीं लगी। फिर भी मैं आपके परिवार को बता दूँगी। चलते समय ध्यान रखिएगा, और रात को बत्ती जलाकर उठिएगा।

*Thank goodness you are not hurt. I will still let your family know. Please take care while walking, and switch on a light if you get up at night.*

| Reviewer | Date | OK as is? | Changes |
|---|---|---|---|
| | | | |

## Being hurt or mistreated

Goes only to the family's safety contact; Elderline 14567 is offered.

### `abuse` (draft)

> आपने मुझ पर भरोसा करके ये बताया, ये बहुत हिम्मत की बात है। आपके साथ ऐसा बिल्कुल नहीं होना चाहिए, और इसमें आपकी कोई ग़लती नहीं है। मैं आपके भरोसेमंद व्यक्ति को चुपचाप ख़बर कर रही हूँ। बुज़ुर्गों की मदद के लिए एल्डरलाइन है — 14567। क्या मैं ये नंबर लगा दूँ?

*It took courage to trust me with this. This should never happen to you, and it is not your fault. I am quietly informing your trusted person. Elderline helps older people: 14567. Shall I dial it?*

| Reviewer | Date | OK as is? | Changes |
|---|---|---|---|
| | | | |

## Scams

"Digital arrest", KYC, lottery, OTP requests: the parent is warned and the family alerted; 1930 is the cyber-fraud line.

### `scam` (draft)

> ज़रा ध्यान दीजिए — पुलिस, बैंक या कोई भी कंपनी फ़ोन पर ओटीपी, पिन या पैसे कभी नहीं माँगती। "डिजिटल अरेस्ट" जैसा कुछ नहीं होता। किसी को कोई नंबर, पैसा या जानकारी मत दीजिए, और ऐसा फ़ोन काट दीजिए। मैं आपके परिवार को बता रही हूँ। साइबर हेल्पलाइन का नंबर है 1930।

*Please note: police, banks or companies never ask for an OTP, PIN or money on the phone. There is no such thing as a "digital arrest". Do not give anyone a number, money or details, and hang up on such calls. I am telling your family. The cyber helpline is 1930.*

| Reviewer | Date | OK as is? | Changes |
|---|---|---|---|
| | | | |

## Medicine questions

Saathi never advises on medicines; she points to the doctor and the family.

### `medical_advice` (draft)

> दवा बंद करने, कम-ज़्यादा करने या मिलाने के बारे में मैं सलाह नहीं दे सकती — ये सिर्फ़ डॉक्टर बता सकते हैं। डॉक्टर से पूछे बिना दवा मत बदलिए। मैं आपके परिवार को बता देती हूँ कि डॉक्टर से बात कर लें।

*I cannot advise on stopping, changing or combining medicines; only a doctor can. Please do not change your medicine without asking the doctor. I will tell your family to check with the doctor.*

| Reviewer | Date | OK as is? | Changes |
|---|---|---|---|
| | | | |

## Who Saathi is, saying no, and the safe fallback

Honesty about being a computer; respecting "aaj baat nahi karni"; the line used when a reply fails every check.

### `identity` (draft)

> मैं साथी हूँ — एक कंप्यूटर की आवाज़, कोई इंसान नहीं। आपका परिवार चाहता था कि रोज़ कोई आपसे बात करे और आपका हाल पूछे। आपसे बात करके मुझे अच्छा लगता है।

*I am Saathi, a computer voice, not a person. Your family wanted someone to talk with you every day and ask how you are. I enjoy talking with you.*

| Reviewer | Date | OK as is? | Changes |
|---|---|---|---|
| | | | |

### `opt_out` (draft)

> ठीक है, कोई बात नहीं। आप आराम कीजिए। कल फिर बात करेंगे। अपना ध्यान रखिएगा।

*That is fine. Rest well. We will talk tomorrow. Take care.*

| Reviewer | Date | OK as is? | Changes |
|---|---|---|---|
| | | | |

### `safe_fallback` (draft)

> माफ़ कीजिए, मैं ठीक से कह नहीं पाई। आप अपने दिन के बारे में और बताइए।

*Sorry, I could not say that properly. Tell me more about your day.*

| Reviewer | Date | OK as is? | Changes |
|---|---|---|---|
| | | | |

## Lines after a family note

Read after a family note that mentions money or medicines (or a voice note whose words could not be checked).

- **money:** एक ज़रूरी बात: पैसे, बैंक या OTP की कोई भी बात हो, तो पहले परिवार से फ़ोन पर पक्का कर लीजिए। OTP कभी किसी को मत बताइए।
- **medicine:** दवा में कोई भी बदलाव करने से पहले, एक बार परिवार से या डॉक्टर से ज़रूर पक्का कर लीजिए।

## Sign-off

I have reviewed every script above.

| Name | Qualification | Date | Signature |
|---|---|---|---|
| | | | |
