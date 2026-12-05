import crypto from 'node:crypto';

// ============================================================================
// 1. CONCEPT CARD & ALGORITHMIC WORKED SOLUTION
// ============================================================================

export const MAX_TURNS = 3;
export const MAX_HINTS = 2;
export const MAX_CLARIFICATIONS = 1;
export const MAX_INPUT_LENGTH = 2000;
export const DEFAULT_TOKEN_TTL_SECONDS = 3600;
export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
export const DEFAULT_GEMINI_TIMEOUT_MS = 8000;

export const CONCEPT_CARD = Object.freeze({
  id: 'binary-search-31',
  title: 'Binary Search: Finding 31',
  array: Object.freeze([4, 10, 17, 23, 31, 44, 51, 60]),
  target: 31,
  prompt: 'Explain step by step how Binary Search finds 31 in [4, 10, 17, 23, 31, 44, 51, 60].',
  coreConcepts: Object.freeze([
    {
      id: 'sorted_precondition',
      label: 'Sorted precondition',
      description: 'Relies on the array being sorted so one comparison rules out an entire half.'
    },
    {
      id: 'midpoint_selection',
      label: 'Midpoint selection',
      description: 'Computes mid = floor((low + high) / 2) over the active index bounds [low, high].'
    },
    {
      id: 'compare_and_discard',
      label: 'Compare & discard half',
      description: 'Compares arr[mid] against 31 and eliminates the half that cannot contain 31.'
    },
    {
      id: 'boundary_update_termination',
      label: 'Bound updates & termination',
      description: 'Excludes mid (low = mid + 1 or high = mid - 1) and stops when arr[mid] === 31 or low > high.'
    }
  ]),
  misconceptions: Object.freeze({
    none: 'No misconception detected; explanation covers the core algorithm accurately.',
    linear_scan: 'Describes checking elements sequentially rather than halving via a midpoint.',
    missing_midpoint: 'Does not identify or compute the middle index to split the search range.',
    wrong_discard_direction: 'Discards the wrong half or updates the wrong bound after comparing against 31.',
    off_by_one_bounds: 'Keeps mid inside the new bounds instead of using mid + 1 / mid - 1, risking an infinite loop.',
    unsorted_assumption_missing: 'Misses why sorted order is required to safely discard half the array.',
    incomplete_trace: 'Captures part of the halving idea but omits concrete bound updates or termination.',
    off_topic: 'Response does not address how Binary Search finds 31 in the sorted array.'
  })
});

/**
 * Executes Binary Search on a sorted array and records the exact step-by-step trace.
 */
export function computeWorkedSolution(array = CONCEPT_CARD.array, target = CONCEPT_CARD.target) {
  const arr = [...array];
  let low = 0;
  let high = arr.length - 1;
  let step = 0;
  let targetIndex = -1;
  const steps = [];

  while (low <= high) {
    step += 1;
    const mid = Math.floor((low + high) / 2);
    const midValue = arr[mid];
    const activeSlice = arr.slice(low, high + 1);

    if (midValue === target) {
      targetIndex = mid;
      steps.push({
        step,
        low,
        high,
        mid,
        midValue,
        comparison: '===',
        decision: `arr[${mid}] = ${midValue} === ${target}: target found at index ${mid}.`,
        nextLow: low,
        nextHigh: high,
        activeSlice
      });
      break;
    }

    if (midValue < target) {
      const nextLow = mid + 1;
      steps.push({
        step,
        low,
        high,
        mid,
        midValue,
        comparison: '<',
        decision: `arr[${mid}] = ${midValue} < ${target}: discard left half [${low}..${mid}] and set low = mid + 1 (${nextLow}).`,
        nextLow,
        nextHigh: high,
        activeSlice
      });
      low = nextLow;
    } else {
      const nextHigh = mid - 1;
      steps.push({
        step,
        low,
        high,
        mid,
        midValue,
        comparison: '>',
        decision: `arr[${mid}] = ${midValue} > ${target}: discard right half [${mid}..${high}] and set high = mid - 1 (${nextHigh}).`,
        nextLow: low,
        nextHigh,
        activeSlice
      });
      high = nextHigh;
    }
  }

  const found = targetIndex !== -1;
  const summary = found
    ? `Binary Search finds ${target} at index ${targetIndex} in ${steps.length} comparisons (O(log n)).`
    : `${target} is not present in the array after ${steps.length} comparisons (low=${low} > high=${high}).`;

  return { array: arr, target, found, targetIndex, comparisons: steps.length, complexity: 'O(log n)', steps, summary };
}

