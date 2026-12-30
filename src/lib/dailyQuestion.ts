/**
 * Pure Daily Question bank, deterministic picker & blind-reveal state helpers.
 * Zero DOM dependencies so Node unit tests can run directly against this module.
 */

export type DailyPromptCategory =
  | 'Playful'
  | 'Cozy'
  | 'Memories'
  | 'Future'
  | 'Appreciation';

export interface DailyPrompt {
  id: string;
  category: DailyPromptCategory;
  text: string;
}

export const DAILY_PROMPTS: DailyPrompt[] = [
  // Playful (12)
  { id: 'p01', category: 'Playful', text: 'If we got dropped into any movie world for a weekend, which one would we survive best?' },
  { id: 'p02', category: 'Playful', text: 'Which of our 10 plushie kids would secretly be the boss of the house?' },
  { id: 'p03', category: 'Playful', text: 'What is a completely harmless hill you would gladly die on?' },
  { id: 'p04', category: 'Playful', text: 'If we opened a tiny neighborhood café together, what would our signature drink be?' },
  { id: 'p05', category: 'Playful', text: 'Which snack combination sounds questionable to outsiders but you swear by?' },
  { id: 'p06', category: 'Playful', text: 'If we traded phones for a day, what is the funniest app or tab I would find open?' },
  { id: 'p07', category: 'Playful', text: 'What song would play when we dramatic-slow-motion run toward each other at the airport?' },
  { id: 'p08', category: 'Playful', text: 'If you had to eat one breakfast meal for an entire month, what are you picking?' },
  { id: 'p09', category: 'Playful', text: 'Which animal energy matches your mood today?' },
  { id: 'p10', category: 'Playful', text: 'If we won a free flight departing tonight, where do you hope the ticket says?' },
  { id: 'p11', category: 'Playful', text: 'What tiny superpower would make long-distance life 10× easier?' },
  { id: 'p12', category: 'Playful', text: 'What fictional duo do we remind you of most?' },

  // Cozy (12)
  { id: 'c01', category: 'Cozy', text: 'Describe your ideal rainy Sunday morning with me in three words.' },
  { id: 'c02', category: 'Cozy', text: 'What small comfort made your day feel a little softer today?' },
  { id: 'c03', category: 'Cozy', text: 'Tea, hot chocolate, iced coffee, or blanket-burrito nap right now?' },
  { id: 'c04', category: 'Cozy', text: 'What smell instantly makes you feel safe and at home?' },
  { id: 'c05', category: 'Cozy', text: 'If we had zero plans tonight and were in the same room, what would we do first?' },
  { id: 'c06', category: 'Cozy', text: 'What movie or show could you happily fall asleep watching next to me?' },
  { id: 'c07', category: 'Cozy', text: 'What dinner sounds like a warm hug after a long week?' },
  { id: 'c08', category: 'Cozy', text: 'Which corner of your room feels coziest right now?' },
  { id: 'c09', category: 'Cozy', text: 'Are you craving quiet time, silly laughs, or deep late-night talk today?' },
  { id: 'c10', category: 'Cozy', text: 'What outfit of mine do you secretly love seeing me wear?' },
  { id: 'c11', category: 'Cozy', text: 'What is one tiny ritual you want us to always keep when we are finally close?' },
  { id: 'c12', category: 'Cozy', text: 'What background sound helps your brain unwind the fastest?' },

  // Memories (12)
  { id: 'm01', category: 'Memories', text: 'What is a tiny, random moment together that still lives rent-free in your head?' },
  { id: 'm02', category: 'Memories', text: 'What was one of the hardest times we laughed together?' },
  { id: 'm03', category: 'Memories', text: 'When did you first realize you really liked spending time with me?' },
  { id: 'm04', category: 'Memories', text: 'Which meal we shared together would you teleport back to eat again?' },
  { id: 'm05', category: 'Memories', text: 'What song or place immediately reminds you of us?' },
  { id: 'm06', category: 'Memories', text: 'What photo of us makes you smile every single time you scroll past it?' },
  { id: 'm07', category: 'Memories', text: 'What is a sweet habit of mine you noticed early on?' },
  { id: 'm08', category: 'Memories', text: 'Which trip or hangout day together felt like it went by way too fast?' },
  { id: 'm09', category: 'Memories', text: 'What is one inside joke we have that nobody else would ever understand?' },
  { id: 'm10', category: 'Memories', text: 'When did you feel most supported by me over the distance?' },
  { id: 'm11', category: 'Memories', text: 'What surprise or gift between us meant way more than expected?' },
  { id: 'm12', category: 'Memories', text: 'What is your favorite late-night call memory so far?' },

  // Future (12)
  { id: 'f01', category: 'Future', text: 'What is the very first boring, everyday errand you want to do together in person?' },
  { id: 'f02', category: 'Future', text: 'Pick one spot we have to try on our next visit.' },
  { id: 'f03', category: 'Future', text: 'What kind of home vibe feels most like "us" someday?' },
  { id: 'f04', category: 'Future', text: 'What hobby or skill would be fun for us to try learning together?' },
  { id: 'f05', category: 'Future', text: 'Where is a dream destination you want us to save up for?' },
  { id: 'f06', category: 'Future', text: 'What holiday tradition do you want to invent for just the two of us?' },
  { id: 'f07', category: 'Future', text: 'If we had a whole weekend with no alarms, how would Saturday unfold?' },
  { id: 'f08', category: 'Future', text: 'What is something you hope we are still doing together five years from now?' },
  { id: 'f09', category: 'Future', text: 'Should our future kitchen have more plants, more mugs, or more snacks?' },
  { id: 'f10', category: 'Future', text: 'What book, game, or series should we start together next?' },
  { id: 'f11', category: 'Future', text: 'If we host a cozy dinner for friends someday, what are we cooking?' },
  { id: 'f12', category: 'Future', text: 'What is one adventure you want to tick off during our next visit?' },

  // Appreciation (12)
  { id: 'a01', category: 'Appreciation', text: 'What is one small thing I did recently that made you feel loved?' },
  { id: 'a02', category: 'Appreciation', text: 'What is a strength you admire in me when things get busy or stressful?' },
  { id: 'a03', category: 'Appreciation', text: 'How do you feel most cared for during a long week apart?' },
  { id: 'a04', category: 'Appreciation', text: 'What is something you are proud of yourself for this week?' },
  { id: 'a05', category: 'Appreciation', text: 'What word best describes the energy you bring into my life?' },
  { id: 'a06', category: 'Appreciation', text: 'What is a compliment you have been meaning to say to me lately?' },
  { id: 'a07', category: 'Appreciation', text: 'What part of my personality always puts you at ease?' },
  { id: 'a08', category: 'Appreciation', text: 'What little detail about you do you hope I never stop noticing?' },
  { id: 'a09', category: 'Appreciation', text: 'Thank me for one tiny thing from the past few days.' },
  { id: 'a10', category: 'Appreciation', text: 'What makes our relationship feel different from anything else?' },
  { id: 'a11', category: 'Appreciation', text: 'When are you happiest to hear from me during the day?' },
  { id: 'a12', category: 'Appreciation', text: 'What is one thing about our future together that gives you peace?' },
];

