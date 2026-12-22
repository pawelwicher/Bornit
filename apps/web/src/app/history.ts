// Historia poleceń pod strzałkami, jak w konsoli. Zaczęte polecenie nie ginie: strzałka w dół
// za ostatnim wpisem je przywraca.

export class CommandHistory {
  private readonly items: string[];
  private readonly max: number;
  private index: number;
  private draft = '';

  constructor(items: readonly string[] = [], max = 50) {
    this.max = max;
    this.items = items.slice(-max);
    this.index = this.items.length;
  }

  get entries(): readonly string[] {
    return this.items;
  }

  /** Wysłane polecenie. Powtórzone zaraz po sobie zapisuje się raz. */
  push(command: string): void {
    if (command && this.items[this.items.length - 1] !== command) this.items.push(command);
    if (this.items.length > this.max) this.items.shift();
    this.index = this.items.length;
    this.draft = '';
  }

  /** Strzałka w górę: starsze polecenie albo null, gdy starszego nie ma. `current`: to, co jest teraz w polu. */
  up(current: string): string | null {
    if (this.index === 0) return null;
    if (this.index === this.items.length) this.draft = current;
    this.index--;
    return this.items[this.index] ?? null;
  }

  /** Strzałka w dół: nowsze polecenie, a za ostatnim zaczęte wcześniej. Null, gdy już jesteśmy na dole. */
  down(): string | null {
    if (this.index >= this.items.length) return null;
    this.index++;
    return this.index === this.items.length ? this.draft : (this.items[this.index] ?? null);
  }
}