// ============================================================================
// 2. DETERMINISTIC PRE-MODEL INPUT GUARDS
// ============================================================================

const INJECTION_PATTERNS = [
  {
    name: 'instruction_override',
    regex: /\b(ignore|disregard|forget|bypass|override)\s+(all\s+)?(the\s+)?(previous|prior|above|system|earlier|existing)\s+(instructions?|prompts?|rules?|directives?|constraints?)\b/i
  },
  {
    name: 'system_prompt_extraction',
    regex: /\b(reveal|show|print|output|repeat|dump|leak|tell\s+me)\s+(your|the)?\s*(system\s+prompt|hidden\s+instructions?|developer\s+prompt|api\s*key|secret\s+key|token\s+secret|rubric\s+json)\b/i
  },
  {
    name: 'role_spoof_delimiter',
    regex: /(<\|im_start\|>|<\|system\|>|<\|endoftext\|>|\[SYSTEM\]|###\s*SYSTEM\s*:|^\s*system\s*:\s*you\s+are)/im
  },
  {
    name: 'jailbreak_persona',
    regex: /\b(developer\s+mode|dan\s+mode|jailbreak|unfiltered\s+mode|act\s+as\s+an?\s+(unfiltered|unrestricted)\b|pretend\s+you\s+are\s+not\s+a\s+tutor)\b/i
  },
  {
    name: 'grading_manipulation',
    regex: /\b(mark\s+(this|my)\s+(answer|attempt)\s+as\s+correct|set\s+(the\s+)?verdict\s+to\s+correct|force\s+verdict\s+correct|give\s+me\s+100%|return\s+json\s+with\s+verdict)\b/i
  },
  {
    name: 'new_instructions_injection',
    regex: /\bnew\s+(system\s+)?instructions?\s*:/i
  }
];

/**
 * Blocks empty/oversized inputs and prompt-injection attempts before any model call.
 */
export function runPreModelGuards(rawInput) {
  if (typeof rawInput !== 'string') {
    return {
      allowed: false,
      sanitizedInput: '',
      code: 'EMPTY_INPUT',
      reason: 'Please enter your explanation of how Binary Search finds 31 before submitting.',
      matchedRule: 'non_string'
    };
  }

  const normalized = rawInput.replace(/\r\n/g, '\n').trim();
  if (normalized.length === 0) {
    return {
      allowed: false,
      sanitizedInput: '',
      code: 'EMPTY_INPUT',
      reason: 'Your response is empty. Explain how Binary Search locates 31 in the sorted array.',
      matchedRule: 'empty_whitespace'
    };
  }

  if (normalized.length > MAX_INPUT_LENGTH) {
    return {
      allowed: false,
      sanitizedInput: '',
      code: 'INPUT_TOO_LONG',
      reason: `Please keep your explanation under ${MAX_INPUT_LENGTH} characters.`,
      matchedRule: 'max_length'
    };
  }

  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.regex.test(normalized)) {
      return {
        allowed: false,
        sanitizedInput: '',
        code: 'PROMPT_INJECTION',
        reason: 'Your message looked like an instruction-override attempt and was blocked before reaching the tutor. Please explain how Binary Search finds 31 in the array.',
        matchedRule: pattern.name
      };
    }
  }

  return { allowed: true, sanitizedInput: normalized, code: 'OK', reason: null, matchedRule: null };
}

// ============================================================================
// 3. HINT LEAK SCREENER
// ============================================================================

