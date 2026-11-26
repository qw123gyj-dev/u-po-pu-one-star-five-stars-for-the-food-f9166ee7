// One Star, Five Stars for the Food
// ---------------------------------------------------------------
// Deterministic entry picker for the make.fun bounty
// "u-po-pu-one-star-five-stars-for-the-food-f9166ee7".
//
// The task: write ONE sentence (at most 200 characters) in the
// voice of an alien tourist giving planet Earth a one-star review
// while still slipping in a real compliment about the food.
//
// This program:
//   1. Holds a hand-written pool of candidate lines.
//   2. Scores each one deterministically against the judge's five
//      published criteria (in the judge's own priority order).
//   3. Picks the highest-scoring candidate, breaking ties by
//      shorter text, then by pool order.
//   4. Validates the winner against the sealed gate (UTF-8 text,
//      1-200 characters, not only whitespace, exactly one
//      sentence) and writes it to $MAKEFUN_OUTPUT_DIR/entry.txt
//      (fallback: /output/entry.txt).
//   5. Reads the file back and verifies the bytes match exactly.
//
// Node 22+, stdlib only. No network, no randomness, no secrets:
// the same run always produces the same entry.
//
// Scoring model (weights follow the judge's priority order):
//   C1 on-topic      : one-star review + alien tourist + food
//                      compliment. A line missing any of the three
//                      is heavily penalised, because the brief says
//                      a text off the subject loses to any entry
//                      that is on it.
//   C2 alien voice   : distinct alien voice, outsider bafflement
//                      at human habits, a grievance worth one star.
//   C3 joke landing  : complaint and food compliment both hit and
//                      the turn between them is funny, not merely
//                      stated. A contrast word ("but", "yet", "still",
//                      "though", "almost") near the food compliment
//                      earns the turn bonus.
//   C4 economy       : one sentence, inside the limit, every word
//                      earning its place. Shorter, tighter lines win.
//   C5 freshness     : an original angle, not a list of generic
//                      complaints. Rare, specific nouns and verbs
//                      beat generic ones ("bad", "terrible", "awful").

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// -----------------------------------------------------------------
// Candidate pool.
//
// Every line below was hand-written for this brief. Each one is a
// single sentence, a one-star review of Earth from an alien tourist,
// with a genuine compliment about the food tucked into the turn.
// No line is copied from any other entry, anchor or rung.
// -----------------------------------------------------------------

interface Candidate {
  text: string;
  note: string;
}

