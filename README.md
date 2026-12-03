# On Cue

A local-first teleprompter for calls and town halls. Scripts and settings are stored in this browser's local storage on this device; they are not sent to a server. Clearing browser site data removes them.

## Run

Install Node.js, then in this folder run:

```powershell
npm install
npm start
```

Open http://127.0.0.1:4173. Keep the terminal open while using the app. A different port can be selected with `$env:PORT=4174` before `npm start`.

Run `npm run build` to generate the static site in `dist`. The included GitHub Actions workflow publishes it to GitHub Pages on pushes to `main`. Scripts saved on the local preview and on the published site are separate because browser storage is scoped to each origin.

## Script library

Drag a script's grip onto another script to move it to that position, using a mouse, pen, or touch. With a keyboard, focus the grip and use the arrow keys to move it one position at a time. The order is saved locally and included in library backups. Use the delete button on any script, or **Delete script** in the editor for the selected script. Deletion requires confirmation; deleting the last script creates a blank one. If saving fails, the deletion or reorder is not applied. Backups made before deletion remain unchanged.

## Workspace theme

Choose **Light**, **Dark**, or **System** under **Workspace theme**. Light is the default; System follows your device's appearance and updates when it changes. The choice is saved locally with your scripts and is separate from the presenter's reading contrast and text size. If browser storage is unavailable, the choice applies for the current session but cannot be saved.

## Present

Write or select a script, adjust speed and size, then choose **Start presenting**. Play or pause with Space, adjust speed with the up/down arrows, restart with R, and close with Escape. Text can be mirrored for a physical teleprompter.

Speed, size, and width sliders show their current numeric values beside the controls, including under **More controls** on phones and in the always-on-top window. Speed is measured in pixels per second (px/sec); text size and maximum reading width are measured in pixels (px). Values update immediately with slider or keyboard changes and stay synchronized with the workspace settings.

Add section cues with Markdown ATX headings such as `# Introduction` or `## Next topic` (one to six `#` characters followed by a space). The editor and saved script retain the original text; the preview and presenter show the heading text without its Markdown markers. **Previous cue** and **Next cue** jump to headings at the reading line; scripts without headings disable these controls. The word guide follows the selected section. Before the first cue, Next goes to the first; at either end, navigation stops.

Left and right arrows navigate to the previous and next cue by default. Under **Clicker keys** in the presenter (under **More controls** on small screens), choose a cue control and press a key on the clicker or keyboard to assign it. Bindings are saved locally; Escape cancels an assignment. The two bindings must differ and cannot use Space, up/down arrows, R, Escape, Tab, or Enter, which remain available for playback, speed, restart, closing, and keyboard navigation. Assignments use the browser's physical key code, without modifiers; the presenter window must have focus and text fields must not be active. A Bluetooth presenter must pair with the device and send standard keyboard events to the browser. Some clickers send unsupported keys, modifier combinations, or system shortcuts that the browser cannot intercept; those cannot be configured here. Test the actual clicker in the browser before presenting.

While playback is running, the app requests a Screen Wake Lock to reduce display sleep and releases it on pause, end, or close. This requires browser support, a secure context (HTTPS or localhost), and a visible page; operating system power settings, low battery, or browser policies can still release or deny the lock. The app attempts to reacquire it when the page becomes visible again. An unavailable or failed lock is reported in the presenter without stopping playback; adjust the device's display settings if needed. For always-on-top, the lock belongs to the original page, so it cannot be held while that page is hidden.

Use **Reading width** to adjust the maximum line width from 400 to 1400 pixels (1000 by default), and **Reading contrast** to choose the standard or high-contrast reading surface. The preview approximates the width at its smaller scale; the presenter fits the available window when it is narrower than the selected width. Both settings can also be changed while presenting, including in the always-on-top window, and are saved locally with your scripts. The presenter keeps the current reading line as stable as possible when text reflows.

The optional **Word guide** highlights words near a reading line as the script scrolls. Its position is an estimate based on scrolling, not speech recognition.

The presenter timer starts in elapsed mode at zero. By default, it starts and pauses with script playback, including when scrolling reaches the end. Select **Control timer independently of playback** to show separate **Start timer**, **Pause timer**, and **Resume timer** controls; switching to independent mode preserves its current state. Switching back matches the timer to the current playback state.

