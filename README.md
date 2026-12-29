# Voiceshelf

**Every book has a cast. Hear yours.**

Voiceshelf turns a book into a full-cast audiobook. Every character gets their own voice, and the words light up as they are spoken.

**[Try it](https://tryvoiceshelf.vercel.app)** · **[Watch the demo](https://youtu.be/AdbFnWbrOJo)** (48 seconds)

[![Watch the Voiceshelf demo](docs/demo.jpg)](https://youtu.be/AdbFnWbrOJo)

## Why

Many of us want to read more, but stop halfway. We are tired or busy, or the book is in a language we don't read easily. Most audiobooks use one voice for everyone, so it's hard to follow who is talking.

Voiceshelf plays a book like a small stage play, in a language you like to listen to.

## Try it in one minute

1. Open [tryvoiceshelf.vercel.app](https://tryvoiceshelf.vercel.app) and press play. The Jungle Book plays right on the page, and you don't need a key.
2. Press a language to hear the same line in it. Try Hindi, Tamil or Bengali.
3. To hear your own book, press **Add your book**, choose a file and paste a [Sarvam API key](https://indus.sarvam.ai).

| The player                                                              | My books                                        |
| ----------------------------------------------------------------------- | ----------------------------------------------- |
| ![The Jungle Book playing, with the words lighting up](docs/player.jpg) | ![Books standing on a shelf](docs/my-books.jpg) |

## How Sarvam is used

Sarvam does the main work: it understands the story and speaks it.

| Product              | What it does                                                                                                                                                                                                      | Where                                                                                            |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| **Sarvam 105B**      | Reads each scene, finds who says every line and guesses each character's age and tone. It also translates the book when you listen in another language.                                                           | [`app/api/narrate/route.ts`](app/api/narrate/route.ts)                                           |
| **Sarvam Prism**     | Checks who says each line when a book is read line by line. It picks a person and says how sure it is, and the app uses the answer only when it is 90% sure or more.                                              | [`app/api/narrate/route.ts`](app/api/narrate/route.ts)                                           |
| **Token Factory**    | DeepSeek V4.1 Flash writes each scene again as a radio play, so people talk to each other and the narrator stays almost silent. If a scene fails our checks, the app makes it line by line with 105B and Prism.   | [`app/api/narrate/route.ts`](app/api/narrate/route.ts), [`lib/play/drama.ts`](lib/play/drama.ts) |
| **Document AI**      | Reads books that are only pictures: scanned PDFs, or photos of the pages. The app removes page numbers and running titles, and joins sentences that continue on the next page. Files with real text never use it. |
| **Saaras**           | Writes down a question you ask by voice while you listen.                                                                                                                                                         |
| **Sarvam Translate** | Tap a line while you listen and read it in another of the 11 languages. It knows if a man or a woman is speaking, because many languages say things differently.                                                  |
| **Bulbul**           | Speaks every line. Plays use the style voices of v4 Flash, chosen by what each person is like: a suspense voice for somebody dangerous, a stories voice for a loving mother. "Read every word" uses v3.           | [`lib/voices/sarvam.ts`](lib/voices/sarvam.ts)                                                   |

```mermaid
flowchart LR
    A[Your book] --> B[Split into scenes]
    B --> C[Sarvam 105B<br/>asked 3 times]
    C --> P[Sarvam Prism<br/>who is speaking?]
    P --> D[Majority vote<br/>and story rules]
    D --> E[Pick a voice<br/>for each character]
    E --> F[Bulbul<br/>speaks each line]
    F --> G[Player and shelf]
```

**From a long book to a 30-minute play**

A film does not show every page, and neither does Voiceshelf. A book file also holds pages nobody wants to hear, such as the licence, the contents and the index. So Sarvam 105B first finds where the story starts and ends, in any language. If it is not sure, nothing is cut. Then it reads the whole book, all parts at the same time. It notes who the people are, how old they are and how they talk, and how much each scene matters. A story editor then chooses the scenes that tell the main story from beginning to end, and the narrator bridges the gaps. You hear the first 3 minutes for about ₹6 to ₹10, and then decide. A full 30-minute play costs about ₹60. Reading every word of a 1,000-page book aloud would cost about ₹5,000.

**What makes it sound like a play**

- **Written for actors.** The voice only gets words, so the feeling has to be in the words. Each scene is written again as real talk: full sentences, people who want something from each other, and almost no narrator. The voice cannot tell a happy "!" from a shocked one, so a line must show its feeling even without the marks.
- **Music that follows the story.** DeepSeek plans where music comes and goes, and picks one of 617 pieces by feeling, speed and instruments. More than half of a scene has no music, it leaves slowly under the next words, and a book never plays the same piece twice. You can turn it off.
- **Room to breathe.** The voice hurries over full stops, so the player finds each one in the sound and gives it a real pause. No words are changed.
- **A voice for each kind of person.** The app picks voices by character, and keeps them far apart in height, so you can tell people apart with closed eyes. It never bends a voice to show a feeling, because that sounded robotic in our listening tests. Children get a light grown-up voice, as in most audiobooks, because a cartoon voice is tiring after ten minutes.

When you choose to hear every word, or a scene could not be written as a play, the app works line by line:

- **Finding the speaker.** 105B answers in a strict format, three times at once, and the app keeps what most answers agree on. On a 112-line test story, it found the right speaker for about 94 to 96% of the lines. Then Sarvam Prism checks every line. In our test on _The Jungle Book_, all 85 answers it was at least 90% sure of were right.
- **A quiet narrator.** The narrator skips "said Mira", because you can already hear Mira.
- **Pauses that mean something.** People answer in about a fifth of a second, so characters do too. Someone who hides, refuses or is hurt waits longer. Anger answers at once. Two long pauses never follow each other.
- **Feelings in the voice.** Joy and fear are quicker and higher, sadness is slower, softer and lower, and a whisper stays a whisper. The changes are small, so each character still sounds like the same person.
- **Using few credits.** Nearly all the cost is the voices, so the app thinks a lot and speaks little. It prepares about one minute ahead and stops to ask before it spends more. Saved audio plays again for free.

## What works today

| Feature                                          | Status                                                          |
| ------------------------------------------------ | --------------------------------------------------------------- |
| English and 10 Indian languages                  | Works                                                           |
| Your own PDF, EPUB, DOCX or TXT with a full cast | Works                                                           |
| Books and progress saved on your device          | Works                                                           |
| Pause and ask, without spoilers                  | Working with your key. It answers only from what you have heard |
| Asking by voice with Saaras                      | Built, still being tested                                       |
| Scanned books with Document AI                   | Works, also with photos of the pages                            |
| Tap a line to translate it with Sarvam Translate | Works with your key                                             |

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
bun run test
bun run lint
bun run build
```

## Where things are

```text
app/                 Pages, and one API route that talks to Sarvam
components/
  home/              The landing page
  books/             Add a book, My books, covers
  player/            The player, the voices panel, pause and ask
  shared/            The night scene, logo and page parts used everywhere
  ui/                shadcn/ui
lib/
  languages.ts       Every language the app can play, in one list
  books/             Read a file, cut it into passages, save it on the device
  play/              Turn a book into a play (see below)
  voices/            Sarvam speech, choosing a voice, timing the audio
tests/               One test file for each part of lib/
```

**How a book becomes a play**, in order. All of these are in [`lib/play/`](lib/play).

| Step | File                                  | What it does                                                                                                                        |
| ---- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 0    | `whole-book.ts`                       | Finds where the story starts, reads the whole book, notes the people and the main story, and chooses scenes for the length you pick |
| 1    | `drama.ts`                            | Writes a scene again as a play and checks it. When that works, steps 2 to 6 are skipped                                             |
| 2    | `people.ts`, `speakers.ts`            | Finds who is in the story and who says each line                                                                                    |
| 3    | `memory.ts`, `story-record.ts`        | Remembers what happened, who knows it and what was heard                                                                            |
| 4    | `plan-and-turns.ts`                   | Plans the scene, and lets lines join, split and interrupt                                                                           |
| 5    | `script-reply.ts`, `script-checks.ts` | Reads the written script and checks it against the book                                                                             |
| 6    | `direction.ts`, `narrator.ts`         | Decides how each line sounds and what the narrator reads                                                                            |
|      | `prepare.ts`                          | Runs the steps, saves after each one and makes the audio                                                                            |

## Privacy

- Your Sarvam key stays in the tab's memory and is gone when you close it. It passes through the app's server to Sarvam and is never saved.
- Your books are saved only in your browser. The text of a scene is sent to Sarvam to prepare its audio. If your book is a scan, the pictures of its pages are sent too.
- There is no account and no database.

## Good to know

- Every voice is AI, not a real person.
- All music is by [Kevin MacLeod](https://incompetech.com), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The player shows his name and the piece. We play shortened parts of his pieces.
- 105B can still give a line to the wrong character, mostly in long chats without names.
- Only add books you have the right to use.

## Built with

[Next.js](https://nextjs.org), [React](https://react.dev), [TypeScript](https://www.typescriptlang.org), [Tailwind CSS](https://tailwindcss.com), [shadcn/ui](https://ui.shadcn.com), [Motion](https://motion.dev) and [Sarvam AI](https://www.sarvam.ai).

---

Made for the [Sarvam Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon) 2026, in the **Read More Books** track.
