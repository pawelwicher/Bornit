// Prompt w formacie ChatML składany przez nas, bez szablonu czatu z Ollamy.
//
// Szablon Bielika v3.2 w Ollamie domyślnie dokleja przed każdą rozmową około tysiąca tokenów
// angielskich wytycznych dostawcy (data, zasady odpowiadania, bezpieczeństwo). Parserowi
// zabiera to połowę okna kontekstu i dokłada czasu przy każdej nowej liście obiektów.
// Autorzy modelu przewidzieli do zadań decyzyjnych prosty kontrakt („decision mode”):
// czysty ChatML i zamknięta para <think></think> na początku odpowiedzi. Składamy go tutaj
// i wysyłamy przez /api/generate z raw: true.

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/** Znaczniki sterujące modelu, których tekst gracza nie może podrobić. */
const CONTROL_TAG = /<(\|[a-z_]+\||\/?think>|\/?tool_call>)/g;

/**
 * Psuje dosłowne znaczniki sterujące (np. `<|im_end|>`, `<think>`) w tekście, wstawiając
 * niewidoczną spację U+200B po `<`. Tak samo robi oficjalny szablon Bielika. Bez tego gracz
 * mógłby zamknąć swoją wiadomość i dopisać własną wiadomość systemową.
 */
export function neutralizeControlTags(text: string): string {
  return text.replace(CONTROL_TAG, '<\u200b$1');
}

/** Składa rozmowę w ChatML i otwiera odpowiedź asystenta bez rozumowania. */
export function renderChatMl(messages: ChatMessage[]): string {
  const turns = messages.map((m) => `<|im_start|>${m.role}\n${neutralizeControlTags(m.content)}<|im_end|>\n`);
  return `${turns.join('')}<|im_start|>assistant\n<think></think>`;
}
