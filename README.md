# Ronny Vigders EBooks App

![version](https://img.shields.io/badge/version-1.0.1-6c8cff) ![tech](https://img.shields.io/badge/HTML%20%7C%20CSS%20%7C%20JavaScript-vanilla-f0db4f) ![platforms](https://img.shields.io/badge/desktop%20%7C%20iPad%20%7C%20mobile-responsive-8f6bff)

**🌐 Live demo / הדגמה חיה: [www.vigder.co.il/EBooksApp](https://www.vigder.co.il/EBooksApp/)**

[עברית](#עברית) · [English](#english)

---

<div dir="rtl">

## עברית

### מה זו האפליקציה?

**Ronny Vigders EBooks App** היא ספרייה דיגיטלית לקריאת ספרים אלקטרוניים בדפדפן. היא מותאמת למחשב, לאייפד ולטלפון נייד.
האפליקציה מציגה מדף ספרים, דף פרטים לכל ספר וקורא נוח עם הגדרות תצוגה. היא בנויה ב־HTML, ב־CSS וב־JavaScript בלבד, בלי ספריות צד שלישי מלבד PDF.js.

### צפייה באפליקציה

אפשר להתרשם מהאפליקציה העובדת באתר שלי: **[www.vigder.co.il/EBooksApp](https://www.vigder.co.il/EBooksApp/)**

### מה היא עושה?

**מסך הבית**
- רקע מעוצב, כותרת וחיפוש ספרים לפי שם או מחבר.
- מדף ספרים עם הכריכות. בטלפון גוללים אותו הצידה, ובמחשב יש חיצי ניווט.
- על כל ספר מופיעים שם המחבר ומספר העמודים. אחרי שמתחילים לקרוא, מופיע אחוז ההתקדמות.

**דף פרטי הספר**
- כריכה, שם הספר ושם המחבר (נקרא אוטומטית מתוך קובץ ה־PDF).
- לשונית **תקציר**, שנלקח מהפסקאות הראשונות של הספר.
- לשונית **פרטים**: מספר עמודים, גודל קובץ, התקדמות הקריאה וקישור להורדת ה־PDF.
- כפתור סימנייה וכפתור "קרא עכשיו", שהופך ל"המשך קריאה" אחרי שמתחילים.

**הקורא**
- **מצב טקסט מותאם**: הטקסט נשלף מה־PDF ומוצג מחדש בעמודים, מימין לשמאל, עם מספור עמודים.
- **מצב PDF מקורי**: הצגת העמודים בדיוק כפי שעוצבו. האפליקציה עוברת אליו לבד כשבקובץ אין שכבת טקסט, למשל בספר סרוק.
- דפדוף בהחלקה, בלחיצה על קצה העמוד, במקשי החצים, בגלגלת העכבר או בסרגל בתחתית.
- תצוגת שני עמודים זה לצד זה במסכים רחבים.
- לחיצה על מרכז העמוד מסתירה את הסרגלים, לקריאה נקייה.
- חלונית הגדרות: גופן (פרנק רוהל, דוד, היבו, אסיסטנט), גודל גופן, יישור טקסט וצבע רקע (חום בהיר, לבן, שחור).
- מיקום הקריאה וההגדרות נשמרים במכשיר, כך שאפשר לחזור בדיוק לאותו מקום.

### הוספת ספרים

מעתיקים לתיקייה `ebooks` שני קבצים עם אותו שם:

</div>

```
ebooks/
├── סוף דרך הלבנים הצהובות.pdf   ← the book
└── סוף דרך הלבנים הצהובות.jpg   ← the cover (jpg / jpeg / png / webp)
```

<div dir="rtl">

זהו. אין צורך לרשום את הספר בשום מקום, והוא יופיע במדף אוטומטית.

### הפעלה

צריך להגיש את האפליקציה משרת אינטרנט. פתיחה ישירה של `index.html` מהדיסק לא תעבוד.

- **שרת PHP** (Apache, nginx עם PHP-FPM וכו'): רשימת הספרים נקראת מהקובץ `api/books.php`.
- **שרת סטטי שמציג רשימת קבצים בתיקייה** (למשל Python): האפליקציה קוראת את הרשימה של תיקיית `ebooks`.
- **שרת סטטי אחר** (למשל GitHub Pages): מוסיפים קובץ `books.json` עם רשימת הספרים (ראו בהמשך).

להרצה מקומית:

</div>

```bash
python -m http.server 8765
# open http://localhost:8765
```

<div dir="rtl">

### התאמה אישית

את שם האפליקציה, הכותרת, שורת התחתית ומספר הגרסה משנים בראש הקובץ `js/app.js`, באובייקט `CONFIG`.

### היסטוריית גרסאות

**1.0.1**
- נוספה תמיכה בספרים עם תוכן עניינים וחלוקה לפרקים: תוכן העניינים מוצג בעמוד נפרד, לחיצה על שם פרק קופצת אליו, וכל פרק מתחיל בעמוד חדש.
- התקציר מדלג על תוכן העניינים ומתחיל בטקסט שאחריו.

**1.0.0**
- הגרסה הראשונה.

</div>

---

## English

### What is it?

**Ronny Vigders EBooks App** is a digital library for reading e-books in the browser, with a responsive layout for desktop, iPad and mobile.
It shows a bookshelf, a details page for each book and a comfortable reader with display settings. It is built with plain HTML, CSS and JavaScript; the only third-party library is PDF.js.

### See it live

You can try the working app on my website: **[www.vigder.co.il/EBooksApp](https://www.vigder.co.il/EBooksApp/)**

### What does it do?

**Home screen**
- Background artwork, a headline, and search by title or author.
- A bookshelf of covers: swipe sideways on phones, with arrow buttons on desktop.
- Each book shows its author and page count, and your reading progress once you've started.

**Book details**
- Cover, title and author (read automatically from the PDF metadata).
- A **Summary** tab, taken from the book's opening paragraphs.
- A **Details** tab: page count, file size, reading progress and a PDF download link.
- A bookmark button and a "Read now" button, which becomes "Continue reading" after you start.

**Reader**
- **Reflowed text mode**: the PDF's text is extracted and laid out as pages, right-to-left for Hebrew, with a page counter.
- **Original PDF mode**: shows the pages exactly as designed. The app switches to it automatically when a PDF has no text layer, such as a scanned book.
- Turn pages by swiping, tapping the page edge, arrow keys, mouse wheel, or the slider at the bottom.
- Two-page spread on wide screens.
- Tap the middle of the page to hide the bars for distraction-free reading.
- Settings panel: font (Frank Ruhl Libre, David Libre, Heebo, Assistant), font size, text alignment and background colour (light brown, white, black).
- Your reading position and settings are saved on the device, so you return exactly where you left off.

### Adding books

Drop two files with the same name into the `ebooks` folder: the PDF and its cover image (`jpg`, `jpeg`, `png` or `webp`). There's nothing to register; the book shows up on the shelf automatically.

### Running

The app must be served by a web server. Opening `index.html` straight from disk won't work.

- **PHP server** (Apache, nginx + PHP-FPM, etc.): the book list comes from `api/books.php`.
- **Static server with directory listing** (e.g. Python's `http.server`): the app reads the listing of the `ebooks` folder.
- **Any other static host** (e.g. GitHub Pages): add a `books.json` file listing the books:

```json
{
  "books": [
    { "file": "סוף דרך הלבנים הצהובות.pdf", "author": "Ronny Vigder" }
  ]
}
```

Run locally:

```bash
python -m http.server 8765
# open http://localhost:8765
```

### Customising

The app name, headline, footer text and version number are set in the `CONFIG` object at the top of `js/app.js`.

### Project structure

```
├── index.html               # app shell: home, details and reader screens
├── css/style.css            # styles and responsive layout
├── js/app.js                # app logic: book list, PDF text extraction, reader
├── api/books.php            # optional: lists the books on PHP servers
├── resources/               # background image
└── ebooks/                  # books: PDF + cover with the same name
```

### Changelog

**1.0.1**
- Added support for books with a table of contents and chapters: the contents appear on a separate page, clicking a chapter name jumps to it, and each chapter starts on a new page.
- The summary skips the table of contents and starts with the text after it.

**1.0.0**
- First release.

---

**Ronny Vigders EBooks App 2026 · v1.0.1**
