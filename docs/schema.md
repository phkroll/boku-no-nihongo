# Data schema

Generated from `js/model/schema.js` by `npm run schema`; do not edit by hand.
Storage is one JSON object (IndexedDB); a table is a collection or a list inside a record. Keys are logical: references are ids or `kind:id` strings.
`ENTRY` = any word, kanji, grammar point, sentence or note. `LIST` = array inside the row. Dotted line = matched by value, not by id.
Any field except a key may also hold `"unknown"` (looked at, not known) or `"n/a"` (not applicable); absent = missing.

## Tables

```mermaid
erDiagram
  ENTRY {
    TEXT ref PK "kind:id of any word, kanji, grammar point, sentence or note"
  }
  WORD {
    TEXT id PK "uuid"
    TEXT reading "kana, e.g. ひらく"
    TEXT usually_written "how it is usually written: kanji, kana, katakana"
    TEXT word_class "part of speech: noun, verb, i-adjective, na-adjective, adverb, pronoun, particle, conjunction, counter, expression, proper-noun, other, unknown"
    TEXT verb_group "verbs only: ru, u, irregular, unknown, n/a"
    BOOLEAN suru "noun usable with する"
    BOOLEAN whole_word_reading "reading not split per kanji, e.g. 今日 きょう"
    TEXT origin_kind "who added it; reference = shipped, suggested = unchecked: learner, reference, suggested · required"
    TEXT origin_detail "where it came from, e.g. seed id, Tatoeba id"
    TEXT notes "free text"
    TEXT source "where I met it"
    TEXT import_id FK "import that brought it"
    DATETIME created "when added · required"
    DATETIME updated "when last changed · required"
  }
  WRITING {
    TEXT word_id FK "the word"
    INTEGER position "order in the list"
    TEXT text "spelling, e.g. 開く · required"
    BOOLEAN common "common spelling"
  }
  KANJI_USE {
    TEXT word_id FK "the word"
    INTEGER position "order in the list"
    TEXT char "the kanji character · required"
    TEXT reading "kana it has in this word"
    TEXT reading_id FK "which reading of the kanji, if known"
    TEXT base "dictionary form of the reading, if changed (e.g. rendaku)"
  }
  WORD_FORM {
    TEXT word_id FK "the word"
    INTEGER position "order in the list"
    LIST form "chain of forms, e.g. polite, past: polite, negative, past, te, potential, passive, causative, causative-passive, volitional, imperative, conditional-ba, conditional-tara, desire-tai, progressive-teiru · required"
    TEXT writing "the form written, e.g. 寝ました"
    TEXT reading "the form in kana"
  }
  KANJI {
    TEXT id PK "uuid"
    TEXT char "the character · required, unique"
    TEXT origin_kind "who added it; reference = shipped, suggested = unchecked: learner, reference, suggested · required"
    TEXT origin_detail "where it came from, e.g. seed id, Tatoeba id"
    TEXT notes "free text"
    TEXT source "where I met it"
    TEXT import_id FK "import that brought it"
    DATETIME created "when added · required"
    DATETIME updated "when last changed · required"
  }
  KANJI_READING {
    TEXT kanji_id FK "the kanji"
    INTEGER position "order in the list"
    TEXT id PK "uuid"
    TEXT kana "e.g. かい; kun with okurigana as あ.く · required"
    TEXT type "kind of reading: on, kun, name, unknown · required"
  }
  MEANING {
    TEXT entry_ref FK "the entry (word or kanji)"
    INTEGER position "order in the list"
    TEXT id PK "uuid"
    TEXT gloss "English meaning, e.g. to open · required"
    TEXT usage "when this meaning applies"
    BOOLEAN unsplit "imported text, may hold several meanings"
    BOOLEAN hidden "replaced by a split; kept for its ratings"
    LIST split_into FK "meanings it was split into"
  }
  GRAMMAR {
    TEXT id PK "uuid"
    TEXT title "name, e.g. Te-form (〜て) · required"
    TEXT pattern "e.g. Verb-て + いる"
    TEXT meaning "what it expresses"
    TEXT explanation "longer text"
    TEXT applies_to "which words it works with"
    TEXT form_key "set on the shipped verb forms: polite, negative, past, te, potential, passive, causative, causative-passive, volitional, imperative, conditional-ba, conditional-tara, desire-tai, progressive-teiru"
    TEXT starter_key "set on other shipped points, e.g. reason-kara"
    TEXT origin_kind "who added it; reference = shipped, suggested = unchecked: learner, reference, suggested · required"
    TEXT origin_detail "where it came from, e.g. seed id, Tatoeba id"
    TEXT notes "free text"
    TEXT source "where I met it"
    TEXT import_id FK "import that brought it"
    DATETIME created "when added · required"
    DATETIME updated "when last changed · required"
  }
  SENTENCE {
    TEXT id PK "uuid"
    TEXT text "the sentence · required"
    TEXT reading "in kana"
    TEXT translation "English"
    TEXT origin_kind "who added it; reference = shipped, suggested = unchecked: learner, reference, suggested · required"
    TEXT origin_detail "where it came from, e.g. seed id, Tatoeba id"
    TEXT notes "free text"
    TEXT source "where I met it"
    TEXT import_id FK "import that brought it"
    DATETIME created "when added · required"
    DATETIME updated "when last changed · required"
  }
  SENTENCE_WORD {
    TEXT sentence_id FK "the sentence"
    INTEGER position "order in the list"
    TEXT word_id FK "the word, if linked"
    TEXT text "the word as text, when not linked"
    LIST form "forms used, e.g. polite, past: polite, negative, past, te, potential, passive, causative, causative-passive, volitional, imperative, conditional-ba, conditional-tara, desire-tai, progressive-teiru"
  }
  SENTENCE_GRAMMAR {
    TEXT sentence_id FK "the sentence"
    TEXT grammar_id FK "the grammar point · required"
  }
  NOTE {
    TEXT id PK "uuid"
    TEXT text "the note, question or discovery · required"
    BOOLEAN open "question still open"
    TEXT origin_kind "who added it; reference = shipped, suggested = unchecked: learner, reference, suggested · required"
    TEXT origin_detail "where it came from, e.g. seed id, Tatoeba id"
    TEXT notes "free text"
    TEXT source "where I met it"
    TEXT import_id FK "import that brought it"
    DATETIME created "when added · required"
    DATETIME updated "when last changed · required"
  }
  NOTE_ABOUT {
    TEXT note_id FK "the note"
    TEXT entry_ref FK "the entry · required"
  }
  ENTRY_TAG {
    TEXT entry_ref FK "the entry"
    TEXT tag_id FK "the tag · required"
  }
  RELATION {
    TEXT id PK "uuid"
    TEXT type "kind of link; confuses = my mix-up: looks-similar, similar-meaning, transitivity-pair, politeness-variant, related, confuses · required"
    TEXT status "proposed = to check: proposed, confirmed, rejected · required"
    LIST direction FK "optional: from member, to member"
    TEXT notes "e.g. how they differ"
    TEXT origin_kind "learner, reference or suggested: learner, reference, suggested · required"
    TEXT origin_detail "where it came from"
    TEXT import_id FK "import that brought it"
    DATETIME created "when added · required"
    DATETIME updated "when last changed · required"
  }
  RELATION_MEMBER {
    TEXT relation_id FK "the relation"
    TEXT entry_ref FK "the entry, or unknown partner · required"
  }
  RATING {
    TEXT id PK "uuid"
    TEXT target_unit FK "entry or relation rated · required"
    TEXT target_from "what I start from: writing, reading, meaning, class, kanji-reading, form, use"
    TEXT target_to "what I get to: writing, reading, meaning, class, kanji-reading, form, use"
    TEXT target_meaning_id FK "one meaning only"
    TEXT target_reading_id FK "one kanji reading only"
    LIST target_form "forms, e.g. negative, past: polite, negative, past, te, potential, passive, causative, causative-passive, volitional, imperative, conditional-ba, conditional-tara, desire-tai, progressive-teiru"
    LIST target_members FK "relation members told apart"
    TEXT value "cleared = back to not assessed: unknown, partly, known, cleared · required"
    TEXT confidence "how sure: sure, probably · required"
    TEXT source "who rated: learner, estimate, practice · required"
    TEXT note "free text"
    TEXT import_id FK "import that brought it"
    DATETIME at "when rated · required"
  }
  DECK {
    TEXT id PK "uuid"
    TEXT name "e.g. Tae Kim Grammar · required"
    TEXT source "e.g. Anki file name"
    TEXT origin_kind "learner, reference or suggested: learner, reference, suggested · required"
    TEXT origin_detail "where it came from"
    TEXT import_id FK "import that brought it"
    DATETIME created "when added · required"
    DATETIME updated "when last changed · required"
  }
  DECK_MEMBER {
    TEXT deck_id FK "the deck"
    INTEGER position "order in the list"
    TEXT entry_ref FK "the entry · required"
    TEXT lesson "lesson label in this deck"
    TEXT notes "the deck's own note"
    INTEGER anki_note "original Anki note id"
  }
  TAG {
    TEXT id PK "uuid"
    TEXT name "unique, case-insensitive · required, unique"
  }
  IMPORT {
    TEXT id PK "uuid"
    TEXT file "file name"
    DATETIME at "when imported · required"
    JSON report "conflicts, duplicates, checks found"
  }

  IMPORT |o--o{ WORD : "import_id"
  ENTRY ||--o| WORD : "is a"
  WORD ||--o{ WRITING : "writings"
  WORD ||--o{ KANJI_USE : "kanjiUses"
  KANJI ||..o{ KANJI_USE : "char"
  KANJI_READING |o--o{ KANJI_USE : "reading_id"
  WORD ||--o{ WORD_FORM : "forms"
  IMPORT |o--o{ KANJI : "import_id"
  ENTRY ||--o| KANJI : "is a"
  KANJI ||--o{ KANJI_READING : "readings"
  WORD ||--o{ MEANING : "meanings"
  KANJI ||--o{ MEANING : "meanings"
  MEANING |o--o{ MEANING : "split_into"
  IMPORT |o--o{ GRAMMAR : "import_id"
  ENTRY ||--o| GRAMMAR : "is a"
  IMPORT |o--o{ SENTENCE : "import_id"
  ENTRY ||--o| SENTENCE : "is a"
  SENTENCE ||--o{ SENTENCE_WORD : "uses"
  WORD |o--o{ SENTENCE_WORD : "word_id"
  SENTENCE ||--o{ SENTENCE_GRAMMAR : "grammarIds"
  GRAMMAR ||--o{ SENTENCE_GRAMMAR : "grammar_id"
  IMPORT |o--o{ NOTE : "import_id"
  ENTRY ||--o| NOTE : "is a"
  NOTE ||--o{ NOTE_ABOUT : "refs"
  ENTRY ||--o{ NOTE_ABOUT : "entry_ref"
  ENTRY ||--o{ ENTRY_TAG : "tagIds"
  TAG ||--o{ ENTRY_TAG : "tag_id"
  ENTRY |o--o{ RELATION : "direction"
  IMPORT |o--o{ RELATION : "import_id"
  RELATION ||--o{ RELATION_MEMBER : "members"
  ENTRY |o--o{ RELATION_MEMBER : "entry_ref"
  ENTRY |o--o{ RATING : "target_unit"
  RELATION |o--o{ RATING : "target_unit"
  MEANING |o--o{ RATING : "target_meaning_id"
  KANJI_READING |o--o{ RATING : "target_reading_id"
  ENTRY |o--o{ RATING : "target_members"
  IMPORT |o--o{ RATING : "import_id"
  IMPORT |o--o{ DECK : "import_id"
  DECK ||--o{ DECK_MEMBER : "members"
  ENTRY ||--o{ DECK_MEMBER : "entry_ref"
```

