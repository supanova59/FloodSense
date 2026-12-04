// Interface labels in English, Kannada and Hindi.
// Covers navigation, page titles, the data-mode switch, the prototype notice,
// preferences and the introduction. Detailed explanations stay in English.
// The Kannada and Hindi text has not yet been reviewed by native speakers.

export const LANGUAGES = [
  { code: "en", name: "English" },
  { code: "kn", name: "ಕನ್ನಡ" },
  { code: "hi", name: "हिन्दी" },
] as const;

export type Language = (typeof LANGUAGES)[number]["code"];
export const LANGUAGE_KEY = "floodsense-language";

export const isLanguage = (v: unknown): v is Language =>
  LANGUAGES.some((l) => l.code === v);

const en = {
  "nav.overview": "Overview",
  "nav.neighbourhood": "My neighbourhood",
  "nav.risk": "Risk explorer",
  "nav.routes": "Route intelligence",
  "nav.reports": "Community reports",
  "nav.operations": "City operations",
  "nav.about": "About this prototype",
  "nav.primary": "Primary navigation",
  "page.overview": "City overview",
  "shell.skip": "Skip to content",
  "shell.openMenu": "Open menu",
  "shell.closeMenu": "Close navigation",
  "shell.city": "Bengaluru, India",
  "mode.label": "Data shown",
  "mode.live": "Live",
  "mode.simulation": "Simulation",
  "mode.liveTitle": "Live observations",
  "mode.liveSub": "Provider rainfall and community reports · no active sensors",
  "mode.simSub": "What-if rainfall scenarios · no active sensors",
  "banner.text":
    "Prototype: scores, forecasts and dispatch are simulated. Not an emergency warning service.",
  "banner.dismiss": "Dismiss prototype notice",
  "prefs.appearance": "Appearance",
  "prefs.language": "Language",
  "theme.system": "System",
  "theme.light": "Light",
  "theme.dark": "Dark",
  "action.report": "Report a condition",
  "intro.kicker": "Welcome · step {n} of {total}",
  "intro.skip": "Skip",
  "intro.back": "Back",
  "intro.next": "Next",
  "intro.start": "Get started",
  "intro.1.title": "Live or Simulation",
  "intro.1.body":
    "Use the switch at the top. Live scores use current rainfall and approved community reports. Simulation lets you choose a rainfall scenario and look up to an hour ahead.",
  "intro.2.title": "Read the map",
  "intro.2.body":
    "Each circle is a sample location scored 0–100: green is low, amber is under watch, red with a ! is high. Select one to see why it scores that way. BBMP reference layers can be switched on from the map.",
  "intro.3.title": "Report what you see",
  "intro.3.body":
    "Use Report a condition to share water depth or a blocked drain. Reports are unverified and never go to emergency services. In an emergency, call 112.",
};

export type MessageKey = keyof typeof en;