**Reset to zero** resets elapsed time. Under **Timer settings**, enter a nonzero countdown in hours (0–9999), minutes, and seconds (each 0–59), then choose **Set countdown**; **Use elapsed** switches back. Resetting or changing timer type starts the timer immediately if it is linked and playback is running; otherwise it stays paused. In countdown mode, **Reset to duration** restores the configured duration. When time runs out, the timer stops at zero and displays **Time is up** until reset or a different mode is selected; scrolling continues unchanged and no sound plays.

Choose **Always on top** in the presenter to open a Document Picture-in-Picture window over other apps. This requires a supported, up-to-date Chrome or Edge browser and must be opened by clicking the button. Other browsers can use the regular presenter, but it is not always on top. Availability can also depend on browser or organization settings.

The timer, its control mode, and playback state carry over to the always-on-top window, and the timer accounts for time spent in the background. Closing either presenter ends the timer session; reopening starts a fresh elapsed timer at zero.

To check window transitions, start playback and a countdown, wait a few seconds, then choose **Always on top**: playback and the countdown should continue. Repeat with playback paused and verify the timer stays paused; also check independent mode. Close and reopen the presenter to confirm a fresh elapsed timer. On a browser without Document Picture-in-Picture, select **Always on top unavailable** and check that its explanation appears while the timer keeps working.

To check reading settings, select a narrow width and high contrast, reload, and confirm the preview and presenter retain both settings. With Word guide enabled, scroll into a long script and change width and size, resize the window, and open **Always on top**: the reading line should stay near the same words and the highlight should follow the reflow. Repeat with mirror and automatic scrolling enabled. At a 320-pixel viewport and in a small always-on-top window, use Tab and the arrow keys to reach and change the controls, and check that the reading surface and controls do not clip horizontally. For each contrast preset, inspect the rendered text, control, focus, guide, and highlight colors using the browser's accessibility contrast checker (including the preview text opacity).

## Using a phone

The script library scrolls sideways on a phone. In the presenter, cue navigation, **Play**, **Restart**, and **More controls** stay visible; open **More controls** for speed, size, width, contrast, mirror, word guide, and clicker keys. Scroll the controls or timer panel if they do not fit, and drag the script itself to move through it. Always on top is optional and requires Document Picture-in-Picture, which may be unavailable in mobile browsers.

For a device check, open the app in Safari on iOS and in Chrome on Android. On each, create and edit a script with a long title and an unbroken word, select another script, import a text file, and check the preview and settings in portrait and landscape. With the keyboard open, scroll to the active editor field. Start presenting, play and pause, restart, drag the script, and use every control under **More controls**. Enable the word guide, rotate while paused and while playing, and check that the highlighted line remains aligned, playback does not reset, and controls remain reachable as browser chrome appears or disappears. Check the timer settings with the keyboard open, and verify safe-area spacing on a device with a cutout. Also tab through controls with a keyboard if available.

## Import files

**Import file** reads PDFs, Word `.docx` files, UTF-8 `.txt` files, and Markdown (`.md` or `.markdown`) on your device into a new editable, locally saved script. Markdown is imported as plain text, including its formatting characters. Older Word `.doc` files must first be saved as `.docx`.

Password-protected PDFs and Word documents must first be unlocked. Scanned or image-only PDFs require OCR before import; this app does not perform OCR. PDF and Word layouts may affect extracted text order and line breaks; formatting and images are not imported.

## Export and restore

Choose **Download current script (.txt)** for the selected script's UTF-8 text, or **Download library backup (.json)** for a versioned backup of every script's title and body. Settings, selection, and script IDs are not included. Downloads are not encrypted by the app. Make backups yourself and save them somewhere safe outside browser site data; they are not automatic.

To move a library to another device or origin, copy the backup there, open On Cue, and choose **Restore library backup**. Restoration adds scripts in backup order with new IDs without replacing existing scripts or changing the selection. Restoring the same backup again adds duplicates. Invalid, unreadable, unsupported, or oversized files (over 50 MiB) are rejected without changing the library. If browser storage is unavailable or full, free space or enable storage and try again; a restore is not applied unless it can be saved. Both export and restore process files on the device and do not upload script content.
