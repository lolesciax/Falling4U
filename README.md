# fallingforyou

A 48-second interactive browser film. A late-night coding session turns into a question that you can answer. Click, tap, or press a key to begin.

## Run locally

Use Node.js 20.19+ or 22.12+.

    npm ci
    npm run dev
    npm test
    npm run build
    npm run preview

The production build is static in `dist/`. It can be served from a site root or a subdirectory. The demo runs in silence with original dialogue.

## Playback and recording

Move the pointer or tap the scene to reveal playback controls. The slider seeks through the film. Arrow keys on the slider seek in two-second steps. Space plays or pauses when focus is outside the controls. Press F for fullscreen or R to toggle recording mode. Open the site with `?record=1` to start with the controls hidden in landscape or portrait. At the final prompt, choose either button or press Y or N. Enter selects the default No when focus is outside the controls.

The film respects the system’s reduced-motion setting. Completed statements and the final prompt are announced for screen readers.

## Add your audio

Open **Playback options → Open local audio** to choose a file from your device. Run the film again after the file loads. The file stays in the browser for that session. To use a fixed local soundtrack, place your authorized copy at `public/audio/fallingforyou.mp3` and restart Vite or rebuild. You can name a different file using `timeline.audio.file`, with a path relative to `public/` such as `audio/my-track.ogg`. Files inside `public/audio/` are ignored by Git and copied into a production build.

The default cues are timed to 0:36.63–1:24.63 of the supplied recording. The heart reveal lands at 1:08.14 as the bass comes in, and the terminal transition starts at 1:19.43. If you use a different recording or section, set `audio.offset` to the start time and retime the cues for that recording. `audio.duration` sets the length of the excerpt. Visual cues are measured from the start of that excerpt, so an offset of 12 and a cue at 5 puts the cue at 17 seconds in the file. `audio.fadeIn` and `audio.fadeOut` control the volume ramps in seconds. Playback of a shorter segment hands back to the silent clock so the finale can still finish.

## Set the words and timings

Edit `src/data/content.json` to personalize the terminal or the typing script, and `src/data/timeline.json` to retime the shots. To try a cue sheet without changing the project, choose **Playback options → Open cue sheet**, select a JSON file, and run the film again. For example

    {
      "content": {
        "question": "Can I make you another cup of tea? [y/N]",
        "yes": "I’ll put the kettle on.",
        "no": "All right. Get some rest."
      },
      "timeline": {
        "audio": { "offset": 12, "duration": 48 }
      },
      "cues": [
        { "at": 4.8, "duration": 2.7, "text": "const kettle = 'still warm';", "emphasis": ["warm"] },
        { "at": 9.5, "duration": 3.0, "text": "await askOneMoreThing();" }
      ]
    }

Each cue types one display line. Supply indentation as leading spaces. The `emphasis` array is optional and identifies tokens to light up. For text you provide, use a quoted string or a comment in `text` to give it that token’s color. All cue text is rendered as text. Cues must be chronological with no overlap and must finish before `finale.start`. Omit any top-level field to use the demo’s value.

`timeline.shots` holds the camera and lighting keyframes. Fields include `at`, `zoom`, `x` and `y` (fractions of the viewport), `tilt` (degrees), and the 0–1 values `scene`, `keys`, `light`, `hearts`, `fringe`, and `terminal`. Supply complete frames in time order, beginning at zero. `timeline.heartBursts` adds a group of hearts at a specific moment using `at` and `count`. `timeline.finale` determines when the terminal appears, when the question types, and when the choices unlock. Changing the overall `timeline.duration` may require retiming these cues.

## Architecture

- `src/engine/timeline.js` validates cue sheets, compiles the character events, and samples typing and camera states at any timestamp.
- `src/engine/playback.js` uses the media element’s playhead when audio is active and a monotonic clock in silence.
- `src/components/` contains the fictional editor and virtual keyboard. Both derive their visuals from the same character events.
- `src/engine/camera.js` frames the editor with CSS transforms. `particles.js` draws timestamped hearts on a single canvas.
- `src/main.js` coordinates rendering, controls, and the interactive finale in one animation loop.

JetBrains Mono is distributed through Fontsource under the SIL Open Font License.
