/**
 * Loop Detector Extension
 *
 * Monitors model output in real-time for character repetition loops.
 * On every streaming update, examines the text content being returned.
 * If the last 64 characters are all identical, the stream is aborted and
 * a recovery message is sent to the model.
 */

import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  // Register --loop-length CLI flag (default: 64)
  pi.registerFlag("loop-length", {
    description: "Max consecutive identical characters before triggering loop detection (default: 64)",
    type: "string",
    default: "64",
  });

  // Resolve the configurable threshold
  const maxLoopLength = Math.max(2, parseInt(pi.getFlag("loop-length") as string, 10) || 64);

  // Track which turns have already triggered an abort to avoid repeated fires
  const abortedTurns = new Set<number>();
  let currentTurnIndex: number | null = null;

  pi.on("turn_start", async (event) => {
    currentTurnIndex = event.turnIndex;
  });

  pi.on("message_update", async (event, ctx) => {
    // Only care about assistant messages with text content
    if (event.message.role !== "assistant") return;

    // Skip if we don't know the current turn or already aborted this turn
    if (currentTurnIndex === null) return;
    if (abortedTurns.has(currentTurnIndex)) return;

    // Extract the accumulated text from the assistant message
    const textContent = extractTextContent(event.message);
    if (!textContent || textContent.length < maxLoopLength) return;

    // Check for a character repetition loop at the end of the text
    const loopInfo = detectLoop(textContent, maxLoopLength);
    if (!loopInfo) return;

    // Mark this turn as aborted so we don't trigger again
    abortedTurns.add(currentTurnIndex);

    ctx.ui.notify(
      `Loop detected: "${loopInfo.char}" repeated ${loopInfo.length} times`,
      "warning",
    );

    // Abort the stream — this stops the model and waits for idle
    await ctx.abort();

    // Send a recovery message to the model
    pi.sendUserMessage(
      `A repetition loop was detected in your last response (the character "${loopInfo.char}" repeated ${loopInfo.length} times consecutively). Please stop repeating and attempt to resume or complete the task you were working on.`,
      { deliverAs: "steer" },
    );
  });

  pi.on("turn_end", async (event) => {
    // Clean up old turn indices to prevent memory growth
    if (event.turnIndex > 0 && abortedTurns.size > 10) {
      const turns = [...abortedTurns].sort((a, b) => a - b);
      const cutoff = turns[turns.length - 10];
      for (const turn of turns) {
        if (turn <= cutoff) abortedTurns.delete(turn);
      }
    }
  });
}

/**
 * Extract concatenated text from an assistant message's content array.
 * Skips thinking blocks — we only want visible output text.
 */
function extractTextContent(message: {
  role: string;
  content?: Array<{ type: string; text?: string }>;
}): string | null {
  if (!message.content) return null;

  const parts: string[] = [];
  for (const part of message.content) {
    if (part.type === "text" && typeof part.text === "string") {
      parts.push(part.text);
    }
  }
  return parts.length > 0 ? parts.join("") : null;
}

/**
 * Check if the end of the text string consists of N+ identical characters.
 * Walks backwards from the last character, counting consecutive matches.
 * Returns the repeated character and count if a loop of the given threshold
 * or more is found. Returns null otherwise.
 */
function detectLoop(text: string, threshold: number): { char: string; length: number } | null {
  if (text.length < threshold) return null;

  const lastChar = text[text.length - 1];
  let count = 1;

  // Walk backwards from the end, counting consecutive identical characters
  for (let i = text.length - 2; i >= 0; i--) {
    if (text[i] === lastChar) {
      count++;
    } else {
      break;
    }
  }

  // Only flag it if we hit the threshold
  if (count >= threshold) {
    return { char: lastChar, length: count };
  }

  return null;
}