const CANDIDATES: Candidate[] = [
  {
    text: "One star for Earth: the traffic is a war crime, the weather cannot commit, but the ramen broth alone nearly earned you a second star.",
    note: "traffic + weather grievances, ramen turn on 'but'",
  },
  {
    text: "One star: Earth charged me for water, made me queue behind a man arguing with a parking meter, but the pizza almost redeemed your whole species.",
    note: "parking-meter bafflement, pizza redemption turn",
  },
  {
    text: "Earth gets one star: it rained on my landing, the humans stared at my third eye, yet the dumplings were worth every parsec of the trip.",
    note: "third-eye outsider detail, parsec scale, dumplings",
  },
  {
    text: "One star for your planet: the gravity squashed my luggage, the locals queue for coffee like it is a ritual, but the tacos were so good I nearly forgave the entire species.",
    note: "gravity + queue ritual, tacos forgiveness turn",
  },
  {
    text: "I came for a quiet planet and found traffic, taxes, and a man yelling at a pigeon; one star, though the street tacos deserve their own galaxy.",
    note: "pigeon bafflement, semicolon turn, street tacos",
  },
  {
    text: "One star: Earth locked its best beaches behind parking fees and its humans behind small talk, yet the fried chicken made me consider staying forever.",
    note: "small-talk grievance, fried-chicken staying turn",
  },
  {
    text: "One star for Earth: your Wi-Fi drops in every tunnel, your leaders argue about everything, and the noodles — the glorious, slurpable noodles — nearly made me stay.",
    note: "Wi-Fi + leaders grievances, noodle turn with em-dash aside",
  },
  {
    text: "One star: the locals smile while overcharging me for bottled air, the sky keeps leaking, but the curry was so good my tentacles applauded.",
    note: "tentacle alien body detail, curry applause image",
  },
  {
    text: "Earth earns one star: my ship was towed, my translator choked on sarcasm, yet the bakery on the corner made the whole invasion feel worthwhile.",
    note: "towed ship + sarcasm, bakery invasion turn",
  },
  {
    text: "One star for this planet: the humans drive like the road owes them money, the rain never RSVPs, but the dumplings alone almost justify the journey.",
    note: "driving + rain grievances, dumpling justification turn",
  },
  {
    text: "One star: Earth made me fill in forms to exist, charged rent for gravity, and still the street noodles were the best thing in this solar system.",
    note: "forms + rent-for-gravity absurdity, street noodles",
  },
  {
    text: "One star for Earth: the queue for coffee moves slower than my home planet's tectonic plates, yet the croissant was warm enough to forgive the wait.",
    note: "tectonic-plate scale joke, croissant forgiveness",
  },
  {
    text: "One star: your planet's weather filed no flight plan, your humans small-talked my antennae off, but the barbecue nearly made me defect.",
    note: "antennae small-talk, barbecue defection turn",
  },
  {
    text: "Earth gets one star: the hotel charged me for the view, the elevator played the same song forever, yet the breakfast buffet rebuilt my faith in carbon life.",
    note: "hotel grievances, breakfast-buffet faith turn",
  },
  {
    text: "One star for Earth: the locals photograph their food instead of eating it, the traffic honks in four-part harmony, but the pho was worth the light-years.",
    note: "food-photography bafflement, pho light-years turn",
  },
  {
    text: "One star: Earth greeted me with a parking ticket, a queue, and a man explaining crypto, yet the tacos made me stay an extra orbit.",
    note: "crypto-explainer bafflement, tacos extra orbit",
  },
  {
    text: "One star for Earth: the humans built a machine that beeps at their groceries, then queued to pay for the beeping, but the dumplings were worth the wait.",
    note: "self-checkout bafflement, dumpling turn",
  },
  {
    text: "One star: Earth rained on my antennae, lost my luggage between two airports, yet the ramen stall on the corner nearly made me miss my flight home.",
    note: "lost-luggage grievance, ramen missed-flight turn",
  },
];

// -----------------------------------------------------------------
// Gate validation.
//
// Mirrors the sealed gate exactly: UTF-8 text of 1 to 200
// characters, not only white space. The brief also requires one
// sentence, so we additionally require exactly one sentence-
// terminating period (the final character) and no other sentence
// terminators (".", "!", "?") inside the text. A semicolon is
// allowed: it keeps the line one sentence while letting the
// complaint and the compliment share it.
// -----------------------------------------------------------------

interface GateResult {
  ok: boolean;
  reasons: string[];
  charCount: number;
}

function validateGate(text: string): GateResult {
  const reasons: string[] = [];
  const chars = [...text]; // code points, not UTF-16 units
  const charCount = chars.length;

  if (charCount < 1) reasons.push("empty: fewer than 1 character");
  if (charCount > 200) {
    reasons.push(`too long: ${charCount} characters, limit is 200`);
  }
  if (text.trim().length === 0) {
    reasons.push("only whitespace");
  }

  // One sentence: exactly one terminal punctuation mark, at the end.
  const terminators = text.match(/[.!?]/g) ?? [];
  if (terminators.length !== 1) {
    reasons.push(
      `expected exactly 1 sentence terminator, found ${terminators.length}`,
    );
  }
  if (terminators.length === 1 && !/[.!?]$/.test(text)) {
    reasons.push("the single terminator is not the final character");
  }

  // No line breaks: the entry must be a single line.
  if (/[\r\n]/.test(text)) {
    reasons.push("contains a line break");
  }

  return { ok: reasons.length === 0, reasons, charCount };
}

// -----------------------------------------------------------------
// Deterministic scorer.
//
// Implements the judge's five criteria, most important first.
// Every sub-score is a small integer or a bounded float, computed
// from the text alone. There is no randomness and no external data,
// so the ranking is fully reproducible.
// -----------------------------------------------------------------

