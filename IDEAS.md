# Ideas (no implementadas: anotadas para decidir después)

- ~~Panel anual~~ (hecho: /habitos/anio/:year).
- ~~Burn-up del plan~~ (hecho).
- ~~Exportar a CSV~~ (hecho: hábitos, planes, tareas y salud).
- **Código QR por hábito** en la pantalla de Atajos (hoy hay que generarlo afuera con el enlace).
- **Logros:** avisar con una notificación push cuando se logra uno (hoy aparece una tarjeta en Hoy).
- **Dictado con IA** (opcional): hoy el separador es por reglas. Con un modelo se podrían detectar fechas ("mañana", "el jueves") y agrupar mejor.
- **Login con Google** para la compu (en el iPhone instalado conviene seguir con mail y contraseña).
- ~~Tareas de otros días~~ (hecho: el dictado entiende días y las no hechas pasan al día siguiente). Falta: botón "pasar a mañana" a mano en cada tarea, y entender días en inglés en el dictado.
- **Segundo recordatorio a la noche:** "Te faltan 2 hábitos".
- ~~Separar Recharts en otro chunk~~ (hecho: carga diferida de pantallas).
- ~~Sincronización en tiempo real~~ (hecho: Supabase Realtime + consulta de respaldo).
- **Metas semanales en la vista del mes:** hoy el "% por hábito" del mes muestra "—" para las metas semanales. Se podría mostrar "3 de 4 semanas cumplidas".
- **Salud, más adelante:** macros (proteínas, carbohidratos y grasas) en el diccionario, lector de código de barras, IMC con la altura, recordatorio para pesarse.
- **Comidas escritas, mejoras posibles:** separar por «con» de forma inteligente («milanesa con puré» sin romper «café con leche»); ignorar verbos del dictado («comí», «almorcé»); números en palabras más allá de diez y «un cuarto (kilo)», «docena», «puñado», «lata», «copa» como unidades; dictado con IA para frases libres; mostrar «ml» en el detalle guardado de las bebidas (hoy el detalle dice «g», con 1 ml ≈ 1 g); sugerir el alimento más usado o repetir una comida de otro día; editar una comida ya cargada.
- **Recordatorio de hábitos por momento del día:** un aviso a la mañana, otro a la tarde y otro a la noche, cada uno con los hábitos de ese momento.
- **Notificaciones push en inglés:** hoy el recordatorio y el resumen semanal salen en español (los arma el servidor). Habría que guardar el idioma en Ajustes y elegir los textos en la Edge Function.
- **Comidas en inglés:** el diccionario y el separador entienden comidas y frases en español.
- **Programa de la materia, mejoras posibles:** días de repaso antes del examen ("terminar 3 días antes"); varios parciales con sus unidades ("1er parcial: unidades 1 a 3") como planes o tramos separados; leer fotos o PDFs escaneados (OCR con Tesseract.js, ~10 MB); con IA (una Edge Function con API key, del lado del servidor) para programas sin estructura o para estimar cuánto pesa cada tema.
