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

## Present

Write or select a script, adjust speed and size, then choose **Start presenting**. Play or pause with Space, adjust speed with the up/down arrows, restart with R, and close with Escape. Text can be mirrored for a physical teleprompter.

The optional **Word guide** highlights words near a reading line as the script scrolls. Its position is an estimate based on scrolling, not speech recognition.

Choose **Always on top** in the presenter to open a Document Picture-in-Picture window over other apps. This requires a supported, up-to-date Chrome or Edge browser and must be opened by clicking the button. Other browsers can use the regular presenter, but it is not always on top. Availability can also depend on browser or organization settings.

## Import files

**Import file** reads PDFs, Word `.docx` files, UTF-8 `.txt` files, and Markdown (`.md` or `.markdown`) on your device into a new editable, locally saved script. Markdown is imported as plain text, including its formatting characters. Older Word `.doc` files must first be saved as `.docx`.

Password-protected PDFs and Word documents must first be unlocked. Scanned or image-only PDFs require OCR before import; this app does not perform OCR. PDF and Word layouts may affect extracted text order and line breaks; formatting and images are not imported.
