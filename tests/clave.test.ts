import { expect, it } from 'vitest'
import { formatoValido, modeloRecomendado } from '../src/ia/gemini'

it('acepta claves con y sin el prefijo antiguo y rechaza texto suelto', () => {
  expect(formatoValido('AIza' + 'x'.repeat(35))).toBe(true)
  expect(formatoValido(' AQ.' + 'x'.repeat(40) + '\n')).toBe(true)
  for (const k of ['', 'hola', 'esto no es una clave de Google', 'ñ'.repeat(30)]) expect(formatoValido(k)).toBe(false)
})
it('elige el Flash estable más reciente', () => {
  expect(modeloRecomendado(['gemini-2.5-flash', 'gemini-3-flash-preview', 'gemini-3.8-flash', 'gemini-3.8-flash-lite', 'gemini-flash-latest'])).toBe('gemini-3.8-flash')
  expect(modeloRecomendado(['gemini-2.5-pro'])).toBe('gemini-2.5-pro')
})