const kn: Record<MessageKey, string> = {
  "nav.overview": "ಅವಲೋಕನ",
  "nav.neighbourhood": "ನನ್ನ ನೆರೆಹೊರೆ",
  "nav.risk": "ಅಪಾಯ ವಿಶ್ಲೇಷಣೆ",
  "nav.routes": "ಮಾರ್ಗ ಮಾಹಿತಿ",
  "nav.reports": "ಸಮುದಾಯ ವರದಿಗಳು",
  "nav.operations": "ನಗರ ಕಾರ್ಯಾಚರಣೆ",
  "nav.about": "ಈ ಮಾದರಿಯ ಬಗ್ಗೆ",
  "nav.primary": "ಮುಖ್ಯ ಸಂಚರಣೆ",
  "page.overview": "ನಗರದ ಅವಲೋಕನ",
  "shell.skip": "ವಿಷಯಕ್ಕೆ ಹೋಗಿ",
  "shell.openMenu": "ಮೆನು ತೆರೆಯಿರಿ",
  "shell.closeMenu": "ಮೆನು ಮುಚ್ಚಿರಿ",
  "shell.city": "ಬೆಂಗಳೂರು, ಭಾರತ",
  "mode.label": "ತೋರಿಸುವ ದತ್ತಾಂಶ",
  "mode.live": "ಲೈವ್",
  "mode.simulation": "ಸಿಮ್ಯುಲೇಶನ್",
  "mode.liveTitle": "ಲೈವ್ ವೀಕ್ಷಣೆಗಳು",
  "mode.liveSub": "ಮಳೆ ದತ್ತಾಂಶ ಮತ್ತು ಸಮುದಾಯ ವರದಿಗಳು · ಸಕ್ರಿಯ ಸಂವೇದಕಗಳಿಲ್ಲ",
  "mode.simSub": "ಕಾಲ್ಪನಿಕ ಮಳೆ ಸನ್ನಿವೇಶಗಳು · ಸಕ್ರಿಯ ಸಂವೇದಕಗಳಿಲ್ಲ",
  "banner.text":
    "ಮಾದರಿ: ಅಂಕಗಳು, ಮುನ್ಸೂಚನೆಗಳು ಮತ್ತು ತಂಡ ರವಾನೆ ಅನುಕರಿಸಲಾಗಿದೆ. ಇದು ತುರ್ತು ಎಚ್ಚರಿಕೆ ಸೇವೆಯಲ್ಲ.",
  "banner.dismiss": "ಮಾದರಿ ಸೂಚನೆಯನ್ನು ಮುಚ್ಚಿರಿ",
  "prefs.appearance": "ನೋಟ",
  "prefs.language": "ಭಾಷೆ",
  "theme.system": "ಸಿಸ್ಟಂ",
  "theme.light": "ಬೆಳಕು",
  "theme.dark": "ಕತ್ತಲೆ",
  "action.report": "ಪರಿಸ್ಥಿತಿ ವರದಿ ಮಾಡಿ",
  "intro.kicker": "ಸ್ವಾಗತ · ಹಂತ {n} / {total}",
  "intro.skip": "ಬಿಟ್ಟುಬಿಡಿ",
  "intro.back": "ಹಿಂದೆ",
  "intro.next": "ಮುಂದೆ",
  "intro.start": "ಪ್ರಾರಂಭಿಸಿ",
  "intro.1.title": "ಲೈವ್ ಅಥವಾ ಸಿಮ್ಯುಲೇಶನ್",
  "intro.1.body":
    "ಮೇಲಿನ ಸ್ವಿಚ್ ಬಳಸಿ. ಲೈವ್ ಅಂಕಗಳು ಪ್ರಸ್ತುತ ಮಳೆ ಮತ್ತು ಅನುಮೋದಿತ ಸಮುದಾಯ ವರದಿಗಳನ್ನು ಆಧರಿಸಿವೆ. ಸಿಮ್ಯುಲೇಶನ್‌ನಲ್ಲಿ ಮಳೆಯ ಸನ್ನಿವೇಶವನ್ನು ಆರಿಸಿ ಒಂದು ಗಂಟೆಯವರೆಗೆ ಮುಂದೆ ನೋಡಬಹುದು.",
  "intro.2.title": "ನಕ್ಷೆಯನ್ನು ಓದಿ",
  "intro.2.body":
    "ಪ್ರತಿ ವೃತ್ತವು 0–100 ಅಂಕ ಪಡೆದ ಒಂದು ಮಾದರಿ ಸ್ಥಳ: ಹಸಿರು ಕಡಿಮೆ, ಹಳದಿ ನಿಗಾದಲ್ಲಿದೆ, ! ಇರುವ ಕೆಂಪು ಹೆಚ್ಚು ಅಪಾಯ. ಅಂಕದ ಕಾರಣ ತಿಳಿಯಲು ಸ್ಥಳವನ್ನು ಆರಿಸಿ. BBMP ಉಲ್ಲೇಖ ಪದರಗಳನ್ನು ನಕ್ಷೆಯಿಂದ ಆನ್ ಮಾಡಬಹುದು.",
  "intro.3.title": "ನೀವು ಕಂಡದ್ದನ್ನು ವರದಿ ಮಾಡಿ",
  "intro.3.body":
    "ನೀರಿನ ಆಳ ಅಥವಾ ಕಟ್ಟಿಕೊಂಡ ಚರಂಡಿಯ ಬಗ್ಗೆ ತಿಳಿಸಲು 'ಪರಿಸ್ಥಿತಿ ವರದಿ ಮಾಡಿ' ಬಳಸಿ. ವರದಿಗಳು ಪರಿಶೀಲಿಸಲ್ಪಟ್ಟಿಲ್ಲ ಮತ್ತು ತುರ್ತು ಸೇವೆಗಳಿಗೆ ಹೋಗುವುದಿಲ್ಲ. ತುರ್ತು ಸಂದರ್ಭದಲ್ಲಿ 112 ಕ್ಕೆ ಕರೆ ಮಾಡಿ.",
};

