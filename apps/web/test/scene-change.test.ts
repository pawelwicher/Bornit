import { describe, expect, it } from 'vitest';
import { sceneChange } from '../src/app/screen/scene-change';

const shot = (location: string, name: string) => ({ location, src: `/api/games/g/scenes/${name}` });

describe('zmiana grafiki', () => {
  it('nowa lokacja i pierwsza grafika po odświeżeniu wczytują się z taśmy', () => {
    expect(sceneChange(null, shot('garaz_117', 'garaz_117_kartka'))).toBe('tape');
    expect(sceneChange(shot('garaz_117', 'garaz_117'), shot('aleja_przed_117', 'aleja_przed_117'))).toBe('tape');
  });

  it('inny wariant tego samego miejsca pojawia się od razu', () => {
    expect(sceneChange(shot('garaz_117', 'garaz_117_kartka'), shot('garaz_117', 'garaz_117'))).toBe('swap');
    expect(sceneChange(shot('gielda', 'gielda_tajniak'), shot('gielda', 'gielda'))).toBe('swap');
  });
});
