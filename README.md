# Rift Bastion

A tiny three.js tower defense game designed for desktop and Meta Quest Browser.

## Play online

Open <https://fanmanvr.github.io/rift-bastion/> in a desktop browser or in Meta Quest Browser.

## Play locally

On Windows, run `./serve.ps1` from PowerShell, then open <http://localhost:5173>.
The page loads three.js r188 from jsDelivr, so the computer needs an internet connection.

For Meta Quest, open the secure GitHub Pages link after deployment. WebXR needs a
secure page; a regular `http://192.168...` address usually cannot start immersive VR.
Desktop localhost is treated as secure by the browser, but the headset's own
`localhost` is the headset itself.

## Controls

- Choose a tower card, then tap/click an empty tile beside the road to build.
- Select one of your towers to upgrade it or sell it back for credits.
- Launch a wave when you're ready. Towers aim and fire automatically.
- In Quest, use either controller's ray and trigger to select shop cards and tiles.
- Press `V` to enter VR from a desktop browser, or use the Enter VR button.

No build step is required. `serve.ps1` starts a small static server on port 5173.
