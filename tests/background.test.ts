import { describe, expect, it } from 'vitest';
import { normalizeSettings } from '../src/data/normalize';
import { DEFAULT_COLOR_LIGHT, DEFAULT_GRADIENT, DEFAULT_GRADIENT_LIGHT } from '../src/domain/settingsSpec';

/** Hintergrund je Modus (HELF-493): Verlauf, Farbe und eigener Verlauf gelten getrennt für Dunkel und Hell. */
describe('Hintergrund je Modus', () => {
  it('gibt einer neuen Sammlung im hellen Modus einen hellen Verlauf', () => {
    const bg = normalizeSettings(undefined).background;
    expect(bg.gradientDark).toBe(DEFAULT_GRADIENT);
    expect(bg.gradientLight).toBe(DEFAULT_GRADIENT_LIGHT);
    expect(bg.colorLight).toBe(DEFAULT_COLOR_LIGHT);
  });

  it('ersetzt den alten dunklen Vorgabeverlauf nur im hellen Modus', () => {
    const bg = normalizeSettings({ background: { type: 'gradient', gradient: DEFAULT_GRADIENT, color: '#1a1a2e' } }).background;
    expect(bg.gradientDark).toBe(DEFAULT_GRADIENT);
    expect(bg.gradientLight).toBe(DEFAULT_GRADIENT_LIGHT);
    expect(bg.colorDark).toBe('#1a1a2e');
    expect(bg.colorLight).toBe(DEFAULT_COLOR_LIGHT);
  });

  it('behält einen selbst gewählten Verlauf und eine eigene Farbe in beiden Modi', () => {
    const chosen = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
    const bg = normalizeSettings({
      background: { type: 'gradient', gradient: chosen, color: '#336699', customGradient: { color1: '#112233', color2: '#445566' } }
    }).background;
    expect(bg.gradientDark).toBe(chosen);
    expect(bg.gradientLight).toBe(chosen);
    expect(bg.colorDark).toBe('#336699');
    expect(bg.colorLight).toBe('#336699');
    expect(bg.customGradientLight).toEqual({ color1: '#112233', color2: '#445566' });
  });

  it('nimmt gespeicherte Werte je Modus unverändert', () => {
    const bg = normalizeSettings({
      background: { gradientDark: 'linear-gradient(red, blue)', gradientLight: 'linear-gradient(white, pink)', colorDark: '#000000', colorLight: '#ffffff' }
    }).background;
    expect(bg.gradientDark).toBe('linear-gradient(red, blue)');
    expect(bg.gradientLight).toBe('linear-gradient(white, pink)');
    expect(bg.colorDark).toBe('#000000');
    expect(bg.colorLight).toBe('#ffffff');
  });
});
