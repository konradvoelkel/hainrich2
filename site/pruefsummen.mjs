/**
 * Jede Datei, die ausgeliefert wird, mit Prüfsumme. Modell und Tokenizer aus dem Messbericht (research/2026-11-04-browsermodell), die drei
 * kleinen seit dem 2026-11-28 vom Stand, der seit dem 04.11. ausgeliefert wird; vorher gingen sie ungeprüft durch. Seit die CI mit einem
 * Daten-Bündel baut (.github/ci-daten.json), prüft das auch dort, was ankam. Hier, damit tools/ci-buendel.mjs dieselbe Liste prüft, bevor
 * es packt.
 */
export const MODEL_SHA = {
  'config.json': '68f617ae7085c0ce1ec6da4957bd794c7e09b49fafee8650ff158dc14dc8bdc6',
  'tokenizer_config.json': 'b512dc0ba8b5f4a23f2a709edb112c8c2048b10bf91bf5118de3639156988067', // gitleaks:allow, eine Prüfsumme
  'special_tokens_map.json': 'd05497f1da52c5e09554c0cd874037a083e1dc1b9cfd48034d1c717f1afc07a7', // gitleaks:allow, eine Prüfsumme
  'onnx/model_quantized.onnx': 'f37dfa6645b390114197d006274c4f330a71b12c973f55194f64a301aaef20d4',
  'tokenizer.json': 'a7b955b5cb8d67f95542125b44e791248280deab367f8f4fa7da6eb4866a68f4', // gitleaks:allow, eine Prüfsumme
};