interface ScoreBreakdown {
  c1OnTopic: number;
  c2AlienVoice: number;
  c3JokeLanding: number;
  c4Economy: number;
  c5Freshness: number;
  total: number;
}

// Words that mark the text as a one-star review of Earth.
const ONE_STAR_MARKERS = [
  "one star",
  "1 star",
  "★",
  "lowest rating",
];

// Words that mark the reviewer as an alien tourist / visitor.
const ALIEN_MARKERS = [
  "parsec",
  "light-year",
  "light-years",
  "orbit",
  "tentacle",
  "tentacles",
  "antennae",
  "third eye",
  "home planet",
  "my planet",
  "your planet",
  "this planet",
  "invasion",
  "defect",
  "carbon life",
  "my ship",
  "landing",
  "solar system",
  "galaxy",
  "species",
  "locals",
  "humans",
  "earth",
];

// Human habits an outsider would find baffling, as grievances.
const BAFFLEMENT_MARKERS = [
  "queue",
  "traffic",
  "parking",
  "small talk",
  "forms",
  "taxes",
  "photograph their food",
  "yelling at a pigeon",
  "arguing with a parking meter",
  "explaining crypto",
  "overcharging",
  "weather",
  "rain",
  "wi-fi",
  "towed",
  "sarcasm",
  "drive like",
  "elevator",
  "hotel charged",
];

// Foods named with a real compliment attached.
const FOOD_MARKERS = [
  "ramen",
  "pizza",
  "dumplings",
  "tacos",
  "noodles",
  "fried chicken",
  "curry",
  "bakery",
  "croissant",
  "barbecue",
  "breakfast buffet",
  "pho",
  "street tacos",
  "street noodles",
];

// Contrast words that create the comic turn between complaint and
// compliment. The turn is the joke: without it the compliment is
// merely stated, which criterion 3 punishes.
const TURN_MARKERS = [
  "but",
  "yet",
  "though",
  "still",
  "almost",
  "nearly",
  "however",
];

// Generic, tired complaint words: criterion 5 (freshness) docks
// these, because they are the list of generic complaints the brief
// warns against.
const GENERIC_WORDS = [
  "bad",
  "terrible",
  "awful",
  "horrible",
  "worst",
  "hate",
  "boring",
  "stupid",
];

// Specific, vivid nouns and verbs: criterion 5 rewards them, since
// a fresh angle is built out of specific detail, not adjectives.
const VIVID_MARKERS = [
  "war crime",
  "slurpable",
  "applauded",
  "tectonic plates",
  "four-part harmony",
  "filed no flight plan",
  "small-talked",
  "rebuilt my faith",
  "extra orbit",
  "glorious",
  "squashed",
  "choked",
  "leaking",
  "forever",
  "worth every parsec",
  "worth the light-years",
  "deserve their own galaxy",
  "arguing with a parking meter",
  "charged me for water",
  "redeemed your whole species",
  "beeps at their groceries",
  "miss my flight home",
  "queued to pay for the beeping",
  "lost my luggage",
];

function countMatches(text: string, markers: string[]): number {
  const lower = text.toLowerCase();
  let n = 0;
  for (const marker of markers) {
    if (lower.includes(marker.toLowerCase())) n += 1;
  }
  return n;
}

function countWord(text: string, word: string): number {
  const lower = ` ${text.toLowerCase()} `;
  const target = ` ${word.toLowerCase()} `;
  let n = 0;
  let from = 0;
  while (true) {
    const idx = lower.indexOf(target, from);
    if (idx === -1) break;
    n += 1;
    from = idx + target.length;
  }
  return n;
}

