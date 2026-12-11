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
