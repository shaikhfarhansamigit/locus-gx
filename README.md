# Locus GX

Browser graphing calculator with a home screen, function plots, table, lists, and a keypad you can drive with the mouse or keyboard.

## Run

Needs a local static server (ES modules). From this folder:

```bash
python3 -m http.server 8080
```

Or `npm start`. Then open [http://localhost:8080](http://localhost:8080).

## Use

Click the calculator so it has focus, then type on the keypad or your keyboard.

| Input | Action |
| --- | --- |
| Tab | Shift |
| F1–F4 | Plot, graph, table, setup |
| Letters / digits | Entry (alpha for letters) |
| Arrow keys | Move around menus and the graph |

**Clear memory** in the chrome wipes RAM. **− / +** zoom the calculator on the page.

## What’s in here

- Home screen expressions, store/recall, Ans
- Up to 10 functions (`f1`–`f10`), graph, trace, window, view
- Table of values
- Lists, scatter / fit / trend plots
- Stats, regression, and a small catalog of math functions
- Simple programs

## Layout

```
index.html      page shell
css/app.css     calculator chrome and LCD
js/app.js       zoom, keypad wiring
js/keys.js      key map
js/os.js        screens and menus
js/engine.js    parser and math
assets/         favicon
```