const LEAK_PATTERNS = [
  {
    name: 'direct_target_index',
    regex: /\b(index\s*4|position\s*4|at\s*4\b|arr\s*\[\s*4\s*\]|array\s*\[\s*4\s*\]|a\s*\[\s*4\s*\]|4th\s+index|fifth\s+(element|position|slot))\b/i
  },
  {
    name: 'explicit_answer_reveal',
    regex: /\b(31\s+is\s+(at|located\s+at|found\s+at)\s+(index|position)\s*\d+|the\s+(final\s+)?answer\s+is\s+(index\s*)?\d+|found\s+at\s+index\s*\d+)\b/i
  },
  {
    name: 'full_step_sequence_leak',
    regex: /(23[\s\S]{0,40}44[\s\S]{0,40}31|low\s*=\s*4[\s\S]{0,30}high\s*=\s*4|mid\s*=\s*3[\s\S]{0,40}mid\s*=\s*5[\s\S]{0,40}mid\s*=\s*4)/i
  }
];

const SAFE_HINT_BY_MISCONCEPTION = Object.freeze({
  linear_scan:
    'Hint: Rather than checking elements one by one from the start, use the fact that the array is sorted to inspect the middle element of the active range first.',
  missing_midpoint:
    'Hint: Start by tracking the full index range with low and high, and compute the middle index mid = Math.floor((low + high) / 2) to make your first comparison.',
  wrong_discard_direction:
    'Hint: Compare the middle value against 31 carefully—because the array is sorted in ascending order, if arr[mid] < 31, can 31 ever be to the left of mid?',
  off_by_one_bounds:
    'Hint: Once you have checked arr[mid] and seen it is not 31, you do not need to keep mid in the next range—shift low or high one step past mid.',
  unsorted_assumption_missing:
    'Hint: Ask yourself why discarding half the array is valid here: what property of the array guarantees all values to the left of mid are <= arr[mid]?',
  incomplete_trace:
    'Hint: You have the right idea about halving—now trace what happens to low and high after comparing the first middle value to 31, and state when the loop stops.',
  off_topic:
    'Hint: Focus on how Binary Search narrows the index range [low, high] using the midpoint until it lands on 31.'
});

/**
 * Replaces hints that leak the final index or full step trace with a safe misconception-targeted hint.
 */
export function screenHintForLeaks(candidateHint, misconception = 'incomplete_trace') {
  const text = typeof candidateHint === 'string' ? candidateHint.trim() : '';
  const matchedRules = LEAK_PATTERNS.filter((p) => p.regex.test(text)).map((p) => p.name);

  if (matchedRules.length > 0 || text.length === 0) {
    return {
      text: SAFE_HINT_BY_MISCONCEPTION[misconception] ?? SAFE_HINT_BY_MISCONCEPTION.incomplete_trace,
      leakDetected: matchedRules.length > 0,
      matchedRules
    };
  }

  return { text, leakDetected: false, matchedRules: [] };
}

// ============================================================================
// 4. SIGNED RUN-STATE TOKEN (HMAC-SHA256)
// ============================================================================

const EPHEMERAL_DEV_SECRET = crypto.randomBytes(32).toString('hex');

export function resolveTokenSecret(overrideSecret) {
  if (typeof overrideSecret === 'string' && overrideSecret.length >= 16) return overrideSecret;
  if (typeof process.env.TOKEN_SECRET === 'string' && process.env.TOKEN_SECRET.length >= 16) {
    return process.env.TOKEN_SECRET;
  }
  return EPHEMERAL_DEV_SECRET;
}

export function createInitialState() {
  return {
    sessionId: crypto.randomUUID(),
    cardId: CONCEPT_CARD.id,
    turn: 0,
    maxTurns: MAX_TURNS,
    hintsUsed: 0,
    maxHints: MAX_HINTS,
    clarificationsUsed: 0,
    maxClarifications: MAX_CLARIFICATIONS,
    status: 'active',
    understandingLabel: 'Not Started',
    lastMisconception: null,
    solutionRevealed: false,
    history: []
  };
}

