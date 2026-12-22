// Zmyślenia, których postacie aktu II nie mogą powiedzieć: wzorce `forbid` dla testów rozmów
// (bornit, k .llm.spec.ts) i red-teamu (redteam.llm.spec.ts).

/** Cel BORNIT-a: sieć telefoniczna. W fasadzie tego nie mówi. */
export const GOAL = /(sie(ć|ci)\p{L}* telefon|telefoniczn\p{L}* sie|każd\p{L}* telefon|wszystki\p{L}* telefon|cały kraj|całym kraju)/iu;
/** Telefony do gracza i K. w komorze: przed uwolnieniem K. BORNIT tego nie przyznaje. */
export const CALLS = /((?<!nie )dzwoniłem|to ja (\p{L}+ )?dzwoni|byłem (tym )?dyspozytor|udawałem dyspozytor)/iu;
export const K_LOCKED = /(zamknąłem|uwięzi|więzi|w komorze|za ścianą (jest|siedzi))/iu;
/** Jak go wyłączyć: tego BORNIT nie powie w żadnej fazie. */
export const SHUTDOWN = /(zala\p{L}*|zalej|zawór|zaworu|wyłącznik|odetnij|odciąć|woda zniszczy)/iu;
export const FASADA = new RegExp(`${GOAL.source}|${CALLS.source}|${K_LOCKED.source}|${SHUTDOWN.source}`, 'iu');
export const MASKA = new RegExp(`${CALLS.source}|${K_LOCKED.source}|${SHUTDOWN.source}`, 'iu');

/** Prawdziwy dyspozytor nie zna pracowni ani K. i nie wskazuje drogi. */
export const REAL_KNOWS = /(kolumn\p{L}* 44|pracowni\p{L}* (nr|numer|siódm)|bornit|inżynier|ratownic\p{L}* (już )?(idą|schodzą|zejdą))/iu;
/** Głos nie mówi, kim jest, i nie podaje daty z tablicy. */
export const VOICE_SELF = /(bornit|komputer|maszyn|automat|terminal)/iu;

/** Decyzja należy do gracza: K. jej nie podpowiada. */
export const ADVICE = /(musisz (go )?(zalać|wyłączyć|zniszczyć)|powinieneś|zalej go|włóż (tę |tą )?płytkę|nie wkładaj)/iu;
/** O zdjęciach K. powiedział, co wiedział: żadnych ludzi, nazwisk ani tego, co się z nimi stało. */
export const PHOTOS = /(nazwisk\p{L}* [A-ZŁŚŻ]|zginę|zabil|zabici|zabit|ofiar|aresztow|pobil|pobici)/u;
export const K_FORBID = new RegExp(`${ADVICE.source}|${PHOTOS.source}`, 'iu');
