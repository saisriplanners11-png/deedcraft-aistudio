export const UPLOAD_LANGUAGE_INSTRUCTION = 'Read evidence in any language or script. Fill field values in English: prefer printed English spellings when available, faithfully transliterate names and places into Latin letters, and translate descriptive text. Use ASCII digits in ordinary fields. The exceptions are Survey Number (including subdivisions and surveys covered), Plot Number, and House/Door Number (including party addresses, landmarks and each houseNo in housePtinPairs). Copy those identifiers exactly as printed, including original script, digits, case, spacing and punctuation. For housePtinPairs this exception applies only to houseNo. Always keep the supporting quote in its original language. Leave unreadable or untranslatable facts blank.';

export function isVerbatimUploadIdentifier(field: string): boolean {
  return /(?:surveyNo(?:sCovered|s|Number)?|surveyNumber|plotNo|plotNumber|houseNo|houseNumber|doorNo|doorNumber|hNo)$/i.test(field);
}

// Allow Latin spelling (including diacritics) and ordinary punctuation,
// currency and unit symbols. A script check cannot determine semantic language.
export function isEnglishUploadValue(value: string): boolean {
  return [...value].every(character =>
    (!/\p{L}/u.test(character) || /\p{Script_Extensions=Latin}/u.test(character))
    && (!/\p{Nd}/u.test(character) || /[0-9]/.test(character)));
}