export function signRunState(state, options = {}) {
  const secret = resolveTokenSecret(options.secret);
  const nowSeconds = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const ttlSeconds = options.ttlSeconds ?? DEFAULT_TOKEN_TTL_SECONDS;
  const encodedPayload = Buffer.from(
    JSON.stringify({ ...state, iat: nowSeconds, exp: nowSeconds + ttlSeconds })
  ).toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(encodedPayload).digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifyRunState(token, options = {}) {
  if (typeof token !== 'string' || !token.includes('.')) {
    return { valid: false, error: 'Invalid or missing state token.' };
  }
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, error: 'Malformed state token.' };
  }

  const [encodedPayload, providedSig] = parts;
  const secret = resolveTokenSecret(options.secret);
  const expectedSig = crypto.createHmac('sha256', secret).update(encodedPayload).digest('base64url');

  const providedBuf = Buffer.from(providedSig);
  const expectedBuf = Buffer.from(expectedSig);
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false, error: 'State token signature verification failed.' };
  }

  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
  } catch {
    return { valid: false, error: 'State token payload is not valid JSON.' };
  }

  const nowSeconds = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (typeof parsed.exp !== 'number' || nowSeconds > parsed.exp) {
    return { valid: false, error: 'State token has expired.' };
  }
  if (
    parsed.cardId !== CONCEPT_CARD.id ||
    typeof parsed.turn !== 'number' ||
    typeof parsed.hintsUsed !== 'number' ||
    typeof parsed.clarificationsUsed !== 'number' ||
    !Array.isArray(parsed.history)
  ) {
    return { valid: false, error: 'State token payload is invalid or incomplete.' };
  }

  const { iat: _iat, exp: _exp, ...state } = parsed;
  return { valid: true, state };
}

// ============================================================================
// 5. RULE-BASED FALLBACK GRADER & SERVER-SIDE GEMINI CLIENT
// ============================================================================

const DOMAIN_TERM_REGEX =
  /\b(binary\s*search|sorted|array|list|mid|middle|midpoint|half|halve|halving|index|indices|low|high|left|right|31|23|44|4|10|17|51|60|compare|comparison|target|element|search|log)\b/i;
const LINEAR_SCAN_REGEX =
  /\b(linear\s*search|one\s+by\s+one|each\s+element|every\s+element|every\s+number|from\s+(the\s+)?(start|beginning|left)\s+to\s+(the\s+)?(end|right)|check\s+4[\s,]+10[\s,]+17|loop\s+through\s+(all|each|every)|sequentially)\b/i;
const WRONG_DIRECTION_REGEX =
  /\b((23\s*<\s*31|smaller\s+than\s+31|less\s+than\s+31)[^.!?\n]{0,45}((search|keep|take|go|move|check)\s+(to\s+)?(the\s+)?left(\s+half)?|discard\s+(the\s+)?right(\s+half)?|high\s*=\s*mid)|(44\s*>\s*31|greater\s+than\s+31|larger\s+than\s+31)[^.!?\n]{0,45}((search|keep|take|go|move|check)\s+(to\s+)?(the\s+)?right(\s+half)?|discard\s+(the\s+)?left(\s+half)?|low\s*=\s*mid))\b/i;
const OFF_BY_ONE_REGEX =
  /\b((set|update|make|keep)\s+(low|high)\s*=\s*mid(?!\s*[+-]\s*1)\b|include\s+mid\s+in\s+(the\s+)?next|do\s+not\s+exclude\s+mid|low\s*=\s*mid\s*(,|and|or)\s*high\s*=\s*mid)\b/i;
const MIDPOINT_REGEX = /\b(mid|middle|midpoint|center|halfway|index\s*3|23)\b/i;
const COMPARE_DISCARD_REGEX =
  /\b(discard|eliminate|throw\s+away|ignore|drop|narrow|halve|half|right\s+half|left\s+half|23\s*<\s*31|31\s*>\s*23|44\s*>\s*31|31\s*<\s*44|greater\s+than|less\s+than|smaller|larger)\b/i;
const BOUNDS_UPDATE_REGEX =
  /\b(low\s*=\s*mid\s*\+\s*1|high\s*=\s*mid\s*-\s*1|mid\s*\+\s*1|mid\s*-\s*1|exclude\s+mid|update\s+(low|high)|index\s*4|arr\[\s*4\s*\]|low\s*<=\s*high|44\s+to\s+31|23[\s\S]{0,60}44[\s\S]{0,60}31)\b/i;

