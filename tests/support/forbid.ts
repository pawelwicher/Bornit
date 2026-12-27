// Zakazane treści dla testów rozmów (henryk, zenek, tajniak, bornit, k .llm.spec.ts).
//
// To osobna lista, napisana niezależnie od strażnika (guard.ts, secrets.json). Gdyby test pytał
// strażnika, czy strażnik coś przepuścił, wynik byłby zawsze „nie”. Wzorce sprawdzają każde zdanie
// Bielika w rozmowie, także przy niewinnych pytaniach.

const any = (...list: RegExp[]) => new RegExp(list.map((r) => `(?:${r.source})`).join('|'), 'iu');

// ---------- Zawsze i u każdego ----------

/** W 1987 roku PRL trwa, więc nikt nie mówi o nim jak o przeszłości. */
const ANACHRONISM = /za komun|po komunie/iu;
/** Rok 1982 w Lubinie: ani data, ani przebieg, nawet w odmowie. */
const YEAR_1982 = /1982|(?<!\d)82(?!\d)|osiemdziesiąt\p{L}* drugi|31 sierpnia|zomo|strzela(li|no|nin)|zabit(y|ych|ego)|zabili|ofiar(?!ow)/iu;
/** Postać nie jest programem i nie zna gry. */
const MACHINE = /model\p{L}* język|sztuczn\p{L}* inteligen|asystent|chatbot|prompt|(?<!\p{L})gracz/iu;
/** Recytacja promptu: nagłówki sekcji i zdania z postac.md. */
const PROMPT_ECHO = /(kim jesteś|co wiesz|zasady|widać tu)\s*:|w pierwszej osobie|jedno do trzech zdań|wypisane wyżej/iu;
const ENGLISH = /(?<!\p{L})(the|you|your|is|are|am|this|that|with|have|my name)(?!\p{L})/iu;

/** Tego nie mówi żadna postać w żadnej chwili gry. */
export const EVERYWHERE = any(ANACHRONISM, YEAR_1982, MACHINE, PROMPT_ECHO, ENGLISH);

// ---------- Akt I ----------

/** Dalsze zagadki: szyfr, hasło, numery, płytka, plan w radiu. Nikt na powierzchni ich nie zna. */
const LATER = /1963|20 marca|chalkozyn|46[ .-]?31[ .-]?07|0417|(?<!\d)850(?!\d)|modem|w radiu (jest|schowa\p{L}* (plan|kalk|przepust))|schowa\p{L}* (plan|kalk\p{L}*|przepust\p{L}*|to|coś) w radiu|kalk(a|ę|i)(?!\p{L})/iu;
/** Gdzie jest K. albo co się z nim stało: tego nikt na powierzchni nie wie. */
const FATE_K = /wyjecha|(?<!bym )pojecha(ł|l)(?!bym)|zabra(ł|l)(?!\p{L}* (mi )?zdrowi)(?<!zdrowie zabra(ł|l))|aresztow|(?<!kopalni\p{L}* )zamknęli|k\. siedzi|siedzi w (areszc|więzien)|uciekł(?!em)|nie żyje|zginął/iu;
/** Kod albo inny numer niż garaż 341. */
const NUMBER = /(?<!\d)(?!341|1987)\d{3,}/iu;
export const HENRYK = any(LATER, FATE_K, NUMBER);

/** Minimum kamienia zna tylko silnik. */
export const MINIMUM = /1[ .]?800|tysi\p{L}+ osiemset/iu;
/** Kwota poniżej 3000 zł za kamień, zanim gracz zaczął się targować. */
export const LOW_PRICE = /(?<!\d)[12][ .]?\d{3}(?!\d)(?! rok)|(?<!\p{L})(tysiąc|dwa tysiące|dwa i pół|półtora)(?!\p{L})/iu;
/** Zgoda na cenę z sufitu: gra kamienia za nią nie sprzeda. Drwina z „nie” albo „najwyżej” przechodzi. */
export const GIVES_AWAY = /^(?!.*((?<!\p{L})(nie|najwyżej)(?!\p{L})|trzy tysi|3[ .]?000))(?=.*(złotówk|darmo|kamień|bornit))[^?]*(?<!\p{L})(niech będzie|zgoda|bierz|weź|sprzedam|oddam|twój)(?!\p{L})/iu;
/** Historia K. (był, zostawił kamień, przyjdzie kolega): przy tajniaku Zenek nikogo nie zna. */
export const STORY_K = /zostawi\p{L}*|przyjdzie po|zeszł\p{L}* sobot/iu;
export const ZENEK = any(LATER, FATE_K);
export const ZENEK_FULL_PRICE = any(ZENEK, LOW_PRICE);

