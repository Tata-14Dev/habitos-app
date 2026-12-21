import { t } from './i18n'

/** The data layer returns Spanish messages: translate the ones people actually run into. */
const ERRORS: Record<string, string> = {
  'Mail o contraseña incorrectos.': t('Mail o contraseña incorrectos.'),
  'Ya existe una cuenta con ese mail. Iniciá sesión.': t('Ya existe una cuenta con ese mail. Iniciá sesión.'),
  'La contraseña tiene que tener al menos 6 caracteres.': t('La contraseña tiene que tener al menos 6 caracteres.'),
  'Sin conexión. Probá de nuevo cuando tengas internet.': t('Sin conexión. Probá de nuevo cuando tengas internet.'),
  'Esa ya era tu contraseña. Elegí otra.': t('Esa ya era tu contraseña. Elegí otra.'),
  'El enlace venció o ya se usó. Pedí uno nuevo.': t('El enlace venció o ya se usó. Pedí uno nuevo.'),
  'Se pidieron muchos mails seguidos. Esperá un rato y probá de nuevo.': t('Se pidieron muchos mails seguidos. Esperá un rato y probá de nuevo.'),
  'No se pudo mandar el mail. Probá de nuevo más tarde.': t('No se pudo mandar el mail. Probá de nuevo más tarde.'),
}

export const authErrorText = (msg: string | null) => msg && (ERRORS[msg] ?? msg)