function fnv1aHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Picks the exact same prompt for both paired partners on any calendar date.
 */
export function pickDailyQuestion(questionDate: string, coupleId: string): DailyPrompt {
  const hash = fnv1aHash(`${questionDate}:${coupleId}`);
  return DAILY_PROMPTS[hash % DAILY_PROMPTS.length];
}

export type DailyQuestionRevealState = 'neither' | 'partner_only' | 'mine_only' | 'revealed';

/**
 * Blind reveal rule: partner's answer may ONLY be revealed once both have answered.
 */
export function computeDailyQuestionState(params: {
  myAnswer: boolean;
  partnerAnswer: boolean;
}): { state: DailyQuestionRevealState; canRevealPartner: boolean } {
  if (params.myAnswer && params.partnerAnswer) {
    return { state: 'revealed', canRevealPartner: true };
  }
  if (params.myAnswer) {
    return { state: 'mine_only', canRevealPartner: false };
  }
  if (params.partnerAnswer) {
    return { state: 'partner_only', canRevealPartner: false };
  }
  return { state: 'neither', canRevealPartner: false };
}

export function buildDailyQuestionClaimKey(questionDate: string): string {
  return `daily_q:${questionDate}`;
}

export const DAILY_ANSWER_REACTIONS = ['❤️', '🥹', '😂', '✨'] as const;

/**
 * Encodes a Daily Question answer plus an optional reaction to the partner's unsealed reply.
 * Stored inside the caller's own encrypted row so it stays 100% RLS-safe (daily_q_update_own).
 */
export function encodeDailyAnswer(text: string, partnerReaction?: string | null): string {
  const trimmed = text.trim().slice(0, 400);
  const rx = typeof partnerReaction === 'string' ? partnerReaction.trim().slice(0, 8) : '';
  if (!rx) return trimmed;
  return JSON.stringify({ v: 1, text: trimmed, reaction: rx });
}

/**
 * Decodes both legacy plain-text answers and JSON-wrapped answer + reaction payloads.
 */
export function decodeDailyAnswer(raw: string): { text: string; reaction?: string } {
  const s = typeof raw === 'string' ? raw : '';
  if (s.startsWith('{')) {
    try {
      const parsed = JSON.parse(s) as { v?: unknown; text?: unknown; reaction?: unknown };
      if (parsed && parsed.v === 1 && typeof parsed.text === 'string') {
        const reaction =
          typeof parsed.reaction === 'string' && parsed.reaction.trim()
            ? parsed.reaction.trim().slice(0, 8)
            : undefined;
        return reaction ? { text: parsed.text, reaction } : { text: parsed.text };
      }
    } catch {
      // Fallback to raw plain text
    }
  }
  return { text: s };
}
