# Ender voice companion

This is an expanded copy of your eyes.html with an LM Studio connection menu and Piper text-to-speech. The original Downloads file is unchanged.

## On this Mac

Run **Start-Ender.command** (or `bash Start-Ender.command` after a GitHub download), then open **http://localhost:8765** in Chrome or Edge. LM Studio must be open with its local server enabled. NVIDIA Nemotron 3 Nano 4B Q4_K_M is installed in LM Studio and selected automatically when available.

1. Open **Connection ⚙** to change the server, model, Piper voice, or speed. Ender automatically connects and prefers Nemotron 4B.
2. Click **Test voice** to check your speakers.
3. Click **PRESS SPACE TO LISTEN**, allow microphone access, and speak. Click again to stop listening. Space toggles listening when you aren't typing or focusing a button.
4. Final speech transcripts go to LM Studio, and replies play using Piper. Listening pauses during inference and playback, then resumes if listening was enabled.
5. **Stop** or **Escape** cancels the current reply and turns off listening. You can also type a message.

Microphone transcription uses Chrome/Edge SpeechRecognition and may send microphone audio to the browser vendor's transcription service. It needs internet on some browsers. LM Studio inference and Piper speech are local. Conversation history stays in page memory and clears when reloaded. Server tokens stay only in page memory; they are not saved.

## On a Windows PC

Copy this entire folder. Install Python 3.13, LM Studio, and Chrome or Edge. Run **Start-Ender.bat**. The first run installs dependencies. Enable LM Studio's local server, download the Nemotron model, then connect through the menu.

LM Studio model setup using its CLI:

```sh
lms get https://huggingface.co/nvidia/NVIDIA-Nemotron-3-Nano-4B-GGUF -y
lms load nvidia-nemotron-3-nano-4b --context-length 4096 --parallel 1 --identifier ender-nemotron-4b -y
lms server start
```

For manual startup, install requirements in a Python 3.13 virtual environment and run `python server.py`. Serve this app through localhost; opening eyes.html as a file does not start the Python voice bridge. The app binds only to 127.0.0.1:8765. The server URL menu can point to another LM Studio server you can reach.

If speech transcription reports a network error, use typed input or check the browser's speech service. If the AI is slow, disable thinking in LM Studio and use a short context. Stop cancels playback immediately; LM Studio may finish a request already received.

## Faster replies and debugging

Ender streams tokens and starts Piper playback when the first complete sentence is ready. It synthesizes subsequent sentences while generation and playback continue. Nemotron uses LM Studio's Responses endpoint with reasoning effort `none`, avoiding hidden thinking delays. Use LM Studio 0.4 or newer. Other models use the chat-completions endpoint.

Final microphone segments are grouped after a short pause. Speech resumed during that pause cancels submission. Listening pauses while Ender replies; Stop/Escape cancels the reply and turns listening off. Captions show what Ender heard and the sentence currently speaking. Eyes change state while thinking and speaking. Changing voice or speed preserves conversation history.

Open **Debug**, then **Run checks** to check the bridge, voice files, and model connection. Timings show first text, first audible playback, generation, synthesis, and total reply delay. **Download report** exports bounded diagnostic events and request IDs; it excludes conversation text, server addresses, and tokens. Clear logs resets diagnostics. These measurements help distinguish slow model generation from speech synthesis or browser playback.

Launchers validate downloaded voice files and repair interrupted downloads. Voice weights are downloaded on first setup and are excluded from Git.

## Tests

After installing requirements, run from this folder:

```sh
python test_server.py
node --test stream.test.cjs voice.test.cjs microphone.test.cjs
```

Tests cover streamed reasoning filtering, sentence ordering, cancellation, connection races, microphone turn batching, and conversation retention. Node is needed only for tests.

## Sources and licenses

- Piper: https://github.com/OHF-Voice/piper1-gpl (GPL-3.0; license included)
- Model: https://huggingface.co/nvidia/NVIDIA-Nemotron-3-Nano-4B-GGUF
- Piper voice: en_US-lessac-medium; see voices/MODEL_CARD for its dataset license.

The app uses the published Piper package. An upstream source checkout is preserved in the workspace's work/piper-source directory. No upstream repository was modified or published.