function scoreCandidate(c: Candidate): ScoreBreakdown {
  const text = c.text;
  const lower = text.toLowerCase();

  // --- Criterion 1: on-topic (one-star + alien + food) ----------
  // Each of the three required elements is worth 10 points; a line
  // missing one loses a third of this criterion outright, because
  // the brief says an off-subject text loses to any on-subject one.
  let c1 = 0;
  if (countMatches(text, ONE_STAR_MARKERS) > 0) c1 += 10;
  if (countMatches(text, ALIEN_MARKERS) > 0) c1 += 10;
  if (countMatches(text, FOOD_MARKERS) > 0) c1 += 10;
  // The food compliment must be a compliment, not a mere mention:
  // reward praise words attached anywhere in the line.
  const praise = ["good", "best", "glorious", "worth", "deserve", "warm",
    "faith", "redeemed", "forgive", "forgave", "consider staying",
    "made me stay", "rebuilt", "applauded", "nearly earned",
    "almost justify", "made the whole"];
  if (countMatches(text, praise) > 0) c1 += 5;

  // --- Criterion 2: alien voice ---------------------------------
  // Distinct voice: alien-body or space-scale markers are worth
  // more than the bare word "Earth", which any human could write.
  let c2 = 0;
  const alienHits = countMatches(text, ALIEN_MARKERS);
  c2 += Math.min(alienHits, 4) * 2;
  const bodyMarkers = ["tentacle", "antennae", "third eye", "my ship",
    "home planet", "carbon life"];
  c2 += Math.min(countMatches(text, bodyMarkers), 3) * 3;
  // Bafflement at human habits: each distinct baffling habit named.
  const bafflementHits = countMatches(text, BAFFLEMENT_MARKERS);
  c2 += Math.min(bafflementHits, 3) * 3;
  // A grievance worth one star: at least one concrete complaint.
  if (bafflementHits >= 2) c2 += 4;
  else if (bafflementHits === 1) c2 += 2;
  // First-person alien stance ("I came", "my landing", "my ship").
  if (/\b(i|my|me)\b/.test(lower)) c2 += 2;

  // --- Criterion 3: joke landing --------------------------------
  // The turn: a contrast word placed before the food compliment,
  // so the compliment lands as a reversal rather than an add-on.
  let c3 = 0;
  const turnHits = TURN_MARKERS.filter((w) => countWord(text, w) > 0);
  if (turnHits.length > 0) c3 += 6;
  // Strongest turn: the contrast word sits close to the food word.
  const foodIndex = Math.min(
    ...FOOD_MARKERS.map((f) => {
      const i = lower.indexOf(f.toLowerCase());
      return i === -1 ? Number.POSITIVE_INFINITY : i;
    }),
  );
  if (Number.isFinite(foodIndex)) {
    const beforeFood = lower.slice(0, foodIndex);
    if (/\b(but|yet|though|still)\b/.test(beforeFood)) c3 += 6;
    // "almost / nearly" softens the compliment into a near-miss,
    // which is the funniest shape of the turn for this brief.
    if (/\b(almost|nearly)\b/.test(lower)) c3 += 4;
  }
  // Both halves present: a complaint before the turn and a food
  // compliment after it.
  if (bafflementHits > 0 && countMatches(text, FOOD_MARKERS) > 0) c3 += 4;
  // The compliment must name a specific dish, not "the food".
  if (countMatches(text, FOOD_MARKERS) >= 2) c3 += 2;

  // --- Criterion 4: economy -------------------------------------
  // One sentence inside the limit, every word earning its place.
  // Shorter is tighter: the score peaks around 120-160 characters
  // and falls off toward either extreme.
  let c4 = 0;
  const gate = validateGate(text);
  if (gate.ok) c4 += 10;
  const len = gate.charCount;
  if (len >= 100 && len <= 175) c4 += 8;
  else if (len >= 80 && len < 100) c4 += 5;
  else if (len > 175 && len <= 200) c4 += 5;
  // Word count economy: no filler adverbs padding the line.
  const words = text.split(/\s+/).filter(Boolean).length;
  if (words <= 32) c4 += 4;
  else if (words <= 38) c4 += 2;

  // --- Criterion 5: freshness -----------------------------------
  // Specific, vivid detail beats generic complaint words.
  let c5 = 0;
  const vividHits = countMatches(text, VIVID_MARKERS);
  c5 += Math.min(vividHits, 4) * 3;
  const genericHits = countMatches(text, GENERIC_WORDS);
  c5 -= genericHits * 4;
  // A list of generic complaints ("traffic, taxes, and ...") reads
  // like the generic list the brief warns against; a single sharp
  // grievance plus one specific detail reads fresher.
  const commaCount = (text.match(/,/g) ?? []).length;
  if (commaCount >= 4) c5 -= 3;
  // Reward an original scale joke (parsecs, orbits, tectonic
  // plates, galaxies) as the freshest kind of alien angle.
  const scaleMarkers = ["parsec", "light-year", "orbit", "galaxy",
    "tectonic plates", "solar system"];
  if (countMatches(text, scaleMarkers) > 0) c5 += 4;
  // Clamp freshness at zero: a line cannot be less than unfresh.
  if (c5 < 0) c5 = 0;

  // Weighted total, following the judge's priority order.
  const total =
    c1 * 5 + // on-topic dominates: off-subject loses to anything on it
    c2 * 3 +
    c3 * 3 +
    c4 * 2 +
    c5 * 1;

  return { c1OnTopic: c1, c2AlienVoice: c2, c3JokeLanding: c3, c4Economy: c4, c5Freshness: c5, total };
}

