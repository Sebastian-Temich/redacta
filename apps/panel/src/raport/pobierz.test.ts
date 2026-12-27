// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { pobierzPlik } from './pobierz.ts';

const odnosniki = () => document.querySelectorAll('a').length;
const pobierz = () => pobierzPlik(new Blob(['x']), 'raport.pdf');

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:raport');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('zablokowane pobranie oddaje błąd, a odnośnik i adres pliku od razu znikają', () => {
  const blad = new DOMException('zablokowane', 'SecurityError');
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
    throw blad;
  });
  expect(pobierz).toThrow(blad);
  expect(odnosniki()).toBe(0);
  expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:raport');
  vi.runAllTimers();
  expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
});

it('po udanym pobraniu adres pliku działa jeszcze minutę, żeby nie przerwać zapisu', () => {
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  pobierz();
  expect(odnosniki()).toBe(0);
  vi.advanceTimersByTime(59_000);
  expect(URL.revokeObjectURL).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1_000);
  expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:raport');
});
