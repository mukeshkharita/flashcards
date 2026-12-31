# B1 Wortschatz

German B1 vocabulary, plus the A1–A2 basics, as flashcards, for preparing the telc Deutsch B1 exam. Every entry has the English
meaning, an example sentence with translation, and a context note. Nouns have their article and plural,
verbs their principal forms.

- **Flashcards**: German or English first, with spaced repetition saved in the browser
- **der die das**: article practice
- **Word list**: searchable, by topic

It can be installed as an app and works offline after the first visit.

Plain HTML, CSS and JavaScript, hosted with GitHub Pages.

## Add or fix words

Edit the files in `data/`, one word per line. Files starting with `a` hold the A1–A2 basics, numbered files hold B1:

    German | forms | English | example | example in English | context

(written without spaces around the bars), then run `node build.js` to check the entries and regenerate `vocab.js`.
Use `-` when there are no forms, and `no plural` or `plural only` for nouns.

Independent study aid, not affiliated with telc. The word selection and sentences are not the official telc list.