const hi: Record<MessageKey, string> = {
  "nav.overview": "अवलोकन",
  "nav.neighbourhood": "मेरा पड़ोस",
  "nav.risk": "जोखिम विश्लेषण",
  "nav.routes": "मार्ग जानकारी",
  "nav.reports": "सामुदायिक रिपोर्ट",
  "nav.operations": "शहर संचालन",
  "nav.about": "इस प्रोटोटाइप के बारे में",
  "nav.primary": "मुख्य नेविगेशन",
  "page.overview": "शहर का अवलोकन",
  "shell.skip": "सामग्री पर जाएँ",
  "shell.openMenu": "मेनू खोलें",
  "shell.closeMenu": "मेनू बंद करें",
  "shell.city": "बेंगलुरु, भारत",
  "mode.label": "दिखाया गया डेटा",
  "mode.live": "लाइव",
  "mode.simulation": "सिमुलेशन",
  "mode.liveTitle": "लाइव अवलोकन",
  "mode.liveSub": "वर्षा डेटा और सामुदायिक रिपोर्ट · कोई सक्रिय सेंसर नहीं",
  "mode.simSub": "काल्पनिक वर्षा परिदृश्य · कोई सक्रिय सेंसर नहीं",
  "banner.text":
    "प्रोटोटाइप: स्कोर, पूर्वानुमान और टीम भेजना सिम्युलेटेड हैं। यह आपातकालीन चेतावनी सेवा नहीं है।",
  "banner.dismiss": "प्रोटोटाइप सूचना बंद करें",
  "prefs.appearance": "रूप",
  "prefs.language": "भाषा",
  "theme.system": "सिस्टम",
  "theme.light": "लाइट",
  "theme.dark": "डार्क",
  "action.report": "स्थिति की रिपोर्ट करें",
  "intro.kicker": "स्वागत · चरण {n} / {total}",
  "intro.skip": "छोड़ें",
  "intro.back": "पीछे",
  "intro.next": "आगे",
  "intro.start": "शुरू करें",
  "intro.1.title": "लाइव या सिमुलेशन",
  "intro.1.body":
    "ऊपर दिए स्विच का उपयोग करें। लाइव स्कोर मौजूदा वर्षा और स्वीकृत सामुदायिक रिपोर्टों पर आधारित हैं। सिमुलेशन में आप वर्षा का परिदृश्य चुनकर एक घंटे आगे तक देख सकते हैं।",
  "intro.2.title": "नक्शा पढ़ें",
  "intro.2.body":
    "हर गोला एक नमूना स्थान है जिसका स्कोर 0–100 है: हरा कम, पीला निगरानी में, और ! वाला लाल अधिक जोखिम दिखाता है। स्कोर का कारण देखने के लिए कोई स्थान चुनें। BBMP संदर्भ परतें नक्शे से चालू की जा सकती हैं।",
  "intro.3.title": "जो दिखे, उसकी रिपोर्ट करें",
  "intro.3.body":
    "पानी की गहराई या बंद नाली की जानकारी देने के लिए 'स्थिति की रिपोर्ट करें' का उपयोग करें। रिपोर्ट सत्यापित नहीं होतीं और आपातकालीन सेवाओं को नहीं भेजी जातीं। आपात स्थिति में 112 पर कॉल करें।",
};

export const MESSAGES: Record<Language, Record<MessageKey, string>> = {
  en,
  kn,
  hi,
};

/** Looks up a label and fills {placeholders}; falls back to English. */
export function translate(
  lang: Language,
  key: MessageKey,
  vars?: Record<string, string | number>,
) {
  const text = MESSAGES[lang]?.[key] || en[key];
  return vars
    ? text.replace(/\{(\w+)\}/g, (m, name) =>
        name in vars ? String(vars[name]) : m,
      )
    : text;
}