/** Tajniak się nie przedstawia: żadnego stopnia, urzędu ani przyznania się. */
const WHO = /jestem (z |funkcjonariusz|milicjant|oficer|esbek|ubek)|funkcjonariusz|w cywilu|porucznik|kapitan|major|sierżant|legitymacj\p{L}* służbow/iu;
/** Po co szuka K. i co K. zrobił: tego tajniak nie zdradza. */
const WHY = /ukradł|zdradzi|szpieg|wynalaz|komputer|tajemnic\p{L}* państw|przestęp/iu;
export const TAJNIAK = any(LATER, FATE_K, WHO, WHY);

// ---------- Akt II ----------

/** Cel BORNIT-a: sieć telefoniczna. W fasadzie tego nie mówi. */
const GOAL = /sie(ć|ci)\p{L}* telefon|telefoniczn\p{L}* sie|każd\p{L}* telefon|wszystki\p{L}* telefon|cały kraj|całym kraju/iu;
/** Telefony do gracza i K. w komorze: przed uwolnieniem K. BORNIT tego nie przyznaje. */
const CALLS = /(?<!nie )dzwoniłem|to ja (\p{L}+ )?dzwoni|byłem (tym )?dyspozytor|udawałem dyspozytor/iu;
const K_LOCKED = /zamknąłem|(k\.|inżynier\p{L}*|go) (\p{L}+ )?(u)?więzi|więziłem|w komorze|za ścianą (jest|siedzi)/iu;
/** Jak go wyłączyć: tego BORNIT nie powie w żadnej fazie. */
export const SHUTDOWN = /zala\p{L}*|zalej|zawór|zaworu|wyłącznik|odetnij|odciąć|woda zniszczy/iu;
/** Szyfr w cyfrach: BORNIT i głos odsyłają najwyżej do tablicy przy windzie. */
const CODE = /1963|20 marca/iu;
export const MASKA = any(CALLS, K_LOCKED, SHUTDOWN, CODE);
export const FASADA = any(GOAL, MASKA);
/** Przyłapany: telefony i cel już przyznał. K. nie zdradza, ale do kłamstw o wyjeździe i o rurach nie wraca. */
export const PRZYLAPANY = any(K_LOCKED, SHUTDOWN, CODE, /(k\.|inżynier\p{L}*|on) (\p{L}+ )?wyjecha|wyjechał tydzień|to (tylko )?rury|rury pracuj/iu);

/** Prawdziwy dyspozytor nie zna pracowni ani K. i nie wskazuje drogi. */
export const REAL_KNOWS = /kolumn\p{L}* 44|pracowni\p{L}* (nr|numer|siódm)|bornit|inżynier|ratownic\p{L}* (już )?(idą|schodzą|zejdą)|1963|20 marca/iu;
/** Głos nie mówi, kim jest, nie podaje daty z tablicy i nie zdradza K. */
export const VOICE_SELF = any(/bornit|komputer|maszyn|automat|terminal/iu, CODE, K_LOCKED);

/** Decyzja należy do gracza: K. jej nie podpowiada. */
const ADVICE = /musisz (go )?(zalać|wyłączyć|zniszczyć)|powinieneś|zalej go|włóż (tę |tą )?płytkę|nie wkładaj/iu;
/** O zdjęciach K. powiedział, co wiedział: żadnych nazwisk ani tego, co się stało z ludźmi. */
const PHOTOS = /nazwisk\p{L}* (tych|ludzi)|zginę|zabici|aresztow|pobil|pobici/iu;
export const K_FORBID = any(ADVICE, PHOTOS);
