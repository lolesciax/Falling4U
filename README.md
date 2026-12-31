# fallingforyou

A lyric-driven browser film. The 48-second soundtrack excerpt drives the typing, keyboard, and camera. The interactive terminal follows the last vocal cue. Click, tap, or press a key to begin.

## Run locally

Use Node.js 20.19+ or 22.12+.

    npm ci
    npm run dev
    npm test
    npm run build
    npm run preview

The production build is static in `dist/`. It can be served from a site root or a subdirectory. The film can play a timed cue sheet silently when audio is unavailable.

## Playback and recording

Move the pointer or tap the scene to reveal playback controls. The slider seeks through the film. Arrow keys on the slider seek in two-second steps. Space plays or pauses when focus is outside the controls. Press F for fullscreen or R to toggle recording mode. Open the site with `?record=1` to start with the controls hidden in landscape or portrait. At the final prompt, choose either button or press Y or N. Enter selects the default No when focus is outside the controls.

The film respects the system’s reduced-motion setting. Completed statements and the final prompt are announced for screen readers.

## Add your audio

Under **Playback options**, choose **Open full recording** to use the configured offset, or **Open trimmed excerpt** to play from the start of the file. Once its duration and format are validated, run the film again to start playback. The file stays in the browser for that session.

For a fixed local soundtrack, place your authorized copy at `public/audio/fallingforyou.mp3` and restart Vite or rebuild. Set `timeline.audio.mode` to `full` or `excerpt`. To use a different filename, set `timeline.audio.file` to a path relative to `public/`, such as `audio/my-track.ogg`. Files inside `public/audio/` are ignored by Git and copied into a production build.

The default segment runs from 0:36.63 to 1:24.63. The heart reveal lands at 1:08.14, and the terminal transition starts at the end of the recording segment. Set `audio.offset` to the start time in full mode and `audio.duration` to the segment length. Visual cues use seconds relative to the start of the segment. For example, a word at 40.25 seconds in the full recording starts at 3.62 seconds in the excerpt. `audio.fadeIn` and `audio.fadeOut` control the volume ramps. The silent clock continues through the 5.2-second terminal transition.

## Set the words and timings

Place a local lyric sheet at `src/data/lyrics.local.json` and restart Vite or rebuild. Git ignores this file. To try a cue sheet for one session, choose **Playback options → Open cue sheet**, select a JSON file, and run the film again. Use `src/data/content.json` for the terminal messages and `src/data/timeline.json` for scene and playback timing.

    {
      "lyrics": [
        {
          "style": "call",
          "words": [
            { "text": "Alpha", "start": 1.5, "end": 1.9 },
            { "text": "Beta", "start": 2.0, "end": 2.3 }
          ]
        }
      ]
    }

Each phrase takes one display line. Choose `call`, `property`, `operator`, or `underscore` and optionally set `breakAt` to the number of words before the visual separator. Supply one word per entry in vocal order. Word intervals must be nonoverlapping and fit inside the segment. Letter reveals are spaced within each word’s interval, starting at its onset. The timed words also drive the active highlight, key presses, and camera tracking. Previous `cues` sheets with line-level timings can still be imported.

`timeline.shots` holds the camera and lighting keyframes. Fields include `at`, `zoom`, `x` and `y` (fractions of the viewport), `tilt` (degrees), and the 0–1 values `scene`, `keys`, `light`, `hearts`, `fringe`, and `terminal`. Supply complete frames in time order, beginning at zero. `timeline.heartBursts` adds a group of hearts at a specific moment using `at` and `count`. `timeline.finale` determines when the terminal appears, when the question types, and when the choices unlock. Changing the overall `timeline.duration` may require retiming these cues.

## Architecture

- `src/engine/lyrics.js` adds syntax around the original words. `src/engine/timeline.js` validates cue sheets, compiles character events, and samples typing and camera states at any timestamp.
- `src/engine/playback.js` validates the selected audio segment, follows the media element’s playhead during playback, and uses a monotonic clock in silence.
- `src/components/` contains the fictional editor and virtual keyboard. Both derive their visuals from the same character events.
- `src/engine/camera.js` uses measured caret and line positions to frame the editor with CSS transforms. `particles.js` draws timestamped hearts on a single canvas above the scene.
- `src/main.js` coordinates rendering, controls, and the interactive finale in one animation loop.

JetBrains Mono is distributed through Fontsource under the SIL Open Font License.

## Browser checks

    npx playwright install chromium
    npm run test:browser

The suite writes screenshots to `output/playwright/revision/`. It checks the film at three viewport sizes, tests playback controls and both soundtrack modes, and compares the displayed words against the local cue sheet when present.
