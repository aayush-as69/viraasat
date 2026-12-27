// The fictional sample family (copied from fixtures/cases/opening-case.json → sample_banks).
// Fictional banks only. Kept in sync by tests/unit/intake-review.test.js.
export const SAMPLE_TEXT = {
  en: "Dad had a savings account with Kaveri Bank and an FD with Neelgiri Bank. Mum is the nominee for Kaveri Bank. Not sure about the FD. One Saptarishi Bank account was joint with Mum. Also need to ask his office about PF.",
  hi: "पापा का कावेरी बैंक में सेविंग्स अकाउंट था और नीलगिरी बैंक में FD थी। कावेरी बैंक में मम्मी नॉमिनी हैं। FD का नहीं पता। एक सप्तऋषि बैंक अकाउंट मम्मी के साथ जॉइंट था। ऑफिस से PF का भी पूछना है।",
  "hi-Latn": "Papa ka Kaveri Bank mein savings account tha aur Neelgiri Bank mein FD thi. Kaveri Bank mein mummy nominee hain. FD ka nahi pata. Ek Saptarishi Bank account mummy ke saath joint tha. Office se PF ka bhi poochna hai.",
};

/** The sample description in the current language (Marathi pilot falls back to Hindi). */
export function sampleText(locale) {
  return SAMPLE_TEXT[locale] || (locale === 'mr' ? SAMPLE_TEXT.hi : SAMPLE_TEXT.en);
}
