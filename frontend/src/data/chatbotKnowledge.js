import { PLASTIC_MARKET_RATES, QUALITY_MULTIPLIERS } from '../utils/localFallbackApi.js';

function formatRateLines(unitLabel) {
  return Object.entries(PLASTIC_MARKET_RATES)
    .map(([code, info]) => {
      const rate = Number(((info.min + info.max) / 2).toFixed(2));
      const numMatch = info.label.match(/\(#\d+\)/);
      const tag = numMatch ? ` ${numMatch[0]}` : '';
      return `• **${code}${tag}:** ${rate} ₹/${unitLabel}`;
    })
    .join('\n');
}

function pct(key) {
  return `${Math.round((QUALITY_MULTIPLIERS[key] || 0) * 100)}%`;
}

// Customized RETHINKR Prototype Knowledge Base (English, Telugu, Hindi)
// Uses weighted cross-lingual keyword matching so it answers accurately offline
// in whichever language the user chose (en, te, hi).

export const CHATBOT_UI = {
  en: {
    buttonLabel: 'Ask RETHINKR',
    headerTitle: 'RETHINKR Guide Assistant',
    headerSub: 'Explains every prototype feature • Instant answers',
    placeholder: 'Ask anything about RETHINKR...',
    send: 'Send',
    greeting:
      'Hi! I am the **RETHINKR Guide Assistant**. Ask me anything about this prototype — AI plastic scanning, indicative ₹/kg market rates, marketplace offers, QR Plastic Impact Passport, offline mode, languages, or Team TechZy!',
    quickQuestions: [
      'How does RETHINKR work?',
      'How is plastic price calculated?',
      'What is QR Impact Passport?',
      'How does offline mode work?',
      'Who built RETHINKR?',
    ],
    fallback:
      'I am trained specifically to explain the **RETHINKR prototype**. You can ask me about:\n• **How RETHINKR works** (8-step flow)\n• **AI Plastic Scanner** & photo compression\n• **Indicative market rates (₹/kg)** (PET, HDPE, PP, LDPE...)\n• **Marketplace & buyer offers**\n• **Collection, logistics & recycler confirmation**\n• **QR Plastic Impact Passport**\n• **Offline mode & Telugu/English/Hindi languages**\n• **Tech stack, story & Team TechZy**',
  },
  te: {
    buttonLabel: 'RETHINKR సహాయకుడు',
    headerTitle: 'RETHINKR గైడ్ అసిస్టెంట్',
    headerSub: 'ఈ ప్రోటోటైప్‌లోని ప్రతి ఫీచర్‌ను వివరిస్తుంది',
    placeholder: 'RETHINKR గురించి ఏదైనా అడగండి...',
    send: 'పంపండి',
    greeting:
      'నమస్కారం! నేను **RETHINKR గైడ్ అసిస్టెంట్**. ఈ ప్రోటోటైప్ గురించి మీకు ఏ సందేహమైనా అడగండి — AI ప్లాస్టిక్ స్కానర్, ₹/కిలో సూచిక మార్కెట్ ధరలు, మార్కెట్‌ప్లేస్ ఆఫర్లు, QR పాస్‌పోర్ట్, ఆఫ్‌లైన్ మోడ్ లేదా టీమ్ టెక్‌జీ!',
    quickQuestions: [
      'RETHINKR ఎలా పనిచేస్తుంది?',
      'ప్లాస్టిక్ ధర ఎలా లెక్కిస్తారు?',
      'QR ఇంపాక్ట్ పాస్‌పోర్ట్ అంటే ఏమిటి?',
      'ఆఫ్‌లైన్ మోడ్ ఎలా పనిచేస్తుంది?',
      'RETHINKR ఎవరు నిర్మించారు?',
    ],
    fallback:
      'నేను **RETHINKR ప్రోటోటైప్** గురించి వివరించడానికి రూపొందించబడ్డాను. మీరు వీటిని అడగవచ్చు:\n• **RETHINKR ఎలా పనిచేస్తుంది?** (8 దశలు)\n• **AI ప్లాస్టిక్ స్కానర్** & ఫోటో కంప్రెషన్\n• **సూచిక మార్కెట్ ధరలు (₹/కిలో)** (PET, HDPE, PP, LDPE...)\n• **మార్కెట్‌ప్లేస్ & కొనుగోలుదారు ఆఫర్లు**\n• **లాజిస్టిక్స్ & రీసైక్లర్ ధృవీకరణ**\n• **QR ప్లాస్టిక్ ఇంపాక్ట్ పాస్‌పోర్ట్**\n• **ఆఫ్‌లైన్ మోడ్ & భాషలు (తెలుగు/English/हिन्दी)**',
  },
  hi: {
    buttonLabel: 'RETHINKR सहायक',
    headerTitle: 'RETHINKR गाइड असिस्टेंट',
    headerSub: 'इस प्रोटोटाइप की हर सुविधा समझाता है',
    placeholder: 'RETHINKR के बारे में कुछ भी पूछें...',
    send: 'भेजें',
    greeting:
      'नमस्ते! मैं **RETHINKR गाइड असिस्टेंट** हूँ। इस प्रोटोटाइप से जुड़ा कोई भी सवाल पूछें — AI प्लास्टिक स्कैनर, संकेतिक ₹/किग्रा बाज़ार दरें, मार्केटप्लेस ऑफ़र, QR पासपोर्ट, ऑफ़लाइन मोड या टीम टेकज़ी!',
    quickQuestions: [
      'RETHINKR कैसे काम करता है?',
      'प्लास्टिक की कीमत कैसे तय होती है?',
      'QR इम्पैक्ट पासपोर्ट क्या है?',
      'ऑफ़लाइन मोड कैसे काम करता है?',
      'RETHINKR किसने बनाया है?',
    ],
    fallback:
      'मैं खास तौर पर **RETHINKR प्रोटोटाइप** समझाने के लिए बना हूँ। आप मुझसे पूछ सकते हैं:\n• **RETHINKR कैसे काम करता है?** (8 चरण)\n• **AI प्लास्टिक स्कैनर** और फ़ोटो संपीड़न\n• **संकेतिक बाज़ार दरें (₹/किग्रा)** (PET, HDPE, PP, LDPE...)\n• **मार्केटप्लेस और खरीदार ऑफ़र**\n• **लॉजिस्टिक्स और रीसाइक्लर पुष्टि**\n• **QR प्लास्टिक इम्पैक्ट पासपोर्ट**\n• **ऑफ़लाइन मोड और भाषाएँ (English/తెలుగు/हिन्दी)**',
  },
};

const TOPICS = [
  {
    id: 'greeting',
    weight: 1,
    keywords: ['hi', 'hello', 'hey', 'hii', 'namaste', 'namaskaram', 'good morning', 'good evening', 'హాయ్', 'నమస్కారం', 'హలో', 'नमस्ते', 'हेलो', 'हाय'],
    answers: {
      en: 'Hello! I can explain every part of the **RETHINKR prototype**. Try asking *"How is plastic price calculated?"*, *"What is QR Impact Passport?"*, or *"Who built RETHINKR?"*.',
      te: 'నమస్కారం! **RETHINKR ప్రోటోటైప్** గురించి ఏదైనా అడగండి. ఉదాహరణకు *"ప్లాస్టిక్ ధర ఎలా లెక్కిస్తారు?"* లేదా *"QR ఇంపాక్ట్ పాస్‌పోర్ట్ అంటే ఏమిటి?"* అని అడగవచ్చు.',
      hi: 'नमस्ते! **RETHINKR प्रोटोटाइप** के बारे में कुछ भी पूछें — जैसे *"प्लास्टिक की कीमत कैसे तय होती है?"* या *"QR इम्पैक्ट पासपोर्ट क्या है?"*।',
    },
  },
  {
    id: 'pricing',
    weight: 3,
    keywords: [
      'price', 'cost', 'rate', 'value', 'estimate', 'gram', 'grams', 'kg', 'kilogram', 'rupee', 'inr', 'money', 'earn', 'income', 'payout', 'per kg', '100g', 'how much',
      'ధర', 'రేటు', 'విలువ', 'కిలో', 'గ్రాము', 'గ్రాములు', 'ఆదాయం', 'డబ్బు', 'చెల్లింపు',
      'कीमत', 'दाम', 'दर', 'मूल्य', 'रुपये', 'किलो', 'ग्राम', 'कमाई', 'आय', 'भुगतान',
    ],
    answers: {
      en: `**Estimated Market Rate (₹/kg)**\nWhen you scan a photo or select a plastic type & condition, RETHINKR displays **only the indicative market rate per kilogram (₹/kg)**:\n${formatRateLines('kg')}\n\nCondition multipliers apply automatically: **Clean (${pct('Clean')})**, **Slightly Soiled (${pct('Slightly Soiled')})**, **Crushed / Mixed (${pct('Crushed / Mixed')})**, and **Heavily Contaminated (${pct('Heavily Contaminated')})**. Final payout is confirmed through buyer offers & recycler weighing.`,
      te: `**అంచనా మార్కెట్ రేటు (₹/కిలో)**\nమీరు ఫోటో స్కాన్ చేసినప్పుడు లేదా ప్లాస్టిక్ రకం & నాణ్యత ఎంచుకున్నప్పుడు, RETHINKR **కిలోగ్రాముకు సూచిక మార్కెట్ ధర (₹/కిలో)** మాత్రమే చూపిస్తుంది:\n${formatRateLines('kg')}\n\nనాణ్యత ఆధారంగా ధర మారుతుంది: **శుభ్రమైనది (${pct('Clean')})**, **కొద్దిగా మురికి (${pct('Slightly Soiled')})**, **నలిగిన/మిశ్రమం (${pct('Crushed / Mixed')})**, **ఎక్కువ కలుషితం (${pct('Heavily Contaminated')})**.`,
      hi: `**अनुमानित बाज़ार दर (₹/किग्रा)**\nफ़ोटो स्कैन करने या प्लास्टिक प्रकार और स्थिति चुनने पर RETHINKR केवल **प्रति किलोग्राम संकेतिक बाज़ार दर (₹/किग्रा)** दिखाता है:\n${formatRateLines('kg')}\n\nस्थिति गुणांक: **साफ़ (${pct('Clean')})**, **हल्का गंदा (${pct('Slightly Soiled')})**, **कुचला/मिश्रित (${pct('Crushed / Mixed')})**, **अत्यधिक दूषित (${pct('Heavily Contaminated')})**।`,
    },
  },
  {
    id: 'passport',
    weight: 3,
    keywords: [
      'qr', 'passport', 'track', 'trace', 'traceability', 'code', 'scan qr', 'batch', 'rtk', 'print', 'timeline',
      'పాస్‌పోర్ట్', 'ట్రాక్', 'క్యూఆర్', 'బ్యాచ్', 'కోడ్', 'ప్రింట్',
      'पासपोर्ट', 'ट्रैक', 'क्यूआर', 'बैच', 'कोड', 'प्रिंट', 'टाइमलाइन',
    ],
    answers: {
      en: '**QR-Based Plastic Impact Passport**\nEvery listed plastic batch receives a unique Batch ID (like **RTK-2026-1001**) and a **printable scannable QR code**.\n• Attach the QR label to the plastic sack.\n• Every stage — Listed, Offer Accepted, Collector Assigned, Picked Up, Delivered to Recycler, and **Recycled & Verified** — is recorded with timestamp, location, and actor.\n• Try opening **RTK-2026-1001** (verified) or **RTK-2026-1003** (in transit) from the **QR / Passport** page!',
      te: '**QR-ఆధారిత ప్లాస్టిక్ ఇంపాక్ట్ పాస్‌పోర్ట్**\nప్రతి ప్లాస్టిక్ బ్యాచ్‌కు ప్రత్యేక ID (**RTK-2026-1001** వంటిది) మరియు **ప్రింట్ చేయగల QR కోడ్** ఇస్తుంది.\n• సేకరణ నుండి రీసైక్లింగ్ వరకు ప్రతి దశ తేదీ, సమయం, స్థలం మరియు పేరుతో నమోదు అవుతుంది.\n• నమూనా కోసం **RTK-2026-1001** (ధృవీకరించబడింది) లేదా **RTK-2026-1003** (ప్రక్రియలో ఉంది) చూడండి!',
      hi: '**QR-आधारित प्लास्टिक इम्पैक्ट पासपोर्ट**\nहर प्लास्टिक बैच को एक यूनिक ID (**RTK-2026-1001** जैसा) और **प्रिंट करने योग्य QR कोड** मिलता है।\n• संग्रह से रीसाइक्लिंग तक का हर चरण समय, स्थान और व्यक्ति के नाम के साथ दर्ज होता है।\n• आप **RTK-2026-1001** (सत्यापित) या **RTK-2026-1003** (रास्ते में) देख सकते हैं!',
    },
  },
  {
    id: 'scanner',
    weight: 3,
    keywords: [
      'scan', 'scanner', 'ai', 'camera', 'photo', 'image', 'upload', 'identify', 'detect', 'gemini', 'pillow', 'canvas', 'compress',
      'స్కాన్', 'స్కానర్', 'ఫోటో', 'కెమెరా', 'గుర్తింపు', 'అప్‌లోడ్',
      'स्कैन', 'स्कैनर', 'फ़ोटो', 'फोटो', 'कैमरा', 'पहचान', 'अपलोड',
    ],
    answers: {
      en: '**AI Plastic Scanner**\n1. Upload or snap a photo on the **AI Scanner** page.\n2. Your browser **automatically compresses** large phone photos (saving up to ~90% data!).\n3. **Live Mode:** Uses Google Gemini Vision API when `GEMINI_API_KEY` is configured on the FastAPI backend.\n4. **Demo Mode:** Uses built-in canvas/Pillow image analysis + optional item hints so scanning works instantly without external keys.\n5. Always review and adjust the detected plastic type, condition, and weight (in kg or grams) before listing.',
      te: '**AI ప్లాస్టిక్ స్కానర్**\n1. **AI స్కానర్** పేజీలో ఫోటో తీసి లేదా అప్‌లోడ్ చేయండి.\n2. పెద్ద ఫోటోలను బ్రౌజర్ **ఆటోమేటిక్‌గా కంప్రెస్** చేసి డేటా ఆదా చేస్తుంది.\n3. కీ ఉంటే **Google Gemini Vision API** వాడుతుంది; లేకపోతే **బ్రౌజర్/Pillow విశ్లేషణ** ద్వారా డెమో మోడ్‌లో వెంటనే పనిచేస్తుంది.\n4. లిస్ట్ చేసే ముందు ప్లాస్టిక్ రకం, నాణ్యత మరియు బరువును సరిచూసి మార్చుకోవచ్చు.',
      hi: '**AI प्लास्टिक स्कैनर**\n1. **AI स्कैनर** पेज पर फ़ोटो लें या अपलोड करें।\n2. ब्राउज़र बड़ी फ़ोटो को **अपने आप छोटा (कंप्रेस)** करता है जिससे इंटरनेट डेटा बचता है।\n3. `GEMINI_API_KEY` सेट होने पर **Google Gemini Vision API** चलता है, वरना **डेमो मोड** में तुरंत स्थानीय विश्लेषण होता है।\n4. लिस्ट करने से पहले प्रकार, स्थिति और वज़न की पुष्टि कर लें।',
    },
  },
  {
    id: 'workflow',
    weight: 2,
    keywords: [
      'how does it work', 'how it works', 'workflow', 'steps', 'flow', 'what is rethinkr', 'about rethinkr', 'explain', 'overview', 'prototype', 'feature', 'features',
      'ఎలా పనిచేస్తుంది', 'దశలు', 'వివరించండి', 'ఏమిటి', 'ఫీచర్లు',
      'कैसे काम करता', 'चरण', 'समझाओ', 'क्या है', 'प्रोटोटाइप', 'सुविधाएँ', 'फीचर',
    ],
    answers: {
      en: '**RETHINKR** turns plastic waste into an identifiable, valuable, and reusable resource in **8 simple steps**:\n1. **Register / Login / Viewer** + choose language (English, Telugu, Hindi)\n2. **Scan Plastic** with compressed mobile photo upload\n3. **Estimated Market Rate** in ₹/kg based on detected plastic type & condition\n4. **Circular Recommendations** (recycling, reuse, upcycling)\n5. **List on Marketplace** & receive smart-matched buyer offers\n6. **Collection & Logistics** via registered collectors\n7. **QR Plastic Impact Passport** tracing every handoff\n8. **Verified Impact Dashboard** updated only after recycler confirmation!',
      te: '**RETHINKR** ప్లాస్టిక్ వ్యర్థాలను **8 సులభమైన దశల్లో** విలువైన వనరుగా మారుస్తుంది:\n1. లాగిన్ / సైన్ అప్ / వీక్షకుడు + భాష ఎంపిక\n2. AI స్కానర్‌లో ఫోటో అప్‌లోడ్\n3. ప్లాస్టిక్ రకం & నాణ్యత ఆధారంగా **₹/కిలో** సూచిక మార్కెట్ రేటు\n4. సర్క్యులర్ (రీసైక్లింగ్ / అప్‌సైక్లింగ్) సూచనలు\n5. మార్కెట్‌ప్లేస్‌లో లిస్ట్ చేసి ఆఫర్లు పొందడం\n6. సేకరణదారు పికప్ & డెలివరీ\n7. QR ప్లాస్టిక్ ఇంపాక్ట్ పాస్‌పోర్ట్ ట్రాకింగ్\n8. రీసైక్లర్ నిర్ధారణ తర్వాతే ఇంపాక్ట్ డ్యాష్‌బోర్డ్ అప్‌డేట్!',
      hi: '**RETHINKR** प्लास्टिक कचरे को **8 आसान चरणों** में उपयोगी संसाधन में बदलता है:\n1. लॉगिन / साइन अप / दर्शक + भाषा चुनें\n2. AI स्कैनर पर फ़ोटो अपलोड करें\n3. प्लास्टिक प्रकार व स्थिति के आधार पर **₹/किग्रा** संकेतिक दर\n4. सर्कुलर (रीसाइक्लिंग/अपसाइक्लिंग) सुझाव\n5. मार्केटप्लेस पर लिस्ट करके ऑफ़र पाएं\n6. संग्रहकर्ता पिकअप और डिलीवरी\n7. QR प्लास्टिक इम्पैक्ट पासपोर्ट ट्रैकिंग\n8. रीसाइक्लर पुष्टि के बाद ही इम्पैक्ट डैशबोर्ड अपडेट!',
    },
  },
  {
    id: 'marketplace',
    weight: 2,
    keywords: [
      'market', 'marketplace', 'buyer', 'offer', 'bid', 'sell', 'buy', 'match', 'matching', 'accept', 'recycler',
      'మార్కెట్', 'కొనుగోలుదారు', 'ఆఫర్', 'అమ్మడం', 'కొనడం', 'రీసైక్లర్',
      'मार्केटप्लेस', 'बाज़ार', 'खरीदार', 'ऑफ़र', 'बेचना', 'खरीदना', 'रीसाइक्लर',
    ],
    answers: {
      en: '**Smart Buyer Marketplace**\n• Filter batches by plastic resin (**PET, HDPE, PP, LDPE, PVC, PS, OTHER**), status, or village/ID search.\n• **Smart Buyer Matching** ranks recyclers and buyers based on accepted materials and role.\n• Buyers submit **₹/kg offers** with pickup preference (Collector Pickup, Buyer Pickup, or Seller Drop-off).\n• Sellers compare offers side-by-side and click **Accept** to move the batch into **Logistics**.',
      te: '**స్మార్ట్ కొనుగోలుదారు మార్కెట్‌ప్లేస్**\n• ప్లాస్టిక్ రకం, స్థితి లేదా గ్రామం పేరుతో బ్యాచ్‌లను ఫిల్టర్ చేయండి.\n• **స్మార్ట్ మ్యాచింగ్** ద్వారా సరైన రీసైక్లర్లు, కొనుగోలుదారులను చూపిస్తుంది.\n• కొనుగోలుదారులు **₹/కిలో ఆఫర్లు** పంపుతారు; విక్రేతలు ఉత్తమ ఆఫర్‌ను అంగీకరించి **లాజిస్టిక్స్** దశకు పంపవచ్చు.',
      hi: '**स्मार्ट खरीदार मार्केटप्लेस**\n• प्लास्टिक प्रकार, स्थिति या गाँव के नाम से बैच खोजें।\n• **स्मार्ट खरीदार मैचिंग** सही रीसाइक्लर और खरीदार सुझाती है।\n• खरीदार **₹/किग्रा ऑफ़र** भेजते हैं और विक्रेता सबसे अच्छा ऑफ़र स्वीकार करके बैच को **लॉजिस्टिक्स** में भेज सकते हैं।',
    },
  },
  {
    id: 'logistics',
    weight: 2,
    keywords: [
      'logistics', 'pickup', 'collect', 'collector', 'delivery', 'deliver', 'transport', 'van', 'assign',
      'లాజిస్టిక్స్', 'పికప్', 'సేకరణ', 'సేకరణదారు', 'డెలివరీ',
      'लॉजिस्टिक्स', 'पिकअप', 'संग्रह', 'संग्रहकर्ता', 'डिलीवरी',
    ],
    answers: {
      en: '**Smart Collection & Logistics**\nOnce an offer is accepted, the batch progresses through 5 tracked stages:\n`Offer Accepted → Collector Assigned → Picked Up → Delivered to Recycler → Recycled & Verified`\nEvery update appends an actor-stamped event directly to that batch’s **QR Plastic Impact Passport**.',
      te: '**స్మార్ట్ సేకరణ & లాజిస్టిక్స్**\nఆఫర్ అంగీకరించిన తర్వాత బ్యాచ్ 5 దశల ద్వారా ప్రయాణిస్తుంది:\n`ఆఫర్ అంగీకరించబడింది → సేకరణదారు కేటాయింపు → సేకరణ → రీసైక్లర్‌కు డెలివరీ → రీసైకిల్ ధృవీకరణ`\nప్రతి అప్‌డేట్ ఆ బ్యాచ్ **QR పాస్‌పోర్ట్** టైమ్‌లైన్‌లో నమోదు అవుతుంది.',
      hi: '**स्मार्ट संग्रह और लॉजिस्टिक्स**\nऑफ़र स्वीकार होते ही बैच 5 चरणों में ट्रैक होता है:\n`ऑफ़र स्वीकृत → संग्रहकर्ता नियुक्त → उठाया गया → रीसाइक्लर को डिलीवर → रीसाइकिल एवं सत्यापित`\nहर अपडेट सीधे **QR पासपोर्ट** टाइमलाइन में जुड़ता है।',
    },
  },
  {
    id: 'impact',
    weight: 2,
    keywords: [
      'impact', 'dashboard', 'verified', 'double', 'greenwash', 'co2', 'carbon', 'stats', 'metric', 'confirm', 'count',
      'ప్రభావం', 'డ్యాష్‌బోర్డ్', 'ధృవీకరణ', 'కార్బన్', 'నిర్ధారణ',
      'प्रभाव', 'डैशबोर्ड', 'सत्यापित', 'कार्बन', 'पुष्टि', 'आंकड़े',
    ],
    answers: {
      en: '**Impact Dashboard Integrity**\nRETHINKR enforces strict verification: **recycled kg, ₹ payouts, and CO₂ avoided update ONLY after a Recycler or Municipal Body marks a batch “Recycled & Verified”** (non-recyclers are blocked). Unconfirmed batches appear separately under **Active Pipeline**, preventing double-counting or greenwashing.',
      te: '**ఇంపాక్ట్ డ్యాష్‌బోర్డ్ ఖచ్చితత్వం**\n**రీసైక్లర్ లేదా పురపాలక సంస్థ “రీసైకిల్ చేసి ధృవీకరించబడింది” అని నిర్ధారించిన తర్వాతే** రీసైకిల్ కిలోలు, ₹ ఆదాయం మరియు CO₂ ఆదా లెక్కించబడతాయి. ధృవీకరణ కానివి విడిగా చూపబడతాయి.',
      hi: '**इम्पैक्ट डैशबोर्ड की विश्वसनीयता**\nकेवल **रीसाइक्लर या नगर निकाय द्वारा “रीसाइकिल एवं सत्यापित” पुष्टि होने के बाद ही** रीसाइकिल वज़न, ₹ आय और CO₂ बचत कुल आंकड़ों में जुड़ते हैं। बाकी बैच **प्रक्रिया में** अलग से दिखते हैं।',
    },
  },
  {
    id: 'offline',
    weight: 2,
    keywords: [
      'offline', 'internet', 'network', 'poor', 'rural', 'village', 'low bandwidth', 'sync', 'draft', 'pwa', 'data',
      'ఆఫ్‌లైన్', 'ఇంటర్నెట్', 'నెట్‌వర్క్', 'గ్రామం', 'సింక్', 'డ్రాఫ్ట్',
      'ऑफ़लाइन', 'इंटरनेट', 'नेटवर्क', 'गाँव', 'सिंक', 'ड्राफ़्ट',
    ],
    answers: {
      en: '**Built for Poor Internet Connectivity**\n1. **Auto Image Compression:** Shrinks phone photos right in the browser before upload.\n2. **Save Draft Offline:** Store listings locally without internet and sync later from the **Impact Dashboard**.\n3. **PWA Ready:** Includes a manifest and service worker shell for lightweight mobile use.\n4. **Note:** Live buyer offers, Gemini cloud AI, and real-time updates require internet.',
      te: '**తక్కువ ఇంటర్నెట్ ప్రాంతాల కోసం ప్రత్యేకంగా**\n1. అప్‌లోడ్ ముందు ఫోటోలను బ్రౌజర్‌లోనే కంప్రెస్ చేస్తుంది.\n2. **ఆఫ్‌లైన్ డ్రాఫ్ట్ సేవ్** చేసి ఇంటర్నెట్ వచ్చినప్పుడు **ఇంపాక్ట్ డ్యాష్‌బోర్డ్** నుండి సింక్ చేయవచ్చు.\n3. మొబైల్ కోసం **PWA మద్దతు** ఉంది.',
      hi: '**कम इंटरनेट वाले क्षेत्रों के लिए तैयार**\n1. अपलोड से पहले ब्राउज़र में फ़ोटो अपने आप कंप्रेस होती है।\n2. बिना इंटरनेट के **ऑफ़लाइन ड्राफ़्ट सहेजें** और बाद में **इम्पैक्ट डैशबोर्ड** से सिंक करें।\n3. मोबाइल के लिए हल्का **PWA सपोर्ट** शामिल है।',
    },
  },
  {
    id: 'circular',
    weight: 2,
    keywords: [
      'circular', 'reuse', 'upcycle', 'upcycling', 'recycle', 'product', 'recommendation', 'watsonx', 'ibm', 'eco brick',
      'సర్క్యులర్', 'పునర్వినియోగం', 'అప్‌సైకిల్', 'సూచనలు', 'ఉత్పత్తులు',
      'सर्कुलर', 'पुनः उपयोग', 'अपसाइक्लिंग', 'सुझाव', 'उत्पाद',
    ],
    answers: {
      en: '**Circular Product Recommendations**\nFor every scanned plastic type & condition, RETHINKR suggests practical **Recycling**, **Reuse**, and **Upcycling** pathways (e.g., rPET flakes, polyester fiber, HDPE agricultural pipes, eco-bricks, plastic-sand paver blocks). The backend is modular and **IBM watsonx.ai-ready** for generative recommendations.',
      te: '**సర్క్యులర్ ఉత్పత్తి సూచనలు**\nప్రతి ప్లాస్టిక్ రకానికి **రీసైక్లింగ్, పునర్వినియోగం మరియు అప్‌సైక్లింగ్** మార్గాలను సూచిస్తుంది (ఉదా: rPET ఫ్లేక్స్, పైపులు, ఎకో-బ్రిక్స్, పేవర్ బ్లాక్స్). **IBM watsonx.ai** అనుసంధానానికి సిద్ధంగా ఉంది.',
      hi: '**सर्कुलर उत्पाद सुझाव**\nहर प्लास्टिक प्रकार और स्थिति के लिए **रीसाइक्लिंग, पुनः उपयोग और अपसाइक्लिंग** विकल्प सुझाता है (जैसे rPET फ़्लेक्स, पाइप, इको-ब्रिक, पेवर ब्लॉक)। यह **IBM watsonx.ai** एकीकरण के लिए तैयार है।',
    },
  },
  {
    id: 'language',
    weight: 2,
    keywords: [
      'language', 'telugu', 'hindi', 'english', 'translate', 'switch language',
      'భాష', 'తెలుగు', 'హిందీ', 'ఇంగ్లీష్',
      'भाषा', 'तेलुगु', 'हिंदी', 'हिन्दी', 'अंग्रेज़ी',
    ],
    answers: {
      en: '**Multilingual Support (English • తెలుగు • हिन्दी)**\nRight after Log In, Sign Up, or Skip (Viewer), you choose your preferred language and the entire app updates to that language only. You can switch anytime using the **globe selector** (`EN / తె / हिं`) in the top navigation bar!',
      te: '**బహుభాషా మద్దతు (తెలుగు • English • हिन्दी)**\nలాగిన్, సైన్ అప్ లేదా వీక్షకుడు ఎంపిక తర్వాత మీరు ఇష్టపడే భాష ఎంచుకోవచ్చు. పై మెనులోని **గ్లోబ్ ఎంపిక (`EN / తె / हिं`)** ద్వారా ఎప్పుడైనా మార్చుకోవచ్చు!',
      hi: '**बहुभाषी समर्थन (हिन्दी • English • తెలుగు)**\nलॉगिन, साइन अप या दर्शक के रूप में प्रवेश करते ही आप अपनी पसंदीदा भाषा चुन सकते हैं। ऊपर के बार में **ग्लोब (`EN / తె / हिं`)** से कभी भी भाषा बदलें!',
    },
  },
  {
    id: 'team',
    weight: 3,
    keywords: [
      'team', 'techzy', 'who built', 'creator', 'author', 'founder', 'indu', 'saranya', 'mahalakshmi', 'tejeswari', 'pydah', 'college', 'innovision', 'story', 'inspiration', 'lake', 'ganga',
      'టీమ్', 'టెక్‌జీ', 'ఎవరు', 'ఇందు', 'పైడా', 'కథ', 'ఇన్నోవిజన్', 'గంగ',
      'टीम', 'टेकज़ी', 'किसने बनाया', 'इंदु', 'कॉलेज', 'कहानी', 'इनोविज़न', 'गंगा',
    ],
    answers: {
      en: '**About Team TechZy — Innovision AP 2026**\n• **Institution:** Pydah College of Engineering (B.Tech CSE AI & ML, 1st Year)\n• **Team Leader:** Indu Seetala Patneedi\n• **Members:** Saranya Gandu, Kudupudi Venkata Mahalakshmi, Kuppala Tejeswari\n• **Theme:** Smart Governance, Cities & Infrastructure (Waste Management & Recycling)\n• **Inspiration:** Indu’s personal experience seeing village farmland used as a dump yard and plastic polluting a local lake — aiming to protect water bodies like the sacred River Ganga and restore clean nature.',
      te: '**టీమ్ టెక్‌జీ — ఇన్నోవిజన్ AP 2026**\n• **కళాశాల:** పైడా కాలేజ్ ఆఫ్ ఇంజనీరింగ్ (B.Tech CSE AI & ML, ప్రథమ సంవత్సరం)\n• **టీమ్ లీడర్:** ఇందు సీతల పట్నీడి\n• **సభ్యులు:** శరణ్య గండు, కుడుపూడి వెంకట మహాలక్ష్మి, కుప్పాల తేజస్వరి\n• **స్ఫూర్తి:** గ్రామ పొలాల పక్కన ప్లాస్టిక్ పేరుకుపోవడం, చెరువులు మరియు గంగ వంటి నదులు కలుషితం కావడం చూసి ప్రకృతిని రక్షించేందుకు RETHINKR నిర్మించాము.',
      hi: '**टीम टेकज़ी — इनोविज़न AP 2026**\n• **संस्थान:** पायदा कॉलेज ऑफ़ इंजीनियरिंग (B.Tech CSE AI & ML, प्रथम वर्ष)\n• **टीम लीडर:** इंदु शीतला पटनीडी\n• **सदस्य:** सरण्या गांडू, कुडुपुडी वेंकट महालक्ष्मी, कुप्पला तेजस्विनी\n• **प्रेरणा:** गाँव के खेतों के पास कचरा डंप और झीलों व गंगा जैसी पवित्र नदियों में प्लास्टिक प्रदूषण देखकर यह समाधान बनाया गया।',
    },
  },
  {
    id: 'tech',
    weight: 2,
    keywords: [
      'tech', 'stack', 'architecture', 'backend', 'frontend', 'react', 'fastapi', 'python', 'supabase', 'database', 'netlify', 'render', 'bob',
      'టెక్నాలజీ', 'డేటాబేస్', 'బ్యాకెండ్', 'ఫ్రంటెండ్',
      'टेक', 'स्टैक', 'डेटाबेस', 'बैकएंड', 'फ्रंटएंड',
    ],
    answers: {
      en: '**RETHINKR Architecture & Tech Stack**\n• **Frontend:** React.js + Vite (responsive, PWA-ready, Netlify hosted)\n• **Backend:** Python FastAPI (Render deployment config ready)\n• **Database:** SQLite locally (with production **Supabase PostgreSQL** schema in `backend/supabase_schema.sql`)\n• **AI & QR:** Google Gemini API (+ local Pillow/canvas fallback), Python `qrcode` / browser `qrcode`, IBM watsonx.ai & IBM Bob planned integrations.',
      te: '**RETHINKR టెక్నాలజీ స్టాక్**\n• **ఫ్రంటెండ్:** React.js + Vite (మొబైల్ అనుకూలం, Netlify)\n• **బ్యాకెండ్:** Python FastAPI (Render)\n• **డేటాబేస్:** స్థానిక SQLite మరియు **Supabase PostgreSQL** స్కీమా సిద్ధం\n• **AI & QR:** Google Gemini API (+ ఆఫ్‌లైన్ డెమో), QR Code లైబ్రరీ, IBM watsonx.ai (ప్రణాళికలో).',
      hi: '**RETHINKR तकनीकी स्टैक**\n• **फ्रंटएंड:** React.js + Vite (मोबाइल-अनुकूल, Netlify)\n• **बैकएंड:** Python FastAPI (Render)\n• **डेटाबेस:** स्थानीय SQLite + **Supabase PostgreSQL** स्कीमा तैयार\n• **AI & QR:** Google Gemini API (+ डेमो विश्लेषण), QR कोड लाइब्रेरी, IBM watsonx.ai (योजना में)।',
    },
  },
  {
    id: 'roles',
    weight: 2,
    keywords: [
      'login', 'sign in', 'sign up', 'viewer', 'skip', 'role', 'roles', 'account', 'household', 'shg', 'shop', 'municipality',
      'లాగిన్', 'సైన్ అప్', 'వీక్షకుడు', 'పాత్ర', 'ఖాతా',
      'लॉगिन', 'साइन अप', 'दर्शक', 'भूमिका', 'खाता',
    ],
    answers: {
      en: '**Accounts, Roles & Viewer Access**\n• You can **Log In**, **Sign Up**, or click **Open as Viewer (Skip)** without entering email or phone.\n• RETHINKR supports **7 roles:** Household, Shop / Small Business, Self-Help Group (SHG), Waste Collector, Verified Recycler, Buyer / Entrepreneur, and Municipal Body.\n• Switch demo roles anytime from the top menu (or visit **Profile**) to test the entire seller-to-recycler flow!',
      te: '**ఖాతాలు, పాత్రలు & వీక్షకుడు ప్రవేశం**\n• మీరు **లాగిన్**, **సైన్ అప్**, లేదా ఇమెయిల్/ఫోన్ లేకుండానే **వీక్షకుడు** గా ప్రవేశించవచ్చు.\n• **7 పాత్రలు:** కుటుంబం, దుకాణం, SHG, సేకరణదారు, రీసైక్లర్, కొనుగోలుదారు, పురపాలక సంస్థ.',
      hi: '**खाते, भूमिकाएँ और दर्शक प्रवेश**\n• आप **लॉगिन**, **साइन अप**, या बिना ईमेल/फ़ोन के **दर्शक (Viewer)** के रूप में तुरंत प्रवेश कर सकते हैं।\n• **7 भूमिकाएँ:** परिवार, दुकान, SHG, संग्रहकर्ता, रीसाइक्लर, खरीदार, नगर निकाय।',
    },
  },
];

export function getChatbotReply(question, activeLang = 'en') {
  const lang = ['en', 'te', 'hi'].includes(activeLang) ? activeLang : 'en';
  const ui = CHATBOT_UI[lang];
  const raw = String(question || '').trim().toLowerCase();

  if (!raw) {
    return ui.greeting;
  }

  let bestTopic = null;
  let bestScore = 0;

  for (const topic of TOPICS) {
    let score = 0;
    for (const kw of topic.keywords) {
      const k = kw.toLowerCase();
      if (k.length <= 3) {
        // Short token word-boundary check (prevents matching "hi" inside "this")
        const re = new RegExp(`(^|[\\s,.!?()])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[\\s,.!?()])`, 'i');
        if (re.test(raw)) score += topic.weight;
      } else if (raw.includes(k)) {
        score += topic.weight + (k.length >= 8 ? 1 : 0);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestTopic = topic;
    }
  }

  if (bestTopic && bestScore > 0) {
    return bestTopic.answers[lang] || bestTopic.answers.en;
  }

  return ui.fallback;
}
