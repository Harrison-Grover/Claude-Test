# Fish Escape!

A 2D aquarium game for kids. Pick a fish, dodge the sharks and barracudas, and hide in the
seaweed to stay safe.

## Play

Download **`fish-escape.html`** and double-click it. It opens in any web browser, works offline,
and needs nothing installed. (The whole game is inside that one file.)

- **Pick your fish:** click or tap any fish on the start screen (or press Space for a random one).
- **Swim:** arrow keys / WASD, or hold your finger or mouse where you want to go.
- **Hide:** swim into seaweed or coral. Predators can't see or catch you there, and you slowly heal.
  Rocks block their view too, and they can't see behind themselves.
- **Watch for the red !** above a predator: it means it's chasing you.
- **Score:** 1 point per second survived, +10 for each food flake you eat.
- **Easy / Normal:** Easy is for younger kids; Normal needs you to hide.
- **Keys:** P / Esc = pause, M = mute, 1 / 2 = Easy / Normal (on the start screen).

## Development

The source is `index.html`, `style.css` and `js/`. Open `index.html` to run it while developing,
then run `tools/build.sh` (Git Bash) to rebuild `fish-escape.html`. Tests: `tools/run-tests.sh`.
See `CLAUDE.md` for details.