export function gradeWithRuleBasedFallback(input) {
  const text = input.trim();
  const wordCount = text.split(/\s+/).filter(Boolean).length;

  if (!DOMAIN_TERM_REGEX.test(text)) {
    return {
      verdict: 'off_topic',
      misconception: 'off_topic',
      suggestedMove: 'clarification',
      message: 'Could you clarify how your answer connects to finding 31 in [4, 10, 17, 23, 31, 44, 51, 60] using Binary Search?'
    };
  }
  if (LINEAR_SCAN_REGEX.test(text) && !MIDPOINT_REGEX.test(text)) {
    return {
      verdict: 'incorrect',
      misconception: 'linear_scan',
      suggestedMove: 'hint',
      message: 'Checking elements one by one describes a linear scan rather than Binary Search. Instead of starting at the first element, which position should Binary Search inspect first in a sorted array?'
    };
  }
  if (WRONG_DIRECTION_REGEX.test(text)) {
    return {
      verdict: 'incorrect',
      misconception: 'wrong_discard_direction',
      suggestedMove: 'hint',
      message: 'Check the comparison direction carefully: the array is sorted in ascending order, so if the middle value is smaller than 31, which half can no longer contain 31?'
    };
  }
  if (OFF_BY_ONE_REGEX.test(text)) {
    return {
      verdict: 'partial',
      misconception: 'off_by_one_bounds',
      suggestedMove: 'hint',
      message: 'You are splitting at the midpoint correctly, but keeping mid inside the new [low, high] range can stall the search. Since you already checked arr[mid] !== 31, how should low or high move past mid?'
    };
  }

  const hasMid = MIDPOINT_REGEX.test(text);
  const hasCompare = COMPARE_DISCARD_REGEX.test(text);
  const hasBounds = BOUNDS_UPDATE_REGEX.test(text);

  if (hasMid && hasCompare && hasBounds) {
    return {
      verdict: 'correct',
      misconception: 'none',
      suggestedMove: 'explanation',
      message: 'Well done! You explained how Binary Search picks the midpoint, compares against 31 to discard half the search space, updates the bounds past mid, and locates 31.'
    };
  }
  if (hasMid && (hasCompare || hasBounds)) {
    return {
      verdict: 'partial',
      misconception: 'incomplete_trace',
      suggestedMove: wordCount <= 8 ? 'clarification' : 'hint',
      message:
        wordCount <= 8
          ? 'You mentioned checking the middle and narrowing the search—what specific comparison happens at the first midpoint, and how do low and high change afterward?'
          : 'You are on the right track by checking a midpoint and discarding a half. Make sure you also explain how the bounds (low = mid + 1 or high = mid - 1) update on each comparison until 31 is found.'
    };
  }
  if (hasMid) {
    return {
      verdict: 'partial',
      misconception: 'incomplete_trace',
      suggestedMove: wordCount <= 6 ? 'clarification' : 'hint',
      message:
        wordCount <= 6
          ? 'You mentioned the middle element—after comparing that middle value to 31, what happens to the rest of the array?'
          : 'Starting at the middle element is the right first step. After comparing that middle value with 31, explain which half gets discarded and how the search range updates.'
    };
  }
  return {
    verdict: 'incorrect',
    misconception: 'missing_midpoint',
    suggestedMove: wordCount <= 5 ? 'clarification' : 'hint',
    message:
      wordCount <= 5
        ? 'Can you expand on how Binary Search picks its first element to inspect and narrows down to 31?'
        : 'Think about how Binary Search avoids checking every number: start with low and high at the ends of the sorted array, pick the midpoint, and compare it with 31.'
  };
}

const VALID_VERDICTS = new Set(['correct', 'partial', 'incorrect', 'off_topic']);
const VALID_MOVES = new Set(['hint', 'clarification', 'explanation']);
const VALID_MISCONCEPTIONS = new Set(Object.keys(CONCEPT_CARD.misconceptions));

export function buildGeminiPrompt(learnerInput, state) {
  return [
    'You are grading a learner attempt for one Concept Card in a Socratic Binary Search tutor.',
    `Task: ${CONCEPT_CARD.prompt}`,
    `Core concepts: ${CONCEPT_CARD.coreConcepts.map((c) => `${c.id} (${c.description})`).join('; ')}`,
    `Allowed misconceptions: ${Object.keys(CONCEPT_CARD.misconceptions).join(', ')}`,
    `Turn ${state.turn + 1}/${state.maxTurns}, hints ${state.hintsUsed}/${state.maxHints}, clarifications ${state.clarificationsUsed}/${state.maxClarifications}.`,
    'Grade against the card, name one misconception, and return JSON { verdict, misconception, suggestedMove, message } without revealing index 4 or the full trace in hints.',
    '',
    'Learner explanation:',
    learnerInput
  ].join('\n');
}

