# Languages

The web comes in English and Spanish. The first time it uses the language of the browser, or English if it does not have it. It can be changed in the menu of the home and at the foot of the login page.

The code is written in English. Each other language is a file in `locales/`, with the English text as the key:

```json
{
  "name": "Español",
  "texts": {
    "Living room": "Salón",
    "It does not fit like this: {0}.": "Así no cabe: {0}."
  }
}
```

## Add a language

1. Copy `locales/es.json` with the code of yours: `locales/eu.json`, `locales/fr.json`, `locales/pt-BR.json`.
2. Put the name of the language in `name`, written in that language.
3. Translate the right-hand side of each line. Leave the left-hand side as it is.
4. Keep `{0}`, `{1}`… They are replaced by a name or a number, and can go in another order.
5. Run `npm test`. It lists the texts that are missing and those that have lost a `{0}`.

`search` helps the search of the catalogue, and can be left out: without it, it still finds what the names say. `skip` has the words that say nothing about what is wanted, such as “for” and “with”. `words` goes from what people say to words that are in the names or categories of the catalogue, separated by commas; two words without a comma ask for both in the same piece. Do not translate these one by one: write what is said in your language. Those of English are in `src/search.ts`.

There is nothing else to register: the selector shows every file in the folder. A text without translation is shown in English, so a half-done file works too.

An AI assistant does this well: *"Translate `locales/es.json` to Basque in `locales/eu.json`, from the English keys, following `docs/languages.md`"*. Have someone who speaks it read it afterwards.

To share it, open a pull request with the file.

## On your server, without waiting for a version

Put the file in the `locales` folder inside the data folder. With the name of one that already exists, it replaces it whole. It is there when you reload the page.

## The names in your home

The names of rooms, furniture and layouts in your files can be written in your own language: a text that is not in the language file is shown as it is written. If you want them in several, write them in English and add them to a language file.

## When you change the code

Write texts in English inside `t('…')`, with `{0}` for what varies: `t('Hello, {0}', name)`. What the server answers is also written in English, and the web translates it when it arrives. Then add the text to **every** file in `locales/`: the tests fail if one is missing.
