# Sequence Game 🃏

The classic Sequence board game in the browser. Play against AI bots or with friends online.

**Built by [Mir Ahmed Malik](https://github.com/MirAhmedMalik)**

## Features
- 1 to 3 AI bots with Easy, Medium and Hard levels
- Online rooms for up to 3 players, joined with a 4-letter code
- Two-Eyed (wild) and One-Eyed (remove) Jacks
- Dead card swap, turn timer display, game log and rematch

## Tech Stack
Node.js, Express, Socket.IO, HTML, CSS, JavaScript

## Run Locally
```bash
git clone https://github.com/MirAhmedMalik/Sequence-Game2.git
cd Sequence-Game2
npm install
npm start
```
Open `http://localhost:3000`

## How to Play

### Step 1: Enter the game
![Splash screen](screenshots/01-splash.png)

### Step 2: Read the quick guide
![How to play](screenshots/02-how-to-play.png)

### Step 3: Enter your name and pick a mode
![Main menu](screenshots/03-menu.png)

### Step 4: The game starts
![Game board](screenshots/04-game-board.png)

### Step 5: Select a card to see where it can go
![Selected card](screenshots/05-select-card.png)

### Step 6: Place your chip and wait for your turn
![After moves](screenshots/06-after-moves.png)

### Playing with friends
Create a room, share the code, then press **Start Game**.

![Multiplayer lobby](screenshots/07-multiplayer-lobby.png)

## Rules
- Make 5 chips in a row to form a Sequence. ★ corners count for everyone.
- With 3 players, 1 Sequence wins. With 2 or 4 players, 2 Sequences win.