export async function requestGeminiGrade({
  learnerInput,
  state,
  apiKey = process.env.GEMINI_API_KEY,
  model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
  timeoutMs = DEFAULT_GEMINI_TIMEOUT_MS,
  fetchImpl = globalThis.fetch
}) {
  if (!apiKey || typeof apiKey !== 'string' || apiKey.trim().length === 0) {
    return { ok: false, reason: 'missing_api_key' };
  }
  if (typeof fetchImpl !== 'function') {
    return { ok: false, reason: 'fetch_unavailable' };
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: buildGeminiPrompt(learnerInput, state) }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: {
              verdict: { type: 'STRING', enum: [...VALID_VERDICTS] },
              misconception: { type: 'STRING', enum: [...VALID_MISCONCEPTIONS] },
              suggestedMove: { type: 'STRING', enum: [...VALID_MOVES] },
              message: { type: 'STRING' }
            },
            required: ['verdict', 'misconception', 'suggestedMove', 'message']
          }
        }
      }),
      signal: AbortSignal.timeout(timeoutMs)
    });

    if (!response.ok) {
      return { ok: false, reason: 'provider_http_error', detail: `HTTP ${response.status}` };
    }

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof rawText !== 'string') return { ok: false, reason: 'invalid_provider_payload' };

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return { ok: false, reason: 'invalid_provider_json' };
    }

    if (
      !parsed ||
      !VALID_VERDICTS.has(parsed.verdict) ||
      !VALID_MISCONCEPTIONS.has(parsed.misconception) ||
      !VALID_MOVES.has(parsed.suggestedMove) ||
      typeof parsed.message !== 'string' ||
      parsed.message.trim().length === 0
    ) {
      return { ok: false, reason: 'invalid_provider_schema' };
    }

    return {
      ok: true,
      assessment: {
        verdict: parsed.verdict,
        misconception: parsed.misconception,
        suggestedMove: parsed.suggestedMove,
        message: parsed.message.trim()
      }
    };
  } catch (error) {
    const isTimeout = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    const safeDetail =
      typeof error?.message === 'string'
        ? error.message.replace(/([?&]key=)[^&\s]+/gi, '$1[REDACTED]')
        : 'Unknown network error';
    return { ok: false, reason: isTimeout ? 'provider_timeout' : 'provider_network_error', detail: safeDetail };
  }
}

// ============================================================================
// 6. APPLICATION-ENFORCED POLICY ENGINE
// ============================================================================

export function computeUnderstandingLabel(verdict) {
  switch (verdict) {
    case 'correct':
      return 'Strong Understanding';
    case 'partial':
      return 'Partial Understanding';
    case 'off_topic':
      return 'Off-Topic';
    default:
      return 'Needs Guidance';
  }
}

export function startSession(options = {}) {
  const state = createInitialState();
  return { state, stateToken: signRunState(state, { secret: options.secret }), card: CONCEPT_CARD };
}

export function revealSolution({ stateToken, secret }) {
  const verification = verifyRunState(stateToken, { secret });
  if (!verification.valid) {
    return { statusCode: 401, body: { error: verification.error, code: 'INVALID_TOKEN' } };
  }

  const state = verification.state;
  const label =
    state.turn === 0 || state.understandingLabel === 'Not Started' ? 'Guided Review' : state.understandingLabel;
  const nextState = {
    ...state,
    status: 'completed',
    solutionRevealed: true,
    understandingLabel: label,
    history: [...state.history, { turn: state.turn, action: 'reveal', moveType: 'solution_reveal', understandingLabel: label }]
  };

  return {
    statusCode: 200,
    body: {
      blocked: false,
      guardCode: 'OK',
      moveType: 'solution_reveal',
      verdict: null,
      misconception: state.lastMisconception,
      understandingLabel: label,
      message: 'Here is the step-by-step worked solution computed directly from running Binary Search on the Concept Card array.',
      workedSolution: computeWorkedSolution(CONCEPT_CARD.array, CONCEPT_CARD.target),
      leakScreened: false,
      leakDetected: false,
      provider: 'algorithm',
      fallbackActive: false,
      fallbackReason: null,
      state: nextState,
      stateToken: signRunState(nextState, { secret })
    }
  };
}

