# Pi Loop Detective

A [Pi Coding Agent](https://github.com/mariozechner/pi-coding-agent) extension that detects character repetition loops in real-time during model streaming output.

## Problem

LLMs sometimes get stuck in repetition loops, outputting the same character or phrase endlessly. This wastes tokens, blocks the conversation, and requires manual intervention to recover.

**This extension was developed specifically to address local models, which tend to experience looping far more frequently than cloud-hosted models.** If you run models locally and have seen your assistant get stuck in an infinite repetition, this extension is for you.

## Solution

Loop Detective monitors every streaming update from the assistant. If the last N characters of the output are all identical, it:

1. **Aborts** the current stream immediately
2. **Notifies** you with a warning message
3. **Recovers** by sending a steer message telling the model to stop repeating and continue

## Features

- **Real-time detection** — checks on every `message_update` event
- **Configurable threshold** — adjust sensitivity via CLI flag
- **One-shot per turn** — won't fire repeatedly on the same turn
- **Automatic recovery** — sends a steer message to guide the model back on track
- **Memory-safe** — cleans up old turn indices to prevent memory growth

## Installation

Place `pi-loop-detective.ts` in your Pi extensions directory:

```bash
cp pi-loop-detective.ts ~/.config/pi/extensions/
```

Or reference it directly:

```bash
pi --extension ./pi-loop-detective.ts
```

## Configuration

| Flag | Type | Default | Description |
|---|---|---|---|
| `--loop-length` | string | `64` | Max consecutive identical characters before triggering detection |

### Examples

```bash
# Use default threshold (64 characters)
pi

# Be more sensitive — trigger on 20 repeated characters
pi --loop-length 20

# Be less sensitive — only trigger on 128+ repeated characters
pi --loop-length 128
```

## How It Works

1. **`turn_start`** — Tracks the current turn index
2. **`message_update`** — On each streaming update:
   - Extracts text content from assistant messages (skips thinking blocks)
   - Checks if the end of the text has N+ identical consecutive characters
   - If a loop is detected: aborts the stream, notifies the user, and sends a recovery steer message
3. **`turn_end`** — Cleans up old turn tracking data

## Recovery Message

When a loop is detected, the following steer message is sent to the model:

> A repetition loop was detected in your last response (the character "X" repeated N times consecutively). Please stop repeating and attempt to resume or complete the task you were working on.

This gives the model context about what went wrong and a chance to recover gracefully.

## License

MIT
