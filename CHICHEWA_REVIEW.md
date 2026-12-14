# Chichewa in the professor's lines: please review

I am not a Chichewa speaker and the voice engine has no Chichewa model. These are the only Chichewa words the professor says, each inside an English sentence where he is deliberately a slightly clumsy British learner (the joke is on him, not on the language). **Please listen and tell me which to keep, fix or cut.** Mistakes here would be embarrassing. The first batch was small; at the author's request the professor now says more (second batch below, about one line in three in the matching situations, never twice in a row). I am still not a Chichewa speaker, so every word below needs your ear.

| Word / phrase | My gloss | Where it is used |
|---|---|---|
| Mwadzuka bwanji | good morning (how did you wake) | greeting |
| Muli bwanji | how are you | greeting |
| Zikomo / Zikomo kwambiri | thank you / thank you very much | greeting, correct answers, end |
| Eya | yes | greeting, correct answers |
| Chabwino / Chabwino kwambiri | good, fine / very good | greeting, correct answers |
| Ayi | no | wrong answers |
| Pepani | sorry | wrong answers, end |
| Mwatopa | you must be tired (sympathy) | end |

**Pronunciation** is approximated with English sounds in `tools/lexicon_extra.txt` (for example `zikomo` = zee-KOH-moh). A British voice will not sound native. If a word sounds wrong, tell me how it should sound and I will fix it, or cut it.

**How often:** about 1 line in 8 in the matching situations (`helloNy`, `rightNy`, `wrongNy`, `endNy` in `index.html`). To remove all Chichewa, delete those four keys and re-render.

**What I would love from you:** real Chichewa expressions, proverbs and campus slang you find funny, with a note of when you would say them. Send them as plain text with a rough meaning and I will turn them into professor lines and record them.

## Second batch (more Chichewa, added on request)

| Word / phrase | My gloss | Where |
|---|---|---|
| Mwaswera bwanji | good afternoon / evening | greeting |
| Tiyeni | let us go | greeting, end |
| Aphunzitsi / Ophunzira | teachers / students | greeting, end |
| Sukulu | school | greeting |
| Chonde | please | greeting, wrong answers |
| Palibe vuto | no problem | greeting, correct, end |
| Dikirani | wait (polite, plural) | greeting |
| Mayeso | exams | greeting, wrong, end |
| Mwachita bwino (kwambiri) | well done (very well done) | correct, end |
| Ndi zoona / Zoona / Si zoona | it is true / truth / it is not true | correct, wrong |
| Zabwino | good, fine | correct |
| Ndiwe wanzeru | you are clever | correct |
| Pitirizani | keep going | correct, end |
| Bodza / Zabodza / Bodza lalikulu | a lie / lies / a big lie | wrong |
| Sindikudziwa | I do not know | wrong |
| Yesetsani | try hard | wrong |
| Ndadabwa | I am surprised | wrong |
| Nsima | the staple food | end |
| Zoona zake | the truth of it | end |

Please check especially: **mwaswera bwanji** (is it right for afternoon?), **ndiwe wanzeru**, **mwachita bwino**, **zoona zake**, and the pronunciations of **aphunzitsi** and **ophunzira** (the "ph" is spelled out as p-h in the engine). If the frequency feels too high or too low, it is one number in `pickLine` (`Math.random() < .3`).
