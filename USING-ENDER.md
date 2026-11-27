# Using Ender

Everything this build does, and how to get at it.

## Starting him

Double-click **`Start-Ender.bat`** in `C:\Users\enoch\Ender`.

Two windows appear:

- a **black console window** — this is the server. **Leave it open.** Closing it stops Ender.
- **Edge**, showing Ender at `http://localhost:8765`

LM Studio must be running with its local server enabled and a model loaded.

Opening `eyes.html` by double-clicking it will *not* work properly — the face
appears, but the microphone, camera and AI all need the server.

## Talking to him

**Press SPACE once.** The pill at the bottom lights up and stays lit — he is now
listening continuously, and reacts to words he recognises while you are still
speaking. **Press SPACE again to stop.**

Or **type in the box** at the bottom and press Send. Typed messages work exactly
like spoken ones: they reach both his reflexes and the AI.

Press **Escape** or **Stop** to cut off a reply.

## Keys

| Key | Does |
|---|---|
| `SPACE` | Start / stop listening |
| `J` | **JARVIS mode** — the heads-up display |
| `D` | Diagnostics panel (for voice problems) |
| `B` | Blink |
| `9` | Wink |
| `0` | Roll his eyes |
| `1`–`8` | neutral, happy, angry, sad, sleepy, surprised, suspicious, excited |
| `F` | Fullscreen |
| `H` | Hide / show the hint line |

Keys are ignored while you are typing in a box.

## Mouse

- **Move** — his eyes follow your cursor
- **Click** — poke him
- **Click three times fast** — he gets annoyed and rolls his eyes

If the camera is on, his gaze follows **your face** instead whenever the mouse
has been still for a second.

## Games

Say or type any of these:

| Say | Game |
|---|---|
| "rock paper scissors" | He counts down, then waits for your move. Say rock, paper or scissors. His hands are made from his own eyes. Score kept at the top. |
| "staring contest" | He stops blinking and trembles as he struggles. He cracks after 7–17 seconds. With the camera on he sees you blink; without it, say "I blinked" or click. |
| "guess a number" | He picks 1–10. He looks **up** for higher, **down** for lower. |
| "memory game" | He flashes a colour sequence; say the colours back in order. |
| "play a game" | He picks one. |

Say **"stop"** or **"nevermind"** to quit any game.

## Things to say

- "what time is it" — Eastern Time clock
- "turn purple" — also blue, green, red, gold, pink, white. "back to normal" resets.
- "rainbow" — cycles every colour
- "dance", "spin", "wink", "blink"
- "look left / right / up / down / at me"
- "brighter" / "dimmer"
- "tell me a joke", "what's your name", "are you alive", "i love you"
- Moods understand loose phrasing: "cheer up", "stop sulking", "don't be grumpy",
  "you look terrified", "that's hilarious"

Anything he doesn't recognise still gets a reaction, and the AI replies anyway.

## The Connection panel (⚙ top right)

| Setting | What it does |
|---|---|
| LM Studio server | Usually `http://localhost:1234` |
| Connect / refresh models | Reconnect and list models |
| AI model | Pick which model replies |
| Piper voice / speed | His speaking voice |
| Test voice | Check your speakers |
| Clear conversation | Wipes his memory of the chat |
| **Text only** | Replies appear as text, nothing is spoken. Faster. |
| **Camera** | See when you blink, and follow your face |
| **Mirror tracking** | Untick if he looks *away* from you instead of at you |

## The camera

Tick **Camera** in the Connection panel and allow access. First use downloads a
~3 MB face model.

It gives him three things:

- he sees you **blink** — which is what makes the staring contest real
- his eyes **follow your face** around the room
- he notices when you **leave and come back**, and startles when you return

The line under the checkbox is a live readout — *"Watching — eyes open"* — so you
can confirm he sees you.

**Nothing is uploaded.** The model runs inside the page on your machine. Only a
yes/no "they blinked" and a face position reach the rest of the app. Unticking
the box releases the camera properly.

(By contrast, speech transcription *does* go to Microsoft's servers — that is
Edge's speech service, not this app.)

## JARVIS mode — press `J`

A heads-up display wraps around his eyes. Every number on it is real:

- **System** — model, bridge status, voice mode, measured frame rate
- **Sensors** — mic state, camera tracking, whether you are present, live blink score
- **Affect** — current expression, eye colour, reply phase, gaze position
- **Telemetry** — how long the model took to produce the first word, total
  generation, speech synthesis, and the active game

The whole interface takes Ender's colour, so turning him purple turns the HUD
purple too. The alert bar reports genuine conditions: model offline, camera
fault, degraded framerate, staring contest in progress.

## Secret codes

Press `J` for JARVIS mode first — the codes do nothing without it. Then hold
**Alt** and type a three digit code, and enter the passphrase.

| Code | Passphrase | Opens |
|---|---|---|
| `014` | `LETSGOGAMBLING` | Targeting computer — world map, radar sweep, click to strike |
| `555` | `HOLDSTILL` | **Deep scan** — he scans your face and tells you what he thinks |
| `007` | `EYESONLY` | Optical surveillance — your camera as a glowing dot matrix |
| `042` | `DONTPANIC` | Deep field transit — warp starfield |
| `101` | `WHITERABBIT` | Signal cascade — falling glyphs |
| `303` | `LOUDER` | Resonance chamber — he dances |
| `000` | `GOODBYE` | Terminal sequence — a countdown you should probably not start |

Esc leaves any of them.

There is one more. The way in is hidden inside one of the modes above —
watch it long enough and it will show itself. It only appears for about
twenty seconds at a time, so do not blink.

## What the AI knows

He is told, every turn, what his own face is doing: his current expression, who
is visible on camera, which game is running and the score, and the time. He can
also *act* — he can start any of the games himself, show the clock, change his
expression and colour, all by writing hidden tags in his reply.

So "I bet I can outstare you" can actually start a staring contest, and he knows
whether he won it.

## When something is wrong

**Nothing happens when I press space**
- Is the black console window still open?
- Does the address bar say `localhost:8765`, not `file:///`?
- Press `D` for diagnostics and read the top line.
- Windows needs **Settings → Privacy & security → Speech → Online speech
  recognition** turned **ON**. Without it the transcriber returns empty text.

**He looks away from me instead of at me**
- Untick **Mirror tracking**.

**Camera says "No face in view"**
- Lighting, or glare on glasses. Face the camera more directly.

**Replies are slow**
- That is the model, not the app. He starts speaking at the first finished
  sentence rather than waiting for the whole reply. A smaller model, or a
  4096-token context in LM Studio, helps.

**Everything freezes when I switch windows**
- Normal. Browsers pause animation in hidden tabs, so he pauses too and picks up
  where he left off.

**Port in use**
- The server tries 8765 upward. Check the address printed in the console window.

## Changing him

Open `eyes.html` in a text editor. Near the top of the `<script>`:

- `MOODS` — every expression, as plain numbers (squash, corner radius, eyelid, brow angle)
- `PALETTE` — the eye colours
- `VOICE` — his chirps, as frequencies and durations
- `RULES` — every phrase he recognises

`camera.js` has the blink thresholds at the top. `hud.js` has the JARVIS
readouts. The AI's personality and its list of tags live in `server.py`.
