# Previs Studio

Block out a 3D set in the browser, stage mannequin figures and props, frame shots with real focal lengths, and arrange them into a storyboard you can play and export as one video.

Inspired by https://shotofthedead.com

Built with [oss.new](https://oss.new) for [EveryApp](https://github.com/every-app/every-app).

## Features

- Create, rename and delete projects, each with locations started from a sample set or an empty floor and built from boxes, walls and floors.
- Place figures and props, move, rotate and group them, pick a base pose and adjust each joint, with undo and redo.
- Choose a lens in mm, move the camera with mouse and WASD/QE, Save Shot to the Cut List, and jump to the reverse angle of two figures.
- Set Start, Middle and End points for the camera and each figure or prop, preview or rehearse, and record takes to add or swap into the Cut List.
- Reorder, include or exclude, time, mark and annotate cuts on a board, play them with timecode, and export all, active or marked cuts as one video.
- Download a PNG of any cut or the current view with a framing sheet and an editable prompt hint.
- Let an AI assistant list your locations and propose new or revised sets, which you review and then save or discard.
- Save blocks as My Parts and poses as My Poses and reuse them in any of your scenes.

Left out: accounts and sign-in, which your Gateway handles; billing and plan limits; the bundled AI handoff export; importing GLB and scanned locations; storage in a local folder; roadmap items; translations and help chat.

## Setup

- Install: `pnpm install`
- Run locally: `pnpm dev`
- Test: `pnpm test` (unit and tool tests); the release checks are in `checks/`.
- Deploy: `pnpm run deploy` from a machine signed in to your Gateway.

The app needs no secrets or settings. Data lives in the app's own D1 database. AI clients reach the tools through your Gateway's `/mcp`.

## Limitations

- Video export records in real time in the browser and produces WebM; it takes as long as the cuts play.
- The 3D view needs a browser with WebGL.
- Projects, cuts and the library are private to each member; there is no sharing between members.
