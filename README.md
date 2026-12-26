# Voiceshelf

**Press play on any book.**

Voiceshelf turns a book into a full-cast audiobook. Every character gets their own voice and a little book with a face, and they walk on stage as the story meets them.

**[Try it](https://tryvoiceshelf.vercel.app)** · **[Watch the demo](https://youtu.be/AdbFnWbrOJo)** (48 seconds)

[![Watch the Voiceshelf demo](docs/demo.jpg)](https://youtu.be/AdbFnWbrOJo)

## Why

Many of us want to read more, but stop halfway. We are tired or busy, or the book is in a language we don't read easily. Most audiobooks use one voice for everyone, so it's hard to follow who is talking.

Voiceshelf plays a book like a small stage play, in a language you like to listen to.

## Try it in one minute

1. Open [tryvoiceshelf.vercel.app](https://tryvoiceshelf.vercel.app) and press **Hear a sample**. You don't need a key.
2. Change the language to Hindi or Telugu while it plays.
3. To hear your own book, press **Add your book**, choose a file and paste a [Sarvam API key](https://indus.sarvam.ai).

| Your own book | The sample in Telugu |
|---|---|
| ![A story playing, with three characters on a shelf](docs/your-book.jpg) | ![The sample story playing in Telugu](docs/telugu.jpg) |

## How Sarvam is used

Sarvam does the main work: it understands the story and speaks it.

| Product | What it does | Where |
|---|---|---|
| **Sarvam 105B** | Reads each scene, finds who says every line and guesses each character's age and tone. It also translates the book when you listen in another language. | [`app/api/narrate/route.ts`](app/api/narrate/route.ts) |
| **Bulbul v4 Flash** | Speaks every line, with a different voice for the narrator and each main character. | [`lib/sarvam.ts`](lib/sarvam.ts) |

```mermaid
flowchart LR
    A[Your book] --> B[Split into scenes]
    B --> C[Sarvam 105B<br/>asked 3 times]
    C --> D[Majority vote<br/>and story rules]
    D --> E[Pick a voice<br/>for each character]
    E --> F[Bulbul<br/>speaks each line]
    F --> G[Player and shelf]
```

**What makes it sound like a play**

- **Finding the speaker.** 105B answers in a strict format, three times at once, and the app keeps what most answers agree on. On a 112-line test story, it found the right speaker for about 94 to 96% of the lines.
- **A quiet narrator.** The narrator skips "said Mira", because you can already hear Mira.
- **Acting the words.** Whispers are softer and shouts are louder. A sentence split by "she said" is spoken in one breath.
- **Using few credits.** The app prepares about three minutes ahead, never the whole book at once. Saved audio plays again for free.

## What works today

| Feature | Status |
|---|---|
| Free sample in English, Hindi and Telugu | Works |
| Your own PDF, EPUB, DOCX or TXT with a full cast | Works |
| Books and progress saved on your device | Works |
| Pause and ask, without spoilers | The screen is ready with sample answers. Real answers are next |
| Asking by voice with Saaras | Planned |
| Scanned books with Document AI | Planned |
| Eight more Indian languages | Planned |

## Run it yourself

You need [Git](https://git-scm.com) and [Bun](https://bun.sh).

```bash
git clone https://github.com/Shivraj-K09/Voiceshelf.git
cd Voiceshelf
bun install
bun dev
```

Open [http://localhost:3000](http://localhost:3000). No setup is needed: you paste your Sarvam key in the app when you add a book.

Run the checks:

```bash
bun test scripts
bun run lint
bun run build
```

<details>
<summary>Record the sample voices again</summary>

The sample's voices are saved in `public/audio`. To record them again, create `.env.local` with your key:

```bash
SARVAM_API_KEY=your-key
```

Then choose a language (`en`, `hi` or `te`) and, if you like, a line number:

```bash
bun scripts/make-sample-voices.ts hi 3
```

</details>

## Where things are

| Path | What it holds |
|---|---|
| [`lib/scene.ts`](lib/scene.ts) | The story rules: who is speaking, who is on the shelf, what the narrator skips |
| [`lib/casting.ts`](lib/casting.ts) | Matching voices to characters |
| [`lib/narration.ts`](lib/narration.ts) | Reading files and preparing audio |
| [`lib/storage.ts`](lib/storage.ts) | Saving books on the device |
| [`components/stage.tsx`](components/stage.tsx) | The shelf and its characters |
| [`scripts/`](scripts) | Tests, and the sample voice recorder |

## Privacy

- Your Sarvam key stays in the tab's memory and is gone when you close it. It passes through the app's server to Sarvam and is never saved.
- Your books are saved only in your browser. The text of a scene is sent to Sarvam to prepare its audio.
- There is no account and no database.

## Good to know

- Every voice is AI, not a real person.
- 105B can still give a line to the wrong character, mostly in long chats without names.
- Only add books you have the right to use.

## Built with

[Next.js](https://nextjs.org), [React](https://react.dev), [TypeScript](https://www.typescriptlang.org), [Tailwind CSS](https://tailwindcss.com), [shadcn/ui](https://ui.shadcn.com), [Motion](https://motion.dev) and [Sarvam AI](https://www.sarvam.ai).

---

Made for the [Sarvam Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon) 2026, in the **Read More Books** track.