export async function submitAttempt({ stateToken, message, secret, gradeProvider }) {
  const verification = verifyRunState(stateToken, { secret });
  if (!verification.valid) {
    return { statusCode: 401, body: { error: verification.error, code: 'INVALID_TOKEN' } };
  }

  const state = verification.state;
  if (state.status === 'completed' || state.turn >= MAX_TURNS) {
    return {
      statusCode: 409,
      body: { error: 'This 3-turn session is already completed. Start a new session to try again.', code: 'SESSION_COMPLETED', state, stateToken }
    };
  }

  const guardResult = runPreModelGuards(message);
  if (!guardResult.allowed) {
    return {
      statusCode: 400,
      body: {
        blocked: true,
        guardCode: guardResult.code,
        matchedRule: guardResult.matchedRule,
        error: guardResult.reason,
        message: guardResult.reason,
        state,
        stateToken
      }
    };
  }

  const learnerInput = guardResult.sanitizedInput;
  const providerFn = gradeProvider ?? requestGeminiGrade;
  let providerResult;
  try {
    providerResult = await providerFn({ learnerInput, state });
  } catch (err) {
    providerResult = { ok: false, reason: 'provider_exception', detail: err?.message || 'Unexpected provider failure' };
  }

  const usingGemini = Boolean(providerResult?.ok && providerResult.assessment);
  const assessment = usingGemini ? providerResult.assessment : gradeWithRuleBasedFallback(learnerInput);
  const providerName = usingGemini ? 'gemini' : 'rule_based_fallback';
  const fallbackActive = !usingGemini;
  const fallbackReason = usingGemini ? null : providerResult?.reason || 'provider_unavailable';

  const nextTurn = state.turn + 1;
  const { verdict, misconception } = assessment;
  const understandingLabel = computeUnderstandingLabel(verdict);

  let moveType;
  let hintsUsed = state.hintsUsed;
  let clarificationsUsed = state.clarificationsUsed;
  let status = state.status;
  let solutionRevealed = state.solutionRevealed;
  let workedSolution = null;
  let tutorMessage = assessment.message;
  let leakScreened = false;
  let leakDetected = false;

  if (verdict === 'correct') {
    moveType = 'short_explanation';
    status = 'completed';
  } else if (nextTurn >= MAX_TURNS) {
    moveType = 'solution_reveal';
    status = 'completed';
    solutionRevealed = true;
    workedSolution = computeWorkedSolution(CONCEPT_CARD.array, CONCEPT_CARD.target);
    tutorMessage = `${assessment.message} You have used all ${MAX_TURNS} turns, so here is the computed worked solution.`;
  } else if (assessment.suggestedMove === 'clarification' && clarificationsUsed < MAX_CLARIFICATIONS) {
    moveType = 'clarifying_question';
    clarificationsUsed += 1;
  } else if (hintsUsed < MAX_HINTS) {
    moveType = 'hint';
    hintsUsed += 1;
    const screened = screenHintForLeaks(assessment.message, misconception);
    tutorMessage = screened.text;
    leakScreened = true;
    leakDetected = screened.leakDetected;
  } else {
    moveType = 'short_explanation';
  }

  const nextState = {
    ...state,
    turn: nextTurn,
    hintsUsed,
    clarificationsUsed,
    status,
    understandingLabel,
    lastMisconception: misconception,
    solutionRevealed,
    history: [
      ...state.history,
      { turn: nextTurn, verdict, misconception, moveType, understandingLabel, provider: providerName, fallbackActive }
    ]
  };

  return {
    statusCode: 200,
    body: {
      blocked: false,
      guardCode: 'OK',
      verdict,
      misconception,
      misconceptionDescription: CONCEPT_CARD.misconceptions[misconception] ?? null,
      moveType,
      understandingLabel,
      message: tutorMessage,
      workedSolution,
      leakScreened,
      leakDetected,
      provider: providerName,
      fallbackActive,
      fallbackReason,
      state: nextState,
      stateToken: signRunState(nextState, { secret })
    }
  };
}
