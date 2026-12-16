# Brodzlet

Don't get Brodrecht'd. A free flashcard site for Dr. Brodrecht's Constitution review.

## Put it on GitHub Pages

1. Create a new public repository named `brodzlet`.
2. Upload everything in this folder (keep the `sets` folder), or push it with git:
   ```
   git init
   git add .
   git commit -m "Brodzlet prototype"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/brodzlet.git
   git push -u origin main
   ```
3. In the repo, go to **Settings → Pages**. Under "Build and deployment", pick **Deploy from a branch**, branch **main**, folder **/ (root)**, and save.
4. After a minute or two the site is live at `https://YOUR-USERNAME.github.io/brodzlet/`.

You can also just double-click `index.html` to try it on your computer.

## Files

- `index.html`: the page
- `style.css`: the look
- `app.js`: decks, flipping, shuffle, stars, keyboard and swipe
- `intro.js`: the title sequence
- `brod.js`: Dr. Brod and his lines
- `sound.js`: sound effects and the title drone (made in code, no audio files)
- `battle.js`, `battle.css`: Battle mode (Duel and Battle Royale)
- `net.js`: battle networking through Supabase Realtime (broadcast channels, no tables)
- `supabase-config.js`: the Supabase project URL and publishable key (public by design; never put the secret key here)

## Battle mode

Click ⚔ Battle. The host picks Duel (2 players, one random set) or Battle Royale (10 sets, each from a
different random category) and gets a 4-letter room code. Friends open the site, click ⚔ Battle and type the code,
or use the host's invite link. The host's browser runs the room, so the host must keep that tab open.

Scoring per set of 5 (40 seconds): 200 for a first-try answer, 100 on the second try, 0 after two misses,
times a speed bonus from x1.0 (instant) to x0.5 (all 40 seconds). Each wrong answer locks you out for 3 seconds.
Scores are reported by each player's browser, so it is an honor system.

To test on one computer without Supabase, open the site with `?local` at the end of the address
(for example `index.html?local`) in two tabs: the tabs talk to each other directly.

Free Supabase projects pause after about a week without use. If battles won't connect after a break,
open the Supabase dashboard and restore the project.
- `assets/`: the portrait and Dr. Brod images
- `sets/constitution.js`: all 356 cards, with multiple-choice options

Stars are saved in each person's browser, by card `id`. Don't change a card's `id`, or people lose their star on it.

## Editing cards

Open `sets/constitution.js`. Each card looks like this:

```
{"id": "c50", "n": 28, "cat": "The Senate", "q": "What are the requirements to serve as a Senator?", "a": "30 years old, 9 years a citizen, and an inhabitant of the state.", "note": "Q72 repeats this; merged."}
```

- `n`: the question number on the review guide
- `cat`: the category; each category becomes its own deck automatically
- `q` / `a`: question and answer
- `note`: optional, shown highlighted on the back of the card
- `mc`: multiple-choice options for the upcoming test mode: `r` is the right answer, `w` the wrong ones

Commit and push, and the site updates within a minute or two.