## Classes (UML)

Entry is abstract: Word, Kanji, Grammar, Sentence and Note inherit its fields. ◆ = stored inside the parent · arrow = reference by id · `?` = optional · `[]` = list.

```mermaid
classDiagram
  direction TB
  class Data {
    <<root>>
    +int version
    +Word[] words
    +Kanji[] kanji
    +Grammar[] grammar
    +Sentence[] sentences
    +Note[] notes
    +Relation[] relations
    +Rating[] ratings
    +Deck[] decks
    +Tag[] tags
    +Import[] imports
    +object meta
  }
  class Entry {
    <<abstract>>
    +id id PK
    +OriginKind origin.kind
    +string origin.detail?
    +string notes?
    +string source?
    +id importId?
    +datetime created
    +datetime updated
    +id[] tagIds?
  }
  class Word {
    +string reading?
    +WrittenAs usuallyWritten?
    +WordClass wordClass?
    +VerbGroup verbGroup?
    +bool suru?
    +bool wholeWordReading?
  }
  class Writing {
    +string text
    +bool common?
  }
  class KanjiUse {
    +string char
    +string reading?
    +id readingId?
    +string base?
  }
  class WordForm {
    +FormKey[] form
    +string writing?
    +string reading?
  }
  class Kanji {
    +string char unique
  }
  class KanjiReading {
    +id id PK
    +string kana
    +ReadingType type
  }
  class Meaning {
    +id id PK
    +string gloss
    +string usage?
    +bool unsplit?
    +bool hidden?
    +id[] splitInto?
  }
  class Grammar {
    +string title
    +string pattern?
    +string meaning?
    +string explanation?
    +string appliesTo?
    +FormKey formKey?
    +string starterKey?
  }
  class Sentence {
    +string text
    +string reading?
    +string translation?
    +id[] grammarIds?
  }
  class SentenceWord {
    +id wordId?
    +string text?
    +FormKey[] form?
  }
  class Note {
    +string text
    +bool open?
    +string[] refs?
  }
  class Relation {
    +id id PK
    +RelationType type
    +RelationStatus status
    +string[] direction?
    +string notes?
    +OriginKind origin.kind
    +string origin.detail?
    +id importId?
    +datetime created
    +datetime updated
    +string[] members?
  }
  class Rating {
    +id id PK
    +string target.unit
    +Facet target.from?
    +Facet target.to?
    +id target.meaningId?
    +id target.readingId?
    +FormKey[] target.form?
    +string[] target.members?
    +RatingValue value
    +Confidence confidence
    +RatingSource source
    +string note?
    +id importId?
    +datetime at
  }
  class Deck {
    +id id PK
    +string name
    +string source?
    +OriginKind origin.kind
    +string origin.detail?
    +id importId?
    +datetime created
    +datetime updated
  }
  class DeckMember {
    +string ref
    +string lesson?
    +string notes?
    +int ankiNote?
  }
  class Tag {
    +id id PK
    +string name unique
  }
  class Import {
    +id id PK
    +string file?
    +datetime at
    +object report?
  }
  class OriginKind {
    <<enumeration>>
    learner
    reference
    suggested
  }
  class WrittenAs {
    <<enumeration>>
    kanji
    kana
    katakana
  }
  class WordClass {
    <<enumeration>>
    noun
    verb
    i-adjective
    na-adjective
    adverb
    pronoun
    particle
    conjunction
    counter
    expression
    proper-noun
    other
    unknown
  }
  class VerbGroup {
    <<enumeration>>
    ru
    u
    irregular
    unknown
    n/a
  }
  class FormKey {
    <<enumeration>>
    polite
    negative
    past
    te
    potential
    passive
    causative
    causative-passive
    volitional
    imperative
    conditional-ba
    conditional-tara
    desire-tai
    progressive-teiru
  }
  class ReadingType {
    <<enumeration>>
    on
    kun
    name
    unknown
  }
  class RelationType {
    <<enumeration>>
    looks-similar
    similar-meaning
    transitivity-pair
    politeness-variant
    related
    confuses
  }
  class RelationStatus {
    <<enumeration>>
    proposed
    confirmed
    rejected
  }
  class Facet {
    <<enumeration>>
    writing
    reading
    meaning
    class
    kanji-reading
    form
    use
  }
  class RatingValue {
    <<enumeration>>
    unknown
    partly
    known
    cleared
  }
  class Confidence {
    <<enumeration>>
    sure
    probably
  }
  class RatingSource {
    <<enumeration>>
    learner
    estimate
    practice
  }

  Data *-- "0..*" Entry
  Data *-- "0..*" Relation
  Data *-- "0..*" Rating
  Data *-- "0..*" Deck
  Data *-- "0..*" Tag
  Data *-- "0..*" Import
  Entry --> "0..1" Import : importId
  Entry --> "0..*" Tag : tagIds
  Entry <|-- Word
  Word *-- "0..*" Writing : writings
  KanjiUse ..> "1" Kanji : char
  KanjiUse --> "0..1" KanjiReading : readingId
  Word *-- "0..*" KanjiUse : kanjiUses
  Word *-- "0..*" WordForm : forms
  Entry <|-- Kanji
  Kanji *-- "0..*" KanjiReading : readings
  Meaning --> "0..*" Meaning : splitInto
  Word *-- "0..*" Meaning : meanings
  Kanji *-- "0..*" Meaning : meanings
  Entry <|-- Grammar
  Sentence --> "0..*" Grammar : grammarIds
  Entry <|-- Sentence
  SentenceWord --> "0..1" Word : wordId
  Sentence *-- "0..*" SentenceWord : uses
  Note --> "0..*" Entry : refs
  Entry <|-- Note
  Relation --> "0..*" Entry : direction
  Relation --> "0..1" Import : importId
  Relation --> "0..*" Entry : members
  Rating --> "0..1" Entry : target.unit
  Rating --> "0..1" Relation : target.unit
  Rating --> "0..1" Meaning : target.meaningId
  Rating --> "0..1" KanjiReading : target.readingId
  Rating --> "0..*" Entry : target.members
  Rating --> "0..1" Import : importId
  Deck --> "0..1" Import : importId
  DeckMember --> "1" Entry : ref
  Deck *-- "0..*" DeckMember : members
```