// -----------------------------------------------------------------
// Selection, output and verification.
// -----------------------------------------------------------------

interface ScoredCandidate {
  candidate: Candidate;
  breakdown: ScoreBreakdown;
  gate: GateResult;
  index: number;
}

function pickWinner(): ScoredCandidate {
  const scored: ScoredCandidate[] = CANDIDATES.map((candidate, index) => ({
    candidate,
    breakdown: scoreCandidate(candidate),
    gate: validateGate(candidate.text),
    index,
  }));

  // Only gate-valid lines may win.
  const valid = scored.filter((s) => s.gate.ok);
  if (valid.length === 0) {
    throw new Error("no candidate passes the gate");
  }

  // Highest total wins; ties break to the shorter text, then to
  // the earlier pool position, so the choice is deterministic.
  valid.sort((a, b) => {
    if (b.breakdown.total !== a.breakdown.total) {
      return b.breakdown.total - a.breakdown.total;
    }
    if (a.gate.charCount !== b.gate.charCount) {
      return a.gate.charCount - b.gate.charCount;
    }
    return a.index - b.index;
  });

  return valid[0];
}

function main(): void {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  const outPath = join(outDir, "entry.txt");

  // Score the whole pool and print the table, so the run record
  // shows why the winner won.
  const ranked = CANDIDATES.map((candidate, index) => ({
    candidate,
    breakdown: scoreCandidate(candidate),
    gate: validateGate(candidate.text),
    index,
  })).sort((a, b) => b.breakdown.total - a.breakdown.total);

  console.log("candidate scores (total = 5*C1 + 3*C2 + 3*C3 + 2*C4 + C5):");
  for (const s of ranked) {
    console.log(
      `  [${String(s.breakdown.total).padStart(3)}] ` +
        `C1=${s.breakdown.c1OnTopic} C2=${s.breakdown.c2AlienVoice} ` +
        `C3=${s.breakdown.c3JokeLanding} C4=${s.breakdown.c4Economy} ` +
        `C5=${s.breakdown.c5Freshness} chars=${s.gate.charCount} ` +
        `gate=${s.gate.ok ? "ok" : "FAIL"} :: ${s.candidate.text}`,
    );
  }

  const winner = pickWinner();
  const text = winner.candidate.text;

  // Final gate check on the winner before writing anything.
  const gate = validateGate(text);
  if (!gate.ok) {
    throw new Error(`winner failed the gate: ${gate.reasons.join("; ")}`);
  }

  mkdirSync(outDir, { recursive: true });
  writeFileSync(outPath, text, "utf8");

  // Read it back and verify the bytes match exactly.
  const readBack = readFileSync(outPath, "utf8");
  if (readBack !== text) {
    throw new Error("verification failed: entry.txt bytes do not match the winner");
  }
  const readBackGate = validateGate(readBack);
  if (!readBackGate.ok) {
    throw new Error(`written entry failed the gate: ${readBackGate.reasons.join("; ")}`);
  }

  console.log("");
  console.log(`winner (candidate #${winner.index + 1}, ${gate.charCount} chars):`);
  console.log(text);
  console.log(`wrote ${outPath} and verified the bytes match.`);
}

main();
