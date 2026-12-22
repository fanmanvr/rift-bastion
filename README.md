# Fanman VR — Tower Watch

A Meta Quest only, first-person three.js tower-defense game. Play as Fanman VR on the North Watchtower with a physical bow and a road full of raiders.

## Play

- Meta Quest: <https://fanmanvr.github.io/rift-bastion/>. Open it in Quest Browser and press **Enter VR**. Desktop play is disabled.
- Local Quest iteration: open `http://<your-computer-LAN-IP>:5173/` in Quest Browser while the server is running. Both devices must share a network, and Quest Browser may require HTTPS for immersive VR; use the Pages link if local WebXR is blocked.

## Controls

- Left controller stick: move around the tower roof.
- Left hand: hold and aim the bow.
- Right grip: take an arrow from your back quiver, pull your hand back, then release to shoot. A longer draw increases impact.
- Point at the wall armory and press the right trigger. Use its left button to upgrade your bow between raids and its right button to start the next wave.

On Windows, run `./serve.ps1` in PowerShell to start the local server. The browser loads three.js r188 from jsDelivr.
